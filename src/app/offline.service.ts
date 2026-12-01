import { Injectable } from '@angular/core';
import { Storage } from '@ionic/storage-angular';
import { BehaviorSubject, distinctUntilChanged } from 'rxjs';
import { NetworkService } from './network.service';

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
}

const STORAGE_KEY = 'vandicash-ap4-simulaciones';

@Injectable({ providedIn: 'root' })
export class OfflineService {
  readonly data$ = new BehaviorSubject<EstadoLocal>({ pendientes: [], demostradas: [] });
  readonly syncing$ = new BehaviorSubject(false);
  private ready?: Promise<void>;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(private storage: Storage, private network: NetworkService) {}

  start(): Promise<void> {
    this.ready ??= this.initialize();
    return this.ready;
  }

  private async initialize(): Promise<void> {
    await this.storage.create();
    const saved = await this.storage.get(STORAGE_KEY) as EstadoLocal | null;
    if (saved) this.data$.next(saved);
    this.network.connected$.pipe(distinctUntilChanged()).subscribe(connected => {
      if (connected) void this.synchronize();
    });
    await this.network.start();
  }

  async save(simulacion: Omit<Simulacion, 'id' | 'creada'>): Promise<void> {
    await this.start();
    const item: Simulacion = {
      ...simulacion,
      id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
      creada: new Date().toISOString(),
    };
    await this.enqueue(async () => {
      const state = this.data$.value;
      await this.persist({ ...state, pendientes: [...state.pendientes, item] });
    });
    if (this.network.connected$.value) await this.synchronize();
  }

  async synchronize(): Promise<void> {
    await this.start();
    if (!this.network.connected$.value || this.syncing$.value) return;
    this.syncing$.next(true);
    try {
      await this.enqueue(async () => {
        if (!this.network.connected$.value) return;
        const state = this.data$.value;
        if (!state.pendientes.length) return;
        // Demostración local: no hay backend; no se envía nada a un servidor.
        await this.persist({
          pendientes: [],
          demostradas: [...state.demostradas, ...state.pendientes],
        });
      });
    } finally {
      this.syncing$.next(false);
    }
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
