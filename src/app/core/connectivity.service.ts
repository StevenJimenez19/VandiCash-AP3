import { Injectable, OnDestroy } from '@angular/core';
import { ToastController } from '@ionic/angular/lazy';
import { BehaviorSubject, Subscription, combineLatest, distinctUntilChanged, fromEvent, interval, merge } from 'rxjs';
import { NetworkService } from '../network.service';
import { OfflineService } from '../offline.service';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';
import { LenderWorkspaceService } from './lender-workspace.service';
import { awaitingServer } from './lender-offline-store';
import { NoticeCenter } from './notice-center.service';

export interface ConnectionView {
  state: 'checking' | 'online' | 'offline' | 'syncing' | 'error' | 'pending';
  label: string; detail: string; pending: number; busy: boolean;
}
export function connectionView(network: boolean | null, server: string, busy: boolean, error: string, pending: number): ConnectionView {
  const base = { pending, busy };
  if (network === false) return { ...base, state: 'offline', label: 'Sin conexión', detail: 'Sin red disponible. Los datos y las operaciones pendientes se conservan en este dispositivo.' };
  if (network === null) return { ...base, state: 'checking', label: 'Comprobando', detail: 'Comprobando la conexión del dispositivo.' };
  if (busy) return { ...base, state: 'syncing', label: 'Sincronizando', detail: 'Esperando confirmación de Supabase. Las operaciones financieras aún pendientes no están confirmadas.' };
  if (server === 'unavailable') return { ...base, state: 'error', label: 'Supabase no responde', detail: 'Hay una red detectada, pero no se pudo confirmar el acceso a Supabase. Comprueba internet o reintenta más tarde.' };
  if (error) return { ...base, state: 'error', label: 'Revisar sincronización', detail: error };
  if (server !== 'online') return { ...base, state: 'checking', label: 'Comprobando', detail: 'Red detectada. El acceso a internet y Supabase todavía no está confirmado.' };
  if (pending) return { ...base, state: 'pending', label: 'Cambios pendientes', detail: 'Internet y Supabase accesibles. Hay operaciones pendientes de sincronización o revisión.' };
  return { ...base, state: 'online', label: 'En línea', detail: 'Internet y Supabase accesibles. Las operaciones completadas fueron confirmadas por el servidor.' };
}

@Injectable({ providedIn: 'root' })
export class ConnectivityService implements OnDestroy {
  readonly view$ = new BehaviorSubject(connectionView(null, 'unknown', false, '', 0));
  private readonly subscriptions = new Subscription();
  private actor?: string;
  private wasSyncing = false;
  private lastToast = 0;
  private refreshing?: Promise<void>;

  constructor(public network: NetworkService, public backend: SupabaseService, public auth: AuthService,
    private workspace: LenderWorkspaceService, private offline: OfflineService,
    private notices: NoticeCenter, private toasts: ToastController) {
    this.subscriptions.add(combineLatest([
      auth.profile$, network.connected$, backend.communication$, workspace.status$, workspace.cache$, workspace.message$,
      offline.syncing$, offline.syncError$, offline.data$, offline.legacyPending$,
    ]).subscribe(([profile, connected, server, state, cache, workspaceError, syncing, clientError, client, legacy]) => {
      const lender = profile?.role === 'lender';
      const pending = !profile ? 0 : lender
        ? cache.operations.filter(row => awaitingServer(row) || row.status === 'conflict' && !row.reviewed).length
        : client.items.filter(row => row.status !== 'synced').length + legacy;
      const busy = !!profile && (lender ? state === 'syncing' : syncing);
      const conflict = lender ? state === 'conflict' : client.items.some(row => row.status === 'error' && row.retryable === false);
      const error = !profile ? '' : conflict ? 'Hay cambios que requieren revisión antes de continuar.'
        : lender ? ['error', 'unavailable'].includes(state) ? workspaceError || 'No se pudo completar la sincronización. Los cambios siguen guardados.' : '' : clientError;
      if (this.actor !== profile?.id) { this.actor = profile?.id; this.wasSyncing = false; }
      const view = connectionView(connected, server, busy, error, pending);
      this.view$.next(view);
      if (this.wasSyncing && !busy && connected && server === 'online' && !error && profile && Date.now() - this.lastToast > 12000) {
        this.lastToast = Date.now();
        void this.successToast();
      }
      this.wasSyncing = busy;
    }));
    this.subscriptions.add(network.connected$.pipe(distinctUntilChanged()).subscribe(connected => {
      backend.resetCommunication();
      if (connected) void backend.checkConnection();
    }));
    this.subscriptions.add(merge(interval(30000), fromEvent(document, 'visibilitychange')).subscribe(() => {
      if (document.visibilityState === 'visible' && network.connected$.value && Date.now() - (backend.lastContact$.value ?? 0) > 20000) {
        void backend.checkConnection();
      }
    }));
    void network.start().catch(() => undefined);
  }

  refresh(): Promise<void> {
    return this.refreshing ??= this.performRefresh().finally(() => { this.refreshing = undefined; });
  }

  private async performRefresh(): Promise<void> {
    await this.network.refresh().catch(() => undefined);
    if (this.network.connected$.value === false) return;
    await this.backend.checkConnection();
    if (this.auth.profile$.value?.role === 'lender') await this.workspace.synchronize();
    else if (this.auth.profile$.value) await this.offline.synchronize();
    if (this.auth.profile$.value) await this.notices.refresh();
  }

  private async successToast(): Promise<void> {
    const header = Array.from(document.querySelectorAll<HTMLElement>('ion-router-outlet ion-header'))
      .find(element => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden');
    const toast = await this.toasts.create({ message: 'Información sincronizada correctamente', duration: 2200,
      position: 'top', positionAnchor: header, icon: 'checkmark-circle-outline', cssClass: 'sync-toast', buttons: [{ icon: 'close-outline', role: 'cancel', htmlAttributes: { 'aria-label': 'Cerrar confirmación' } }] });
    await toast.present();
  }

  ngOnDestroy(): void { this.subscriptions.unsubscribe(); }
}
