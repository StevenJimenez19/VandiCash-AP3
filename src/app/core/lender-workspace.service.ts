import { Injectable } from '@angular/core';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { BehaviorSubject, distinctUntilChanged } from 'rxjs';
import { NetworkService } from '../network.service';
import { LenderSettings, operationId, validMoney } from './admin-tools';
import { AuthService } from './auth.service';
import { LendingService } from './lending.service';
import {
  AuditOperation, LenderCache, LenderOfflineStore, LenderOperation, OperationKind, OperationPayload,
  RegistrationDraft, awaitingServer, projectedInstallments, selectedBalance,
} from './lender-offline-store';
import { Profile } from './models';
import type { CollectionLocation } from './collection-location';

const OFFLINE_ACCESS_MS = 24 * 60 * 60 * 1000;
const RETRY_MS = 15_000;
const SYNC_TIMEOUT_MS = 20_000;

class SyncTimeoutError extends Error {
  constructor() { super('Sincronización interrumpida por tiempo de espera.'); }
}

type SyncState = 'idle' | 'online' | 'offline' | 'unavailable' | 'syncing' | 'synced' | 'error' | 'conflict';

function details(error: unknown): { code?: string; message?: string; status?: number } {
  return typeof error === 'object' && error !== null ? error : {};
}

function unreachable(error: unknown): boolean {
  const { code, message, status } = details(error);
  return isAuthRetryableFetchError(error) || /^PGRST00[0-3]$/.test(code ?? '')
    || !!(status && status >= 500) || /failed to fetch|networkerror|load failed|timeout|timed out|tiempo de conexión|could not connect/i.test(message ?? '');
}

