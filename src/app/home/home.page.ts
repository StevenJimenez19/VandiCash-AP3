import { ChangeDetectorRef, Component, NgZone, OnDestroy } from '@angular/core';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { RefresherCustomEvent, ToastController } from '@ionic/angular/lazy';
import { NetworkService } from '../network.service';
import { OfflineService } from '../offline.service';
import { BLUETOOTH_SHARE, type PairedDevice, type SharedSimulation } from '../bluetooth-share';
import { inject } from '@angular/core';
import { AuthService } from '../core/auth.service';
import { flatSchedule } from '../core/models';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  standalone: false,
})
export class HomePage implements OnDestroy {
  private bluetooth = inject(BLUETOOTH_SHARE);
  readonly auth = inject(AuthService);
  lenderId = '';
  requesting = false;
  async ionViewWillEnter(): Promise<void> {
    try { await this.offline.start(); await this.offline.open(); }
    catch (e) { this.syncMessage = (e as Error).message; }
    finally { this.changeDetector.markForCheck(); }
  }
  async solicitar(): Promise<void> {
    if (this.requesting || !this.lenderId) return;
    this.requesting = true;
    try {
      const confirmed = await this.offline.save({ monto:this.monto, plazo:this.plazo, frecuencia:this.frecuencia }, this.lenderId);
      this.syncMessage = confirmed ? 'Solicitud recibida por Supabase. Queda pendiente de aprobación.'
        : 'Solicitud guardada en este dispositivo. Consulta su estado en Sincronización.';
    } catch (e) { this.syncMessage = (e as Error).message; }
    finally { this.requesting = false; this.changeDetector.markForCheck(); }
  }
  monto = 20000;
  plazo = 6;
  frecuencia: 'Quincenal' | 'Mensual' = 'Quincenal';

  readonly connected$;
  readonly connectionType$;
  readonly data$;
  readonly syncing$;
  readonly syncError$;
  readonly legacyPending$;
  syncMessage = '';
  readonly bluetoothAvailable = Capacitor.getPlatform() === 'android';
  bluetoothPanelOpen = false;
  bluetoothBusy = false;
  bluetoothListening = false;
  bluetoothStatus = '';
  pairedDevices: PairedDevice[] = [];
  selectedAddress = '';
  receivedSimulation: SharedSimulation | null = null;
  private bluetoothListeners: PluginListenerHandle[] = [];

  constructor(
    private toastCtrl: ToastController,
    private network: NetworkService,
    private offline: OfflineService,
    private zone: NgZone,
    private changeDetector: ChangeDetectorRef,
  ) {
    this.connected$ = network.connected$;
    this.connectionType$ = network.connectionType$;
    this.data$ = offline.data$;
    this.syncing$ = offline.syncing$;
    this.syncError$ = offline.syncError$;
    this.legacyPending$ = offline.legacyPending$;
  }

  ngOnDestroy(): void {
    void this.cleanupBluetooth();
  }

  ionViewWillLeave(): void {
    this.bluetoothPanelOpen = false;
    void this.cleanupBluetooth();
  }

  async openBluetoothPanel(): Promise<void> {
    this.bluetoothPanelOpen = !this.bluetoothPanelOpen;
    if (!this.bluetoothPanelOpen) {
      await this.cleanupBluetooth();
      return;
    }
    if (!this.bluetoothAvailable || this.bluetoothListeners.length) return;
    try {
      this.bluetoothListeners.push(await this.bluetooth.addListener('simulationReceived', value => {
        this.zone.run(() => {
          this.receivedSimulation = value;
          this.bluetoothStatus = 'Simulación recibida. Puedes consultarla abajo.';
          this.changeDetector.markForCheck();
        });
      }));
      this.bluetoothListeners.push(await this.bluetooth.addListener('receiveError', value => {
        this.zone.run(() => {
          this.bluetoothStatus = value.message;
          this.changeDetector.markForCheck();
        });
      }));
    } catch (error) {
      this.bluetoothStatus = this.bluetoothError(error);
      this.changeDetector.markForCheck();
    }
  }

