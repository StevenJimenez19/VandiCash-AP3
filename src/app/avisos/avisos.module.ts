import { ConnectivityIndicatorComponent } from '../core/connectivity-indicator.component';
import { NoticePanelComponent } from './notice-panel.component';
import { ClientNavigationComponent } from '../core/client-navigation.component';
import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { IonicModule } from '@ionic/angular/lazy';
import { AvisosPageRoutingModule } from './avisos-routing.module';
import { AvisosPage } from './avisos.page';

@NgModule({
  imports: [ConnectivityIndicatorComponent,NoticePanelComponent,ClientNavigationComponent,CommonModule, IonicModule, AvisosPageRoutingModule],
  declarations: [AvisosPage],
})
export class AvisosPageModule {}