@Injectable({ providedIn: 'root' })
export class LenderWorkspaceService {
  readonly cache$ = new BehaviorSubject<LenderCache>({ operations: [] });
  readonly status$ = new BehaviorSubject<SyncState>('idle');
  readonly message$ = new BehaviorSubject('');
  private actor?: string;
  private running?: Promise<void>;
  private retry?: ReturnType<typeof setTimeout>;
  private accessTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private auth: AuthService,
    private lending: LendingService,
    private network: NetworkService,
    private store: LenderOfflineStore,
  ) {
    network.connected$.pipe(distinctUntilChanged()).subscribe(connected => {
      if (!this.actor || connected === null) return;
      if (connected) void this.synchronize();
      else this.status$.next('offline');
    });
    auth.profile$.subscribe(profile => {
      if (this.actor && (!profile || profile.id !== this.actor || profile.role !== 'lender')) this.clear();
    });
    window.addEventListener('storage', event => {
      if (this.actor && (event.key === null || event.key === this.auth.backend.sessionKey || event.key === this.auth.backend.logoutKey) &&
          this.auth.backend.storedUser() !== this.actor) this.clear();
    });
    document.addEventListener('visibilitychange', () => {
      if (this.actor && document.visibilityState === 'visible') void this.synchronize();
    });
  }

  get offline(): boolean {
    return this.network.connected$.value === false || !navigator.onLine;
  }

  async cachedAccess(): Promise<Profile | null> {
    const actor = this.auth.backend.storedUser();
    if (!actor) return null;
    const cache = await this.store.read(actor).catch(() => null);
    const snapshot = cache?.snapshot;
    if (!snapshot || snapshot.profile.id !== actor || snapshot.profile.role !== 'lender' || !snapshot.profile.active
        || this.auth.backend.storedUser() !== actor || Date.now() < snapshot.downloadedAt
        || Date.now() - snapshot.downloadedAt >= OFFLINE_ACCESS_MS) return null;
    return snapshot.profile;
  }

  async activate(): Promise<boolean> {
    this.auth.listen();
    void this.network.start().catch(() => undefined);
    let profile: Profile | null;
    let verified = false;
    try {
      if (this.offline) profile = await this.cachedAccess();
      else {
        profile = await this.auth.refresh();
        verified = true;
      }
    } catch (error) {
      if (!unreachable(error)) {
        await this.invalidate(this.auth.backend.storedUser());
        return false;
      }
      profile = await this.cachedAccess();
      this.status$.next('unavailable');
    }
    if (!profile || !profile.active || profile.role !== 'lender' || profile.id !== this.auth.backend.storedUser()) return false;
    const cache = await this.store.read(profile.id).catch((): LenderCache => ({ operations: [] }));
    if (profile.id !== this.auth.backend.storedUser()) return false;
    this.actor = profile.id;
    this.auth.profile$.next(profile);
    this.cache$.next(cache);
    this.armExpiry(verified ? Date.now() : cache.snapshot?.downloadedAt);
    if (this.offline) this.status$.next('offline');
    return true;
  }

  async enqueue<K extends OperationKind>(kind: K, payload: OperationPayload[K]): Promise<string> {
    const actor = this.currentActor();
    if (!actor) throw new Error('Vuelve a iniciar sesión para guardar una operación.');
    const id = operationId();
    const cache = await this.store.update(actor, state => {
      if (!state.snapshot?.queueSupported) throw new Error('Sincroniza una vez la cartera para activar el guardado local.');
      const signature = JSON.stringify(payload, (key, value) => key === 'paidAt' ? value.slice(0, 10) : value);
      const duplicate = state.operations.some(operation => {
        if (operation.kind !== kind || operation.status === 'conflict') return false;
        if (operation.status === 'synced') {
          const data = state.snapshot!.data;
          if (operation.kind === 'payment' ? data.payments.some(payment => payment.id === operation.entity)
              : operation.kind !== 'loan' || data.loans.some(loan => loan.id === operation.entity)) return false;
        }
        return JSON.stringify(operation.payload, (key, value) => key === 'paidAt' ? value.slice(0, 10) : value) === signature;
      });
      if (duplicate) throw new Error('Ya tienes esta operación en la cola.');
      const operation = { id, actor, kind, payload, createdAt: new Date().toISOString(), status: 'pending', attempts: 0 } as LenderOperation;
      operation.expected = this.expected(state, operation);
      state.operations.push(operation);
    });
    if (this.currentActor() === actor) {
      this.cache$.next(cache);
      this.message$.next('Cambios guardados localmente.');
      if (!this.offline) void this.synchronize();
    }
    return id;
  }

  async acknowledge(id: string): Promise<void> {
    const actor = this.currentActor();
    if (!actor) return;
    await this.update(actor, cache => {
      const operation = cache.operations.find(item => item.id === id);
      if (operation?.status === 'conflict') operation.reviewed = true;
    });
    await this.synchronize();
  }

  synchronize(): Promise<void> {
    if (this.running) return this.running;
    const actor = this.currentActor();
    if (!actor) return Promise.resolve();
    if (this.offline) {
      this.status$.next('offline');
      return Promise.resolve();
    }
    clearTimeout(this.retry);
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((_, reject) => {
      timeoutId = setTimeout(() => reject(new SyncTimeoutError()), SYNC_TIMEOUT_MS);
    });
    this.running = Promise.race([this.performSync(actor), timeout])
      .catch(error => {
        if (error instanceof SyncTimeoutError) {
          if (this.status$.value === 'syncing') this.status$.next('unavailable');
          this.message$.next('La sincronización tardó demasiado. Se mostrarán los datos guardados y se reintentará automáticamente.');
          return;
        }
        throw error;
      })
      .finally(() => {
        clearTimeout(timeoutId);
        this.running = undefined;
        if (this.currentActor() && ['error', 'unavailable'].includes(this.status$.value) && !this.offline) {
          this.retry = setTimeout(() => void this.synchronize(), RETRY_MS);
        }
        const first = this.cache$.value.operations.find(item => awaitingServer(item) || item.status === 'conflict' && !item.reviewed);
        if (this.status$.value === 'synced' && first?.status === 'pending' && !this.offline) {
          void this.synchronize();
        }
      });
    return this.running;
  }

  private async performSync(actor: string): Promise<void> {
    this.status$.next('syncing');
    try {
      let profile: Profile | null;
      try { profile = await this.auth.refresh(); }
      catch (error) {
        if (!unreachable(error)) {
          await this.invalidate(actor);
          return;
        }
        throw error;
      }
      if (!profile || profile.id !== actor || profile.role !== 'lender' || !profile.active) {
        await this.invalidate(actor);
        return;
      }
      if (this.currentActor() !== actor) return;
      let blocked = false;
      while (!this.offline && this.currentActor() === actor) {
        const cache = await this.store.read(actor);
        const operation = cache.operations.find(item => awaitingServer(item) || (item.status === 'conflict' && !item.reviewed));
        if (!operation) break;
        if (operation.status === 'conflict') { blocked = true; break; }
        await this.update(actor, state => {
          const live = state.operations.find(item => item.id === operation.id);
          if (live && awaitingServer(live)) {
            live.status = 'syncing';
            live.attempts++;
            live.error = undefined;
          }
        });
        if (this.currentActor() !== actor) return;
        try {
          const receipt = await this.lending.rpc<{ operation: string; entity: string }>('sync_lender_operation', {
            p_actor: operation.actor, p_id: operation.id, p_kind: operation.kind, p_payload: operation.payload, p_expected: operation.expected,
          });
          if (receipt?.operation !== operation.id || !receipt.entity) throw new Error('Supabase no confirmó esta operación.');
          await this.setResult(actor, operation.id, 'synced', undefined, receipt.entity);
        } catch (error) {
          const { code, message } = details(error);
          const conflict = ['PT409', 'P0001', '23505', '23514', '22P02'].includes(code ?? '');
          await this.setResult(actor, operation.id, conflict ? 'conflict' : 'error', message ?? 'Confirmación pendiente.');
          if (!conflict) throw error;
          blocked = true;
          break;
        }
      }
      if (this.currentActor() !== actor) return;
      const downloadedAt = Date.now();
      const [data, settings, notices, audit, account, registrations, locations] = await Promise.all([
        this.lending.rpc<Awaited<ReturnType<LendingService['snapshot']>>>('lender_portfolio_snapshot').catch((error: unknown) => {
          if (details(error).code === 'PGRST202') return this.lending.snapshot();
          throw error;
        }),
        this.lending.rows<LenderSettings>('settings'), this.lending.notices(), this.lending.rows<AuditOperation>('audit_logs'),
        this.auth.backend.client.auth.getUser(),
        this.lending.rows<RegistrationDraft>('client_registration_drafts').catch((error: unknown) => {
          if (['PGRST205', '42P01'].includes(details(error).code ?? '')) return null;
          throw error;
        }),
        this.lending.rows<CollectionLocation>('collection_locations')
          .then(points => ({ points, error: '' }))
          .catch((error: unknown) => ({
            points: [] as CollectionLocation[],
            error: ['PGRST205', '42P01'].includes(details(error).code ?? '')
              ? 'Aplica la migración de puntos de cobro para consultar las ubicaciones autorizadas.'
              : 'No se pudieron consultar los puntos autorizados en Supabase. Actualiza para reintentar.',
          })),
      ]);
      if (account.error) throw account.error;
      if (this.currentActor() !== actor || account.data.user?.id !== actor) return;
      const cache = await this.update(actor, state => {
        if ((state.snapshot?.downloadedAt ?? 0) > downloadedAt) return;
        state.snapshot = {
          data, profile, settings: settings.find(item => item.lender_id === actor), notices, audit,
          collectionLocations: locations.points, collectionLocationsError: locations.error,
          registrations: registrations ?? [], email: account.data.user?.email ?? '',
          downloadedAt, queueSupported: registrations !== null,
        };
      });
      this.armExpiry(cache.snapshot?.downloadedAt);
      this.status$.next(blocked ? 'conflict' : registrations === null ? 'online' : 'synced');
      this.message$.next(blocked ? 'Revisa el conflicto para continuar con la cola.' : '');
    } catch (error) {
      if (this.currentActor() !== actor) return;
      this.status$.next(this.offline ? 'offline' : unreachable(error) ? 'unavailable' : 'error');
      if (!unreachable(error) && !this.offline) this.message$.next(details(error).message ?? 'No se pudo completar la sincronización.');
    }
  }

  private currentActor(): string | undefined {
    if (this.actor && this.actor === this.auth.backend.storedUser() && this.actor === this.auth.profile$.value?.id) return this.actor;
    return undefined;
  }

  private async update(actor: string, mutate: (cache: LenderCache) => void): Promise<LenderCache> {
    const state = await this.store.update(actor, mutate);
    if (this.currentActor() === actor) this.cache$.next(state);
    return state;
  }

  private setResult(actor: string, id: string, status: 'synced' | 'error' | 'conflict', error?: string, entity?: string) {
    return this.update(actor, cache => {
      const operation = cache.operations.find(item => item.id === id);
      if (operation && (operation.status !== 'synced' || status === 'synced')) Object.assign(operation, { status, error, entity });
    });
  }

  private expected(cache: LenderCache, operation: LenderOperation): LenderOperation['expected'] {
    const data = cache.snapshot!.data;
    switch (operation.kind) {
      case 'payment': {
        const { loan, installment, amount } = operation.payload;
        const available = selectedBalance(projectedInstallments(cache), loan, installment);
        if (!validMoney(amount) || amount > available) throw new Error('El importe supera el saldo local disponible.');
        return { balance: available };
      }
      case 'loan': {
        const { client } = operation.payload;
        const queued = cache.operations.filter(item => item.kind === 'loan' && item.payload.client === client &&
          (awaitingServer(item) || item.status === 'synced' && !data.loans.some(loan => loan.id === item.entity))).length;
        return { loanCount: data.loans.filter(loan => loan.client_id === client).length + queued };
      }
      case 'contact': {
        const client = operation.payload.client;
        const contact = data.profiles.find(profile => profile.id === client);
        if (!contact) throw new Error('El cliente no está en la cartera guardada.');
        if (cache.operations.some(item => item.kind === 'contact' && item.payload.client === contact.id && awaitingServer(item))) {
          throw new Error('Sincroniza la edición pendiente antes de volver a editar este contacto.');
        }
        return { name: contact.full_name, phone: contact.phone, address: contact.address };
      }
      case 'association': {
        const { client } = operation.payload;
        return {
          active: data.relationships.find(item => item.client_id === client)?.active ?? null,
          identification: data.profiles.find(item => item.id === client)?.identification ?? null,
        };
      }
      case 'profile': {
        const {full_name:name, phone, address} = cache.snapshot!.profile;
        return {name, phone, address};
      }
      case 'settings': {
        const settings = cache.snapshot!.settings;
        return {
          rate: settings ? Number(settings.default_rate) : null,
          months: settings?.default_months ?? null,
          frequency: settings?.default_frequency ?? null,
          theme: settings?.theme ?? null,
        };
      }
      default: return {};
    }
  }

  private async invalidate(actor?: string): Promise<void> {
    this.clear();
    this.auth.profile$.next(null);
    if (actor) await this.store.update(actor, cache => { delete cache.snapshot; }).catch(() => undefined);
  }

  private armExpiry(downloadedAt?: number): void {
    clearTimeout(this.accessTimer);
    if (!downloadedAt) return;
    this.accessTimer = setTimeout(() => {
      if (this.actor) {
        this.clear();
        this.auth.profile$.next(null);
        this.message$.next('Vuelve a iniciar sesión con internet para renovar el acceso a la cartera.');
      }
    }, Math.max(0, downloadedAt + OFFLINE_ACCESS_MS - Date.now()));
  }

  private clear(): void {
    this.actor = undefined;
    clearTimeout(this.retry);
    clearTimeout(this.accessTimer);
    this.cache$.next({ operations: [] });
    this.status$.next('idle');
    this.message$.next('');
  }
}
