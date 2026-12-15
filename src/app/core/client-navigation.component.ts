import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { IonicModule } from '@ionic/angular/lazy';
import { NoticeCenter } from './notice-center.service';

@Component({
  selector: 'app-client-navigation', standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, IonicModule],
  template: `<ion-footer class="ion-no-border"><nav aria-label="Navegación principal">
    <a routerLink="/simulador" routerLinkActive="active"><ion-icon name="calculator-outline"></ion-icon><span>Simulador</span></a>
    <a routerLink="/prestamo" routerLinkActive="active"><ion-icon name="document-text-outline"></ion-icon><span>Préstamo</span></a>
    <a routerLink="/avisos" routerLinkActive="active" [class.fresh]="center.fresh$ | async"><ion-icon name="notifications-outline"></ion-icon><span>Avisos</span><ion-badge *ngIf="center.unread$ | async as count" [attr.aria-label]="count + ' avisos sin leer'">{{ count > 99 ? '99+' : count }}</ion-badge></a>
    <a routerLink="/perfil" routerLinkActive="active"><ion-icon name="person-circle-outline"></ion-icon><span>Perfil</span></a>
  </nav></ion-footer>`,
  styles: [`:host{display:block;flex-shrink:0}nav{display:flex;background:var(--vc-surface);padding-bottom:env(safe-area-inset-bottom,0px);border-top:1px solid var(--vc-line)}a{position:relative;display:flex;flex:1;min-height:62px;align-items:center;justify-content:center;gap:4px;flex-direction:column;text-decoration:none;color:var(--vc-muted);font-size:11px}ion-icon{font-size:23px}.active{color:var(--vc-accent);background:var(--vc-soft);font-weight:700}ion-badge{position:absolute;top:3px;left:53%;font-size:10px}.fresh ion-icon{animation:arrival 1s ease-in-out 3}@keyframes arrival{50%{transform:rotate(15deg);color:var(--vc-accent)}}`],
})
export class ClientNavigationComponent {
  constructor(public center: NoticeCenter) {}
}
