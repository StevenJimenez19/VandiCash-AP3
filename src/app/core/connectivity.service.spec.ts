import { connectionView } from './connectivity.service';
import { SupabaseService } from './supabase.service';

describe('Conectividad y confirmación del servidor', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('no confunde una red detectada con Supabase accesible', () => {
    expect(connectionView(true, 'unknown', false, '', 0).state).toBe('checking');
    expect(connectionView(true, 'unavailable', false, '', 2).label).toBe('Supabase no responde');
    expect(connectionView(false, 'online', true, '', 2).label).toBe('Sin conexión');
  });
  it('conserva el contador y los errores aunque exista acceso al servidor', () => {
    expect(connectionView(true, 'online', false, 'Conflicto', 3)).toMatchObject({ state: 'error', pending: 3 });
    expect(connectionView(true, 'online', false, '', 3).state).toBe('pending');
    expect(connectionView(true, 'online', true, '', 3).state).toBe('syncing');
    expect(connectionView(true, 'online', false, '', 0).state).toBe('online');
  });
  it('marca una respuesta 503 como indisponible y la recuperación como accesible', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response('{}', {status:503})).mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', fetch);
    const backend = new SupabaseService();
    await backend.checkConnection();
    expect(backend.communication$.value).toBe('unavailable');
    await backend.checkConnection();
    expect(backend.communication$.value).toBe('online');
    expect(backend.lastContact$.value).not.toBeNull();
  });
  it('descarta la respuesta de un sondeo anterior a la reconexión', async () => {
    let resolve!: (response: Response) => void;
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(done => { resolve = done; })));
    const backend = new SupabaseService();
    const pending = backend.checkConnection();
    backend.resetCommunication();
    resolve(new Response('{}'));
    await pending;
    expect(backend.communication$.value).toBe('unknown');
  });
});
