import { Component, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { RefresherCustomEvent, ToastController } from '@ionic/angular';
import { NetworkService } from '../network.service';
import { OfflineService } from '../offline.service';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  standalone: false,
})
export class HomePage implements OnDestroy {
  monto = 20000;
  plazo = 6;
  frecuencia: 'Quincenal' | 'Mensual' = 'Quincenal';

  readonly connected$;
  readonly connectionType$;
  readonly data$;
  readonly syncing$;
  readonly syncError$;
  syncMessage = '';
  private syncCompletedSubscription: Subscription;

  constructor(
    private toastCtrl: ToastController,
    private network: NetworkService,
    private offline: OfflineService,
  ) {
    this.connected$ = network.connected$;
    this.connectionType$ = network.connectionType$;
    this.data$ = offline.data$;
    this.syncing$ = offline.syncing$;
    this.syncError$ = offline.syncError$;
    this.syncCompletedSubscription = offline.syncCompleted$.subscribe(() => {
      this.syncMessage = 'Sincronización completada: registro confirmado por el servidor.';
    });
  }

  ngOnDestroy(): void {
    this.syncCompletedSubscription.unsubscribe();
  }

  get total(): number {
    return this.monto * 1.1;
  }

  get cuota(): number {
    const pagos = this.frecuencia === 'Quincenal' ? this.plazo * 2 : this.plazo;
    return this.total / pagos;
  }

  seleccionarPlazo(plazo: number): void {
    this.plazo = plazo;
  }

  seleccionarFrecuencia(frecuencia: 'Quincenal' | 'Mensual'): void {
    this.frecuencia = frecuencia;
  }

  async refrescar(event: RefresherCustomEvent): Promise<void> {
    let message: string;
    try {
      await this.network.refresh();
      await this.offline.synchronize();
      const pendientes = this.offline.data$.value.pendientes.length;
      message = !this.network.connected$.value
        ? 'Sin conexión. Tus registros siguen guardados localmente.'
        : pendientes > 0
          ? this.offline.syncError$.value ?? `Aún hay ${pendientes} registro(s) pendiente(s). Se reintentará automáticamente.`
          : 'Sincronización al día: no hay registros pendientes.';
    } catch {
      message = 'No se pudo comprobar la sincronización. Inténtalo de nuevo.';
    } finally {
      await event.target.complete();
    }
    const toast = await this.toastCtrl.create({ message, duration: 3000, position: 'bottom' });
    await toast.present();
  }

  async restablecer(mostrarMensaje = true): Promise<void> {
    this.monto = 20000;
    this.plazo = 6;
    this.frecuencia = 'Quincenal';

    if (mostrarMensaje) {
      const toast = await this.toastCtrl.create({
        message: 'Simulación restablecida',
        duration: 1200,
        position: 'bottom',
      });
      await toast.present();
    }
  }

  async continuar(): Promise<void> {
    const toast = await this.toastCtrl.create({
      message: `Plan ilustrativo: RD$ ${this.cuota.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} por cuota`,
      duration: 1800,
      position: 'bottom',
    });
    await toast.present();
  }

  async guardarSimulacion(): Promise<void> {
    try {
      this.syncMessage = '';
      const synced = await this.offline.save({ monto: this.monto, plazo: this.plazo, frecuencia: this.frecuencia });
      const toast = await this.toastCtrl.create({
        message: synced
          ? 'Simulación sincronizada con el servidor de demostración.'
          : this.network.connected$.value
            ? 'Guardada localmente; se reintentará al reconectar.'
            : 'Estás sin conexión, tus datos se guardarán localmente.',
        duration: 2500,
        position: 'bottom',
      });
      await toast.present();
    } catch {
      const toast = await this.toastCtrl.create({ message: 'No se pudo guardar la simulación. Inténtalo de nuevo.', duration: 2500 });
      await toast.present();
    }
  }

}
