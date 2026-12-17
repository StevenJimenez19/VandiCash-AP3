import { Geolocation } from '@capacitor/geolocation';
import { RouteDeviceService } from './route-device.service';

vi.mock('@capacitor/geolocation', () => ({ Geolocation: { watchPosition: vi.fn(), clearWatch: vi.fn(), getCurrentPosition: vi.fn() } }));

describe('Recursos de ubicación de Ruta', () => {
  let service: RouteDeviceService;
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('navigator', {geolocation:{}});
    vi.mocked(Geolocation.watchPosition).mockResolvedValue('watch-1');
    vi.mocked(Geolocation.clearWatch).mockResolvedValue();
    service = new RouteDeviceService();
  });
  afterEach(() => { service.ngOnDestroy(); vi.unstubAllGlobals(); });

  it('evita watchers duplicados y libera el watcher al salir', async () => {
    await Promise.all([service.startTracking(), service.startTracking()]);
    expect(Geolocation.watchPosition).toHaveBeenCalledTimes(1);
    await service.stopTracking();
    expect(Geolocation.clearWatch).toHaveBeenCalledWith({ id: 'watch-1' });
    expect(service.tracking()).toBe('off');
  });

  it('libera un watcher que termina de crearse después de abandonar Ruta', async () => {
    let resolve!: (id: string) => void;
    vi.mocked(Geolocation.watchPosition).mockReturnValue(new Promise(done => { resolve = done; }));
    const starting = service.startTracking();
    await vi.waitFor(() => expect(Geolocation.watchPosition).toHaveBeenCalledTimes(1));
    await service.stopTracking();
    resolve('late-watch');
    await starting;
    expect(Geolocation.clearWatch).toHaveBeenCalledWith({ id: 'late-watch' });
    expect(service.tracking()).toBe('off');
  });

  it('usa las coordenadas recibidas y descarta lecturas después de detener', async () => {
    await service.startTracking();
    const callback = vi.mocked(Geolocation.watchPosition).mock.calls[0][1];
    const position = { timestamp: 123, coords: { latitude: 18.4, longitude: -69.9, accuracy: 7, altitude: null, altitudeAccuracy: null, heading: null, speed: null, magneticHeading: null, trueHeading: null, headingAccuracy: null, course: null } };
    callback(position);
    expect(service.position()).toEqual(position);
    await service.stopTracking();
    callback({ ...position, timestamp: 999 });
    expect(service.position()?.timestamp).toBe(123);
  });

  it('permite reintentar después de fallar el inicio del rastreo', async () => {
    vi.mocked(Geolocation.watchPosition).mockRejectedValueOnce({ code: 2 });
    await service.startTracking();
    expect(service.tracking()).toBe('off');
    expect(service.locationMessage()).toContain('no disponible');
    await service.startTracking();
    expect(service.tracking()).toBe('active');
  });
});