  private async bluetoothReady(): Promise<boolean> {
    if (!this.bluetoothAvailable) {
      this.bluetoothStatus = 'Esta función requiere la aplicación instalada en Android.';
      return false;
    }
    const result = await this.bluetooth.requestAccess();
    if (!result.granted) {
      this.bluetoothStatus = 'Permiso de dispositivos cercanos denegado.';
      return false;
    }
    return true;
  }

  async loadPairedDevices(): Promise<void> {
    this.bluetoothBusy = true;
    try {
      if (!await this.bluetoothReady()) return;
      const result = await this.bluetooth.pairedDevices();
      this.pairedDevices = result.devices;
      this.bluetoothStatus = result.devices.length
        ? 'Selecciona el teléfono receptor. Debe tener VandiCash abierto y la recepción activada.'
        : 'No hay dispositivos emparejados. Empareja los teléfonos en Ajustes y vuelve a cargar la lista.';
    } catch (error) {
      this.bluetoothStatus = this.bluetoothError(error);
    } finally {
      this.bluetoothBusy = false;
      this.changeDetector.markForCheck();
    }
  }

  async toggleBluetoothListening(): Promise<void> {
    this.bluetoothBusy = true;
    try {
      if (this.bluetoothListening) {
        await this.bluetooth.stopListening();
        this.bluetoothListening = false;
        this.bluetoothStatus = 'Recepción detenida.';
      } else if (await this.bluetoothReady()) {
        await this.bluetooth.startListening();
        this.bluetoothListening = true;
        this.bluetoothStatus = 'Esperando una simulación de otro teléfono emparejado…';
      }
    } catch (error) {
      this.bluetoothStatus = this.bluetoothError(error);
    } finally {
      this.bluetoothBusy = false;
      this.changeDetector.markForCheck();
    }
  }

  async sendBluetoothSimulation(): Promise<void> {
    if (!this.selectedAddress) {
      this.bluetoothStatus = 'Selecciona un dispositivo antes de enviar.';
      return;
    }
    this.bluetoothBusy = true;
    this.bluetoothStatus = 'Conectando con el otro teléfono…';
    try {
      if (!await this.bluetoothReady()) return;
      await this.bluetooth.sendSimulation({
        address: this.selectedAddress,
        monto: this.monto,
        plazo: this.plazo,
        frecuencia: this.frecuencia,
      });
      this.bluetoothStatus = 'Envío confirmado por el teléfono receptor.';
    } catch (error) {
      this.bluetoothStatus = this.bluetoothError(error);
    } finally {
      this.bluetoothBusy = false;
      this.changeDetector.markForCheck();
    }
  }

  receivedPayment(value: SharedSimulation): number {
    return value.monto * 1.1 / (value.frecuencia === 'Quincenal' ? value.plazo * 2 : value.plazo);
  }

  private bluetoothError(error: unknown): string {
    return error instanceof Error ? error.message : 'No se pudo completar la operación Bluetooth.';
  }

  private async cleanupBluetooth(): Promise<void> {
    if (this.bluetoothListening) {
      try { await this.bluetooth.stopListening(); } catch { /* La actividad puede estar cerrándose. */ }
      this.bluetoothListening = false;
      this.changeDetector.markForCheck();
    }
    for (const listener of this.bluetoothListeners) await listener.remove();
    this.bluetoothListeners = [];
  }

  get total(): number {
    return this.monto * 1.1;
  }

  get cuota(): number {
    const first = flatSchedule(this.monto, 10, this.plazo, this.frecuencia)[0];
    return first.principal + first.interest;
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
      message = !this.network.connected$.value
        ? 'Sin conexión. Tus registros siguen guardados localmente.'
        : this.offline.syncError$.value || 'Consulta el resultado en Estado de sincronización.';
    } catch {
      message = 'No se pudo comprobar la sincronización. Inténtalo de nuevo.';
    } finally {
      await event.target.complete();
    }
    const toast = await this.toastCtrl.create({ message, duration: 3000, position: 'bottom' });
    await toast.present();
  }

  count(items: {status: string}[], status: string): number {
    return items.filter(item => item.status === status).length;
  }

  async syncNow(): Promise<void> {
    this.syncMessage = '';
    await this.offline.synchronize();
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
          ? 'Simulación guardada en Supabase.'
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
