import { Injectable, NgZone, OnDestroy } from '@angular/core';
import { Network, ConnectionStatus } from '@capacitor/network';
import { PluginListenerHandle } from '@capacitor/core';
import { BehaviorSubject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class NetworkService implements OnDestroy {
  readonly connected$ = new BehaviorSubject<boolean | null>(null);
  readonly connectionType$ = new BehaviorSubject<ConnectionStatus['connectionType']>('unknown');
  private listener?: PluginListenerHandle;
  private starting?: Promise<void>;

  constructor(private zone: NgZone) {}

  start(): Promise<void> {
    this.starting ??= this.initialize().catch(error => {
      this.starting = undefined;
      throw error;
    });
    return this.starting;
  }

  async refresh(): Promise<void> {
    await this.start();
    this.update(await Network.getStatus());
  }

  private async initialize(): Promise<void> {
    // El listener avisa de cambios; getStatus establece el estado inicial.
    this.listener ??= await Network.addListener('networkStatusChange', status => this.update(status));
    this.update(await Network.getStatus());
  }

  private update(status: ConnectionStatus): void {
    // Los eventos nativos pueden llegar fuera de la zona de Angular.
    this.zone.run(() => {
      this.connected$.next(status.connected);
      this.connectionType$.next(status.connectionType);
    });
  }

  ngOnDestroy(): void {
    void this.listener?.remove();
  }
}
