import { ChangeDetectorRef, Component } from '@angular/core';
import { isAuthError, isAuthRetryableFetchError } from '@supabase/supabase-js';
import { Injector, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { LenderWorkspaceService } from '../core/lender-workspace.service';
import { OfflineService } from '../offline.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  standalone: false,
})
export class LoginPage {
  correo = '';
  clave = '';
  nombre = '';
  mostrarClave = false;
  busy = false;
  message = '';
  cachedLender = false;
  cachedSimulator = false;
  private readonly injector = inject(Injector);

  constructor(
    public auth: AuthService,
    private changeDetector: ChangeDetectorRef,
    private workspace: LenderWorkspaceService,
    private router: Router,
  ) {}

  async ionViewWillEnter(): Promise<void> {
    try {
      this.cachedLender = !!(await this.workspace.cachedAccess());
      this.cachedSimulator = !this.cachedLender && !!(await this.injector.get(OfflineService).cachedAccess());
      this.changeDetector.markForCheck();
      if (!this.workspace.offline) await this.auth.initialize();
    } catch (error) {
      this.message = this.errorMessage(error);
    } finally {
      this.changeDetector.markForCheck();
    }
  }

  openCachedLender(): void {
    void this.router.navigateByUrl('/admin');
  }

  openCachedSimulator(): void {
    void this.router.navigateByUrl('/simulador');
  }

  entrar(): Promise<void> {
    return this.run(() => this.auth.login(this.correo, this.clave));
  }

  registrar(): Promise<void> {
    return this.run(
      () => this.auth.register(this.correo, this.clave, this.nombre),
      'Registro enviado. Revisa tu correo para confirmar la cuenta.',
    );
  }

  ayuda(): Promise<void> {
    return this.run(
      () => this.auth.reset(this.correo),
      'Si la cuenta existe, recibirás un enlace de recuperación.',
    );
  }

  cambiar(): Promise<void> {
    return this.run(() => this.auth.password(this.clave), 'Contraseña actualizada. Ya puedes entrar.');
  }

  private async run(action: () => Promise<void>, success = ''): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.message = '';

    try {
      await action();
      this.message = success;
    } catch (error) {
      this.message = this.errorMessage(error);
    } finally {
      this.busy = false;
      this.changeDetector.markForCheck();
    }
  }

  private errorMessage(error: unknown): string {
    if (isAuthRetryableFetchError(error)) {
      return 'No se pudo conectar. Comprueba tu conexión y vuelve a intentar.';
    }
    if (isAuthError(error)) {
      switch (error.code) {
        case 'invalid_credentials':
          return 'El correo o la contraseña son incorrectos.';
        case 'email_not_confirmed':
          return 'Confirma tu correo electrónico antes de iniciar sesión.';
      }
    }
    return error instanceof Error ? error.message : 'No se pudo completar la operación.';
  }
}
