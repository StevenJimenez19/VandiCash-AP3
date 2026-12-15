import { TestBed } from '@angular/core/testing';
import { RouterModule } from '@angular/router';
import { AuthApiError } from '@supabase/supabase-js';
import { AuthService } from '../core/auth.service';
import { LenderWorkspaceService } from '../core/lender-workspace.service';
import { LoginPage } from './login.page';
import { LoginPageModule } from './login.module';
import { BehaviorSubject } from 'rxjs';
import { ConnectivityService, connectionView } from '../core/connectivity.service';

describe('Inicio de sesión', () => {
  it('muestra el error y habilita Entrar cuando Supabase rechaza la contraseña', async () => {
    let rejectLogin!: (error: Error) => void;
    const login = vi.fn(() => new Promise<void>((_, reject) => { rejectLogin = reject; }));
    await TestBed.configureTestingModule({
      imports: [LoginPageModule, RouterModule.forRoot([])],
      providers: [
        { provide: ConnectivityService, useValue: { view$: new BehaviorSubject(connectionView(null, 'unknown', false, '', 0)) } },
        { provide: AuthService, useValue: { login } },
        { provide: LenderWorkspaceService, useValue: {} },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(LoginPage);
    const enter = vi.spyOn(fixture.componentInstance, 'entrar');
    await fixture.whenStable();
    const button = fixture.nativeElement.querySelector('.primary-action') as HTMLIonButtonElement;
    const status = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement;

    button.click();
    await fixture.whenStable();
    expect(button.disabled).toBe(true);
    expect(status.textContent).toContain('Procesando');

    rejectLogin(new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'));
    await enter.mock.results[0].value;
    await fixture.whenStable();

    expect(button.disabled).toBe(false);
    expect(status.textContent).toContain('El correo o la contraseña son incorrectos.');
  });
});
