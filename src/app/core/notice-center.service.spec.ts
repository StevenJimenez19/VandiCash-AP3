import { BehaviorSubject, Subscription } from 'rxjs';
import { AuthService } from './auth.service';
import { LendingService } from './lending.service';
import { Notice, Profile } from './models';
import { AccountOfflineStore } from './lender-offline-store';
import { NoticeCenter } from './notice-center.service';


describe('Avisos confirmados y aislados por cuenta', () => {
  const notice: Notice = { id: 'one', title: 'Pago', body: 'Confirmado', created_at: '2026-12-15', read_at: null };
  let profile$: BehaviorSubject<Profile | null>;
  let lending: { notices: ReturnType<typeof vi.fn>; readNotice: ReturnType<typeof vi.fn>; archiveNotice: ReturnType<typeof vi.fn>; refreshWhileVisible: () => Subscription };
  let center: NoticeCenter;
  beforeEach(async () => {
    vi.spyOn(AccountOfflineStore.prototype, 'read').mockResolvedValue({rows:[]});
    vi.spyOn(AccountOfflineStore.prototype, 'update').mockImplementation(async (_actor, mutate) => {const cache={rows:[]};mutate(cache);return cache;});
    profile$ = new BehaviorSubject<Profile | null>(null);
    lending = { notices: vi.fn().mockResolvedValue([notice]), readNotice: vi.fn().mockResolvedValue('confirmed'), archiveNotice: vi.fn().mockResolvedValue(undefined), refreshWhileVisible: () => new Subscription() };
    center = new NoticeCenter({ profile$ } as AuthService, lending as unknown as LendingService);
    profile$.next({ id: 'account-a' } as Profile);
    await vi.waitFor(() => expect(center.notices$.value).toHaveLength(1));
  });

  afterEach(() => vi.restoreAllMocks());

  it('no marca como leído si el servidor rechaza la lectura', async () => {
    lending.readNotice.mockRejectedValue(new Error('RLS'));
    await expect(center.read('one')).rejects.toThrow('RLS');
    expect(center.notices$.value[0].read_at).toBeNull();
  });

  it('conserva un aviso cuando falla su eliminación', async () => {
    lending.archiveNotice.mockRejectedValue(new Error('offline'));
    await expect(center.remove('one')).rejects.toThrow('offline');
    expect(center.notices$.value).toHaveLength(1);
  });

  it('deduplica y descarta avisos archivados al descargar', async () => {
    lending.notices.mockResolvedValue([notice, notice, { ...notice, id: 'archived', deleted_at: 'confirmed' }]);
    await center.refresh();
    expect(center.notices$.value).toEqual([notice]);
  });

  it('descarta una respuesta que llega después de cerrar sesión', async () => {
    let resolve!: (rows: Notice[]) => void;
    lending.notices.mockReturnValue(new Promise(done => { resolve = done; }));
    const refresh = center.refresh();
    profile$.next(null);
    resolve([notice]);
    await refresh;
    expect(center.notices$.value).toEqual([]);
  });

  it('el contador desaparece tras confirmar todas las lecturas', async () => {
    let count = -1;
    const subscription = center.unread$.subscribe(value => { count = value; });
    expect(count).toBe(1);
    await center.readAll();
    expect(count).toBe(0);
    subscription.unsubscribe();
  });
});
