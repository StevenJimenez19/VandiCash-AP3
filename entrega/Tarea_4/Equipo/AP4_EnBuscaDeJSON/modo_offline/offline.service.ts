import { Injectable } from '@angular/core';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { Storage } from '@ionic/storage-angular';
import { BehaviorSubject, Subject, distinctUntilChanged } from 'rxjs';
import { NetworkService } from './network.service';
import { environment } from '../environments/environment';

export interface Simulacion {
  id: string;
  monto: number;
  plazo: number;
  frecuencia: 'Quincenal' | 'Mensual';
  creada: string;
}

interface EstadoLocal {
  pendientes: Simulacion[];
  demostradas: Simulacion[];
  sincronizadas: Simulacion[];
}

const STORAGE_KEY = 'vandicash-ap4-simulaciones';

@Injectable({ providedIn: 'root' })
export class OfflineService {
  readonly data$ = new BehaviorSubject<EstadoLocal>({ pendientes: [], demostradas: [], sincronizadas: [] });
  readonly syncing$ = new BehaviorSubject(false);
  readonly syncError$ = new BehaviorSubject<string | null>(null);
  readonly syncCompleted$ = new Subject<Simulacion>();
  private ready?: Promise<void>;
  private writeChain: Promise<void> = Promise.resolve();
  private retryTimer?: ReturnType<typeof setTimeout>;

  constructor(private storage: Storage, private network: NetworkService) {}

  start(): Promise<void> {
    this.ready ??= this.initialize();
    return this.ready;
  }

  private async initialize(): Promise<void> {
    await this.storage.create();
    const saved = await this.storage.get(STORAGE_KEY) as EstadoLocal | null;
    if (saved) this.data$.next({
      pendientes: saved.pendientes ?? [],
      demostradas: saved.demostradas ?? [],
      sincronizadas: saved.sincronizadas ?? [],
    });
    this.network.connected$.pipe(distinctUntilChanged()).subscribe(connected => {
      if (connected) void this.synchronize();
    });
    await this.network.start();
  }

  async save(simulacion: Omit<Simulacion, 'id' | 'creada'>): Promise<boolean> {
    await this.start();
    const item: Simulacion = {
      ...simulacion,
      id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.floor(Math.random() * 1e16).toString(36)}`,
      creada: new Date().toISOString(),
    };
    await this.enqueue(async () => {
      const state = this.data$.value;
      await this.persist({ ...state, pendientes: [...state.pendientes, item] });
    });
    if (this.network.connected$.value) await this.synchronize();
    return this.data$.value.sincronizadas.some(saved => saved.id === item.id);
  }

  async synchronize(): Promise<void> {
    await this.start();
    if (!this.network.connected$.value || this.syncing$.value) return;
    this.syncing$.next(true);
    this.syncError$.next(null);
    try {
      await this.enqueue(async () => {
        for (const item of [...this.data$.value.pendientes]) {
          if (!this.network.connected$.value) break;
          try {
            const result = await this.send(item);
            if (result.status < 200 || result.status >= 300) {
              this.syncError$.next(`El servidor respondió HTTP ${result.status}.`);
              break;
            }
            const receipt = result.receipt;
            if (!receipt.ok || receipt.id !== item.id) {
              this.syncError$.next('La confirmación del servidor no coincide con el registro.');
              break;
            }
            // Solo se retira de la cola después de la confirmación del servidor.
            const state = this.data$.value;
            await this.persist({
              ...state,
              pendientes: state.pendientes.filter(pending => pending.id !== item.id),
              sincronizadas: [...state.sincronizadas, item],
            });
            this.syncCompleted$.next(item);
          } catch (error) {
            this.syncError$.next(error instanceof Error
              ? `No se pudo contactar al servidor: ${error.message}`
              : 'No se pudo contactar al servidor.');
            break; // Red intermitente: conserva el registro para otro intento.
          }
        }
      });
    } finally {
      this.syncing$.next(false);
      if (this.network.connected$.value && this.data$.value.pendientes.length > 0) {
        // WiFi puede reaparecer antes de que internet o el servidor respondan.
        this.retryTimer ??= setTimeout(() => {
          this.retryTimer = undefined;
          void this.synchronize();
        }, 15000);
      } else if (this.retryTimer) {
        clearTimeout(this.retryTimer);
        this.retryTimer = undefined;
      }
    }
  }

  private async send(item: Simulacion): Promise<{ status: number; receipt: { ok?: boolean; id?: string } }> {
    const url = `${environment.apiUrl}/simulaciones`;
    if (Capacitor.isNativePlatform()) {
      // Android usa su pila HTTP nativa; el WebView no interviene en la petición.
      const response = await CapacitorHttp.post({
        url,
        headers: { 'Content-Type': 'application/json' },
        data: item,
        connectTimeout: 8000,
        readTimeout: 8000,
      });
      const receipt = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
      return { status: response.status, receipt };
    }
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
      signal: AbortSignal.timeout(8000),
    });
    return { status: response.status, receipt: await response.json() };
  }

  private enqueue(action: () => Promise<void>): Promise<void> {
    const next = this.writeChain.then(action);
    this.writeChain = next.catch(() => undefined);
    return next;
  }

  private async persist(state: EstadoLocal): Promise<void> {
    await this.storage.set(STORAGE_KEY, state);
    this.data$.next(state);
  }
}
