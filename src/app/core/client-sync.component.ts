import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular/lazy';
import { OfflineService } from '../offline.service';

@Component({
  selector: 'app-client-sync', standalone: true, imports: [CommonModule, IonicModule],
  template: `<section *ngIf="offline.data$ | async as data"><h2>Sincronización</h2>
    <p class="summary">Los registros pendientes permanecen guardados hasta recibir confirmación de Supabase.</p>
    <p *ngIf="offline.syncError$ | async as error" role="alert">{{ error }}</p>
    <p *ngIf="offline.legacyPending$ | async as count">{{ count }} registros anteriores pendientes de revisión en el simulador.</p>
    <ion-button fill="outline" size="small" [disabled]="(offline.syncing$ | async) || offline.offline" (click)="offline.synchronize()">Sincronizar ahora</ion-button>
    <ul><ng-container *ngFor="let item of data.items"><li *ngIf="item.status !== 'synced'"><strong>{{ item.lender ? 'Solicitud' : 'Simulación' }}</strong> · {{ item.monto | currency:'DOP':'RD$ ' }}<small>{{ item.error || 'Pendiente de confirmación' }}</small></li></ng-container></ul>
    <p class="summary" *ngIf="!hasPending(data.items)">No hay registros pendientes.</p>
  </section>`,
  styles: [`h2{font-size:17px;margin:0 0 10px}p,li{font-size:13px;line-height:1.5}.summary,small{color:var(--vc-muted)}ul{list-style:none;padding:0;margin:12px 0 0}li{padding:10px 0;border-top:1px solid var(--vc-line)}small{display:block;margin-top:3px}`],
})
export class ClientSyncComponent {
  constructor(public offline: OfflineService) {}
  hasPending(items: {status: string}[]): boolean { return items.some(item => item.status !== 'synced'); }
}
