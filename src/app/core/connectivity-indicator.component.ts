import { Component, EventEmitter, Output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular/lazy';
import { ConnectivityService } from './connectivity.service';

@Component({
  selector: 'app-connectivity-indicator', standalone: true, imports: [CommonModule, IonicModule, RouterLink],
  template: `<ng-container *ngIf="connection.view$ | async as view">
    <div class="connection-controls" [attr.data-state]="view.state">
      <button class="connection-pill" type="button" (click)="open($event)" aria-haspopup="dialog"
        [attr.aria-label]="view.label + (view.pending ? ', ' + view.pending + ' operaciones pendientes' : '') + '. Ver conectividad'">
        <span class="state-dot" aria-hidden="true"></span><span class="state-label" aria-live="polite">{{ view.label }}</span>
        <span class="pending-count" *ngIf="view.pending">{{ view.pending > 99 ? '99+' : view.pending }}</span>
      </button>
      <button class="refresh-connection" type="button" aria-label="Actualizar información" [disabled]="view.busy || refreshing()" (click)="refresh()"><ion-icon name="refresh-outline" aria-hidden="true"></ion-icon></button>
    </div>
    <ion-popover [isOpen]="opened" [event]="anchor" (didDismiss)="opened = false" aria-label="Estado de conectividad">
      <ng-template><section class="connection-detail"><h2>{{ view.label }}</h2><p role="status">{{ view.detail }}</p>
        <dl><dt>Red del dispositivo</dt><dd>{{ (connection.network.connected$ | async) ? 'Detectada' : 'Sin conexión' }}</dd>
          <dt>Supabase</dt><dd>{{ (connection.backend.communication$ | async) === 'online' ? 'Accesible' : 'Sin confirmar' }}</dd>
          <dt>Operaciones pendientes</dt><dd>{{ view.pending }}</dd></dl>
        <p *ngIf="connection.backend.lastContact$ | async as time" class="last-contact">Último contacto: {{ time | date:'dd/MM HH:mm:ss' }}</p>
        <ion-button *ngIf="connection.auth.profile$ | async as profile" fill="clear" size="small" [routerLink]="profile.role === 'lender' ? '/admin' : '/perfil'" [queryParams]="profile.role === 'lender' ? {view:'sync'} : {}" (click)="opened=false">Consultar sincronización</ion-button>
        <ion-button fill="clear" size="small" (click)="opened=false">Cerrar</ion-button>
      </section></ng-template>
    </ion-popover>
  </ng-container>`,
  styles: [`:host{display:block;min-width:0}.connection-controls{max-width:100%;display:flex;align-items:center;gap:3px;--state:var(--vc-success)}button{font:inherit;cursor:pointer;border:0;background:transparent;color:var(--vc-text);min-height:40px}.connection-pill{min-width:0;display:flex;align-items:center;gap:6px;border-radius:20px;padding:6px 9px;background:var(--vc-soft);font-size:11px;max-width:210px}.state-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.state-dot{width:8px;height:8px;flex:0 0 8px;background:var(--state);border-radius:50%}.refresh-connection{display:grid;place-items:center;width:36px;border-radius:50%}.refresh-connection ion-icon{font-size:19px}.refresh-connection:disabled{opacity:.45}.pending-count{flex-shrink:0;background:var(--vc-warning-bg);color:var(--vc-warning-text);border-radius:12px;padding:2px 5px;font-weight:700}[data-state=offline],[data-state=pending]{--state:var(--vc-warning-text)}[data-state=error]{--state:var(--vc-danger)}[data-state=checking]{--state:var(--vc-muted)}[data-state=syncing] .state-dot{background:transparent;border:2px solid var(--vc-line);border-top-color:var(--vc-accent);width:12px;height:12px;flex-basis:12px;animation:sync-spin .8s linear infinite}@keyframes sync-spin{to{transform:rotate(360deg)}}.connection-detail{padding:18px;color:var(--vc-text);background:var(--vc-surface)}h2{font-size:17px;margin:0 0 10px}p,dl{font-size:13px;line-height:1.5}dl{display:grid;grid-template-columns:1fr auto;gap:9px}dd{margin:0}dt,.last-contact{color:var(--vc-muted)}@media(max-width:360px){.connection-pill{max-width:150px;font-size:10px}.refresh-connection{width:30px}}`],
})
export class ConnectivityIndicatorComponent {
  @Output() readonly refreshRequested = new EventEmitter<void>();
  opened = false;
  anchor?: Event;
  readonly refreshing = signal(false);
  constructor(public connection: ConnectivityService) {}
  open(event: Event): void { this.anchor = event; this.opened = true; }
  async refresh(): Promise<void> {
    if (this.refreshing()) return;
    this.refreshing.set(true);
    try { await this.connection.refresh(); this.refreshRequested.emit(); }
    finally { this.refreshing.set(false); }
  }
}
