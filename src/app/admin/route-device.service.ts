import { Injectable, OnDestroy, signal } from '@angular/core';
import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import { Geolocation, PermissionStatus, Position } from '@capacitor/geolocation';
import { AccelListenerEvent, Motion } from '@capacitor/motion';
import { isLocationDisabled, locationError, prepareLocation, verifyLocationContext } from '../core/device-location';

interface Axes { x: number; y: number; z: number }
type SensorState = 'off' | 'waiting' | 'active' | 'unavailable' | 'denied';
type TrackingState = 'off' | 'starting' | 'active';

function finiteAxes(value: Partial<Axes> | null | undefined): Axes | undefined {
  if (value && Number.isFinite(value.x) && Number.isFinite(value.y) && Number.isFinite(value.z)) {
    return { x: value.x!, y: value.y!, z: value.z! };
  }
  return undefined;
}

@Injectable()
export class RouteDeviceService implements OnDestroy {
  readonly position = signal<Position | undefined>(undefined);
  readonly gps = signal('Sin verificar');
  readonly permission = signal('Sin verificar');
  readonly locationMessage = signal('');
  readonly locating = signal(false);
  readonly tracking = signal<TrackingState>('off');
  readonly sensor = signal<SensorState>('off');
  readonly acceleration = signal<Axes | undefined>(undefined);
  readonly includesGravity = signal(false);
  readonly moving = signal(false);
  private watch?: string;
  private locationRun = 0;
  private motionRun = 0;
  private listener?: PluginListenerHandle;
  private noReading?: ReturnType<typeof setTimeout>;
  private previousGravity?: Axes;
  private filteredMotion = 0;
  private lastMotionDisplay = 0;

  async inspect(): Promise<void> {
    const run = this.locationRun;
    try {
      verifyLocationContext();
      const status = await Geolocation.checkPermissions();
      if (run !== this.locationRun) return;
      this.showPermission(status);
      this.gps.set(Capacitor.isNativePlatform() ? 'Servicios de ubicación activados' : 'El navegador determina el origen de la ubicación');
    } catch (error) {
      if (run !== this.locationRun) return;
      if (isLocationDisabled(error)) this.recordLocationError(error);
      else this.permission.set('Se comprobará al solicitar la ubicación');
    }
  }

  async locate(): Promise<void> {
    if (this.locating() || this.tracking() !== 'off') return;
    const run = ++this.locationRun;
    this.locating.set(true);
    this.locationMessage.set('');
    try {
      const {permissions, options} = await prepareLocation();
      if (run !== this.locationRun) return;
      if (permissions) this.showPermission(permissions);
      const position = await Geolocation.getCurrentPosition(options);
      if (run === this.locationRun) this.recordPosition(position);
    } catch (error) {
      if (run === this.locationRun) this.recordLocationError(error);
    } finally {
      if (run === this.locationRun) this.locating.set(false);
    }
  }

  async startTracking(): Promise<void> {
    if (this.locating() || this.tracking() !== 'off') return;
    const run = ++this.locationRun;
    this.tracking.set('starting');
    this.locationMessage.set('');
    try {
      const {permissions, options} = await prepareLocation();
      if (run !== this.locationRun) return;
      if (permissions) this.showPermission(permissions);
      const id = await Geolocation.watchPosition(options, (position, error) => {
        if (run !== this.locationRun) return;
        if (position) this.recordPosition(position);
        else if (error) {
          this.recordLocationError(error);
          if (isLocationDisabled(error) || this.permission() === 'Denegado') void this.stopTracking();
        }
      });
      if (run !== this.locationRun) {
        await Geolocation.clearWatch({id});
        return;
      }
      this.watch = id;
      this.tracking.set('active');
    } catch (error) {
      if (run === this.locationRun) {
        this.tracking.set('off');
        this.recordLocationError(error);
      }
    }
  }

  async stopTracking(): Promise<void> {
    ++this.locationRun;
    const id = this.watch;
    this.watch = undefined;
    this.locating.set(false);
    this.tracking.set('off');
    if (id !== undefined) {
      try { await Geolocation.clearWatch({id}); }
      catch { this.locationMessage.set('No se pudo confirmar la liberación del rastreo. Cierra Ruta para volver a iniciar.'); }
    }
  }

