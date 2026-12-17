import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular/lazy';
import { NoticeCenter } from '../core/notice-center.service';
import { AlertController } from '@ionic/angular/lazy';
import { IonItemSliding } from '@ionic/angular/lazy';
import { Subscription } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { LendingService } from '../core/lending.service';
import { Notice, todayDO } from '../core/models';

@Component({
  selector: 'app-notice-panel',
  templateUrl: './notice-panel.component.html',
  styleUrls: ['./avisos.page.scss'],
  standalone: true,
  imports: [CommonModule, IonicModule, RouterLink],
})
export class NoticePanelComponent implements OnDestroy, OnInit {
  readonly grupos = ['Hoy', 'Anteriores'] as const;
  readonly guardando = new Set<string>();
  avisos: Notice[] = [];
  soloNuevos = false;
  cargados = false;
  errorCarga = false;
  errorLectura?: string;
  avisoAbierto?: string;
  operacion?: Record<string,string>;
  errorOperacion = '';
  errorAccion = '';
  marcandoTodos = false;

  private readonly fechaDominicana = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santo_Domingo', year: 'numeric', month: '2-digit', day: '2-digit',
  });
  private cuenta?: string;
  private noticesSubscription?: Subscription;

  constructor(
    private service: LendingService,
    private auth: AuthService,
    private detector: ChangeDetectorRef,
    public center: NoticeCenter,
    private alerts: AlertController,
  ) {}

  ngOnInit(): void {
    this.center.fresh$.next(false);
    this.noticesSubscription = this.center.notices$.subscribe(rows => {
      const cuenta = this.auth.profile$.value?.id;
      if (cuenta !== this.cuenta) { this.avisoAbierto = undefined; this.guardando.clear(); }
      this.cuenta = cuenta;
      this.avisos = rows; this.cargados = true; this.detector.markForCheck();
    });
    this.cuenta = this.auth.profile$.value?.id;
    void this.center.refresh();
  }

  get nuevos(): number {
    return this.avisos.filter(aviso => !aviso.read_at).length;
  }

  get detalle(): Notice | undefined {
    return this.avisos.find(aviso => aviso.id === this.avisoAbierto);
  }

  ionViewWillEnter(): Promise<void> { return this.center.refresh(); }

  ngOnDestroy(): void {
    this.avisoAbierto = undefined;
    this.noticesSubscription?.unsubscribe();
  }

  porGrupo(grupo: 'Hoy' | 'Anteriores'): Notice[] {
    const hoy = todayDO();
    return this.avisos.filter(aviso => {
      const esDeHoy = this.fechaDominicana.format(new Date(aviso.created_at)) === hoy;
      return esDeHoy === (grupo === 'Hoy') && (!this.soloNuevos || !aviso.read_at);
    });
  }

  identificarAviso(_: number, aviso: Notice): string {
    return aviso.id;
  }

  abrirDetalle(aviso: Notice): void {
    this.avisoAbierto = aviso.id;
    this.operacion = undefined;
    this.errorOperacion = '';
    void this.service.noticeOperation(aviso).then(operation => {
      if (this.avisoAbierto === aviso.id) this.operacion = operation;
    }).catch(() => {
      if (this.avisoAbierto === aviso.id) this.errorOperacion = 'Conéctate para consultar la operación relacionada.';
    }).finally(() => this.detector.markForCheck());
    if (!aviso.read_at) void this.marcarLeido(aviso.id);
  }

  async marcarLeido(id: string, sliding?: IonItemSliding): Promise<void> {
    const cuenta = this.cuenta;
    if (!cuenta || this.auth.profile$.value?.id !== cuenta || this.guardando.has(id)
      || !this.avisos.some(aviso => aviso.id === id && !aviso.read_at)) return;

    this.guardando.add(id);
    if (this.errorLectura === id) this.errorLectura = undefined;
    void sliding?.close();
    try {
      await this.center.read(id);
      const read_at = this.center.notices$.value.find(row => row.id === id)?.read_at ?? null;
      if (this.auth.profile$.value?.id === cuenta) {
        this.avisos = this.avisos.map(aviso => aviso.id === id ? {...aviso, read_at} : aviso);
      }
    } catch {
      if (this.auth.profile$.value?.id === cuenta) this.errorLectura = id;
    } finally {
      if (this.cuenta === cuenta) this.guardando.delete(id);
      this.detector.markForCheck();
    }
  }

  async marcarTodos(): Promise<void> {
    if (this.marcandoTodos) return;
    this.marcandoTodos = true;
    this.errorAccion = '';
    try { await this.center.readAll(); }
    catch { this.errorAccion = 'No se pudieron confirmar todas las lecturas. Conéctate y vuelve a intentar.'; }
    finally { this.marcandoTodos = false; this.detector.markForCheck(); }
  }
  async eliminar(aviso: Notice): Promise<void> {
    const alert = await this.alerts.create({header:'¿Eliminar aviso?', message:'El aviso se quitará de tu historial en todos tus dispositivos.',buttons:[{text:'Cancelar',role:'cancel'},{text:'Eliminar',role:'confirm'}]});
    await alert.present();
    if ((await alert.onDidDismiss()).role !== 'confirm') return;
    this.errorAccion = '';
    try { await this.center.remove(aviso.id); this.avisoAbierto = undefined; }
    catch { this.errorAccion = 'No se pudo confirmar la eliminación. Comprueba la conexión y que se haya aplicado la migración de avisos.'; }
    finally { this.detector.markForCheck(); }
  }
  tipo(aviso: Notice): string {
    return ({loan:'Préstamo',completed:'Préstamo finalizado',payment:'Pago',request:'Solicitud',rejected:'Solicitud rechazada',due:'Vencimiento','due-v2':'Vencimiento'} as Record<string,string>)[aviso.event_key?.split(':')[0] ?? ''] ?? 'Aviso de cuenta';
  }
  get destino(): string { return this.auth.profile$.value?.role === 'lender' ? '/admin' : '/prestamo'; }
  get parametros(): Record<string,string> { return this.auth.profile$.value?.role === 'lender' ? this.operacion ?? {} : this.operacion?.['loan'] ? {loan:this.operacion['loan']} : {}; }
}
