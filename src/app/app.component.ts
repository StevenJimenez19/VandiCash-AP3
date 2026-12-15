import { ThemeService } from './core/theme.service';
import { ConnectivityService } from './core/connectivity.service';
import { NoticeCenter } from './core/notice-center.service';
import { Component, OnInit } from '@angular/core';
import { OfflineService } from './offline.service';
import { AuthService } from './core/auth.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: false,
})
export class AppComponent implements OnInit {
  readonly adminMenu = [
    {view:'home',label:'Inicio',icon:'home-outline'},
    {view:'clients',label:'Clientes',icon:'people-outline'},
    {view:'loans',label:'Préstamos',icon:'document-text-outline'},
    {view:'collections',label:'Cobros',icon:'map-outline'},
    {view:'history',label:'Historial de pagos',icon:'receipt-outline'},
    {view:'notices',label:'Notificaciones',icon:'notifications-outline'},
    {view:'sync',label:'Sincronización',icon:'sync-outline'},
    {view:'profile',label:'Perfil',icon:'person-outline'},
    {view:'settings',label:'Configuración',icon:'settings-outline'},
  ];
  constructor(private offline: OfflineService, public auth: AuthService, public notices: NoticeCenter, public theme: ThemeService, public connectivity: ConnectivityService) {}

  ngOnInit(): void {
    void this.offline.start().catch(() => undefined);
  }
}