  async startSensor(): Promise<void> {
    if (this.sensor() === 'waiting' || this.sensor() === 'active') return;
    type MotionWithPermission = typeof DeviceMotionEvent & { requestPermission?: () => Promise<string> };
    const Source: MotionWithPermission | undefined = window.DeviceMotionEvent;
    if (!Source || !window.isSecureContext) {
      this.sensor.set('unavailable');
      return;
    }
    const run = ++this.motionRun;
    this.sensor.set('waiting');
    try {
      if (Source.requestPermission && await Source.requestPermission() !== 'granted') {
        if (run === this.motionRun) this.sensor.set('denied');
        return;
      }
      if (run !== this.motionRun) return;
      this.noReading = setTimeout(() => {
        if (run === this.motionRun && this.sensor() === 'waiting') {
          void this.stopSensor();
          this.sensor.set('unavailable');
        }
      }, 6500);
      const listener = await Motion.addListener('accel', event => {
        if (run === this.motionRun) this.recordMovement(event);
      });
      if (run !== this.motionRun) await listener.remove();
      else this.listener = listener;
    } catch (error) {
      if (run !== this.motionRun) return;
      clearTimeout(this.noReading);
      this.sensor.set((error as { name?: string })?.name === 'NotAllowedError' ? 'denied' : 'unavailable');
    }
  }

  async stopSensor(): Promise<void> {
    ++this.motionRun;
    clearTimeout(this.noReading);
    const listener = this.listener;
    this.listener = undefined;
    this.previousGravity = undefined;
    this.filteredMotion = 0;
    this.lastMotionDisplay = 0;
    this.acceleration.set(undefined);
    this.moving.set(false);
    this.sensor.set('off');
    await listener?.remove().catch(() => undefined);
  }

  ngOnDestroy(): void {
    void this.stopTracking();
    void this.stopSensor();
  }

  private showPermission(status: PermissionStatus): void {
    if (status.location === 'granted') this.permission.set(Capacitor.isNativePlatform() ? 'Precisos autorizados' : 'Ubicación autorizada');
    else if (status.coarseLocation === 'granted') this.permission.set('Solo ubicación aproximada');
    else if ([status.location, status.coarseLocation].some(permission => permission.startsWith('prompt'))) this.permission.set('Por solicitar');
    else this.permission.set('Denegado');
  }

  private recordPosition(position: Position): void {
    this.position.set(position);
    this.gps.set('Ubicación disponible');
    if (!Capacitor.isNativePlatform()) this.permission.set('Ubicación autorizada por el navegador');
    this.locationMessage.set('');
  }

  private recordLocationError(error: unknown): void {
    const message = locationError(error);
    if (isLocationDisabled(error)) this.gps.set('Servicios de ubicación desactivados');
    else if (message.startsWith('Permiso')) this.permission.set('Denegado');
    else this.gps.set('Señal no disponible o insuficiente');
    this.locationMessage.set(message);
  }

  private recordMovement(event: AccelListenerEvent): void {
    const linear = finiteAxes(event.acceleration);
    const raw = linear ?? finiteAxes(event.accelerationIncludingGravity);
    if (!raw) return;
    clearTimeout(this.noReading);
    let residual = raw;
    if (!linear) {
      const previous = this.previousGravity ?? raw;
      residual = {x: raw.x - previous.x, y: raw.y - previous.y, z: raw.z - previous.z};
      this.previousGravity = {
        x: previous.x + residual.x * 0.12,
        y: previous.y + residual.y * 0.12,
        z: previous.z + residual.z * 0.12,
      };
    }
    this.filteredMotion = this.filteredMotion * 0.8 + Math.hypot(residual.x, residual.y, residual.z) * 0.2;
    const now = performance.now();
    if (this.sensor() === 'active' && now - this.lastMotionDisplay < 150) return;
    this.lastMotionDisplay = now;
    this.acceleration.set(raw);
    this.includesGravity.set(!linear);
    this.moving.set(this.moving() ? this.filteredMotion > 0.35 : this.filteredMotion >= 0.75);
    this.sensor.set('active');
  }
}
