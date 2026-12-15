import { Injectable } from '@angular/core';
import { Storage } from '@ionic/storage-angular';
import { BehaviorSubject, distinctUntilChanged } from 'rxjs';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { NetworkService } from './network.service';
import { AuthService } from './core/auth.service';
import { LendingService } from './core/lending.service';
import { AccountOfflineStore } from './core/lender-offline-store';
import { operationId, validMoney } from './core/admin-tools';
import { Profile, Relationship } from './core/models';

interface Plan {
  monto: number;
  plazo: number;
  frecuencia: 'Quincenal' | 'Mensual';
}
interface Item extends Plan {
  id: string;
  lender: string | null;
  status: 'pending' | 'synced' | 'error';
  error?: string;
  retryable?: boolean;
}
interface ClientCache {
  items: Item[];
  lenders: Relationship[];
  profile?: Profile;
  verifiedAt?: number;
  lastSync?: number;
}

const empty = (): ClientCache => ({ items: [], lenders: [] });
const lease = 24 * 60 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class OfflineService {
  readonly data$ = new BehaviorSubject<ClientCache>(empty());
  readonly syncing$ = new BehaviorSubject(false);
  readonly syncError$ = new BehaviorSubject('');
  readonly legacyPending$ = new BehaviorSubject(0);
  private readonly store = new AccountOfflineStore('vandicash-client', empty);
  private ready?: Promise<void>;
  private running?: Promise<void>;
  private retry?: ReturnType<typeof setTimeout>;

  constructor(private storage: Storage, private network: NetworkService, private auth: AuthService, private lending: LendingService) {}

  start(): Promise<void> {
    return this.ready ??= this.initialize();
  }

  private async initialize(): Promise<void> {
    this.network.connected$.pipe(distinctUntilChanged()).subscribe(online => {
      if (online && this.actor) void this.synchronize();
    });
    this.auth.profile$.pipe(distinctUntilChanged((a, b) => a?.id === b?.id)).subscribe(profile => {
      this.data$.next(empty());
      this.syncError$.next('');
      if (profile && this.actor) void this.open().catch(() => {
        this.syncError$.next('No se pudo abrir el almacenamiento local. Vuelve a intentar.');
      });
    });
    await this.network.start();
    try {
      await this.storage.create();
      const legacy = await this.storage.get('vandicash-ap4-simulaciones');
      this.legacyPending$.next(Array.isArray(legacy?.pendientes) ? legacy.pendientes.length : 0);
    } catch {
      // La cola vigente usa su propia base persistente.
    }
  }

  get offline(): boolean {
    return this.network.connected$.value === false || !navigator.onLine;
  }

  private get actor(): string | undefined {
    const id = this.auth.backend.storedUser();
    return id && id === this.auth.profile$.value?.id ? id : undefined;
  }

  async cachedAccess(): Promise<Profile | null> {
    const id = this.auth.backend.storedUser();
    if (!id) return null;
    const cache = await this.store.read(id).catch(() => null);
    const elapsed = Date.now() - (cache?.verifiedAt ?? 0);
    return cache?.profile?.id === id && cache.profile.active && elapsed >= 0 && elapsed < lease
      && this.auth.backend.storedUser() === id ? cache.profile : null;
  }

  async open(): Promise<void> {
    const id = this.actor;
    if (!id) return;
    const cache = await this.store.read(id);
    if (this.actor === id) this.data$.next(cache);
    if (!this.offline) await this.synchronize();
  }

  async save(plan: Plan, lender: string | null = null): Promise<boolean> {
    const id = this.actor;
    if (!id || !await this.cachedAccess()) throw new Error('Conéctate para verificar tu cuenta antes de guardar.');
    if (!validMoney(plan.monto) || !Number.isInteger(plan.plazo) || plan.plazo < 1 || plan.plazo > 120) {
      throw new Error('Revisa el monto y el plazo.');
    }
    const item: Item = { ...plan, id: operationId(), lender, status: 'pending' };
    const state = await this.store.update(id, cache => {
      if (lender && (cache.profile?.role !== 'client' || !cache.lenders.some(row => row.lender_id === lender && row.active))) {
        throw new Error('Selecciona un prestamista asociado.');
      }
      if (lender && cache.items.some(row => row.lender === lender && row.status !== 'synced'
        && row.retryable !== false && row.monto === plan.monto && row.plazo === plan.plazo && row.frecuencia === plan.frecuencia)) {
        throw new Error('Esta solicitud ya está en la cola.');
      }
      cache.items.push(item);
    });
    if (this.actor === id) this.data$.next(state);
    if (!this.offline) await this.synchronize();
    return this.actor === id && (await this.store.read(id)).items.some(row => row.id === item.id && row.status === 'synced');
  }

  synchronize(): Promise<void> {
    const id = this.actor;
    if (!id || this.offline) return Promise.resolve();
    if (this.running) return this.running;
    clearTimeout(this.retry);
    this.running = this.process(id).finally(() => {
      this.running = undefined;
      if (this.actor && !this.offline) {
        if (this.syncError$.value) this.retry = setTimeout(() => void this.synchronize(), 15000);
        else if (this.data$.value.items.some(item => item.status === 'pending')) void this.synchronize();
      }
    });
    return this.running;
  }

  private async process(id: string): Promise<void> {
    this.syncing$.next(true);
    this.syncError$.next('');
    try {
      let profile: Profile | null;
      try {
        profile = await this.auth.refresh();
      } catch (error) {
        const failure = error as { status?: number; code?: string };
        if (!isAuthRetryableFetchError(error) && (failure.status === 401 || failure.status === 403
          || failure.code === 'PGRST116' || this.auth.profile$.value === null)) {
          await this.store.update(id, cache => { delete cache.profile; delete cache.verifiedAt; });
          if (this.actor === id) this.auth.profile$.next(null);
        }
        throw error;
      }
      if (!profile || this.actor !== id) return;
      const lenders = profile.role === 'client'
        ? (await this.lending.rows<Relationship>('lender_clients')).filter(row => row.active) : [];
      if (this.actor !== id) return;
      const cache = await this.update(id, state => {
        state.profile = profile;
        state.lenders = lenders;
        state.verifiedAt = Date.now();
      });
      for (const item of cache.items) {
        if (this.actor !== id || this.offline) return;
        if (item.status === 'synced' || item.retryable === false) continue;
        try {
          const result = await this.lending.rpc<string>('sync_client_item', {
            p_actor: id, p_id: item.id, p_kind: item.lender ? 'request' : 'simulation', p_lender: item.lender,
            p_principal: item.monto, p_months: item.plazo, p_frequency: item.frecuencia,
          });
          if (result !== item.id) throw new Error('Supabase no devolvió la confirmación de este registro.');
          await this.update(id, state => {
            Object.assign(state.items.find(row => row.id === item.id)!, { status: 'synced', error: undefined });
            state.lastSync = Date.now();
          });
        } catch (error) {
          const {code, message} = error as { code?: string; message?: string };
          const retryable = !['PT409','P0001','23514','22P02'].includes(code ?? '');
          await this.update(id, state => {
            const row = state.items.find(record => record.id === item.id);
            if (row && row.status !== 'synced') Object.assign(row, { status: 'error', error: message, retryable });
          });
          if (retryable) throw error;
        }
      }
      await this.update(id, state => { state.lastSync = Date.now(); });
    } catch {
      if (this.actor === id) this.syncError$.next('No se pudo sincronizar con Supabase. Los registros siguen guardados.');
    } finally {
      this.syncing$.next(false);
    }
  }

  private async update(id: string, change: (state: ClientCache) => void): Promise<ClientCache> {
    const cache = await this.store.update(id, change);
    if (this.actor === id) this.data$.next(cache);
    return cache;
  }
}
