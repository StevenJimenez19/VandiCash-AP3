import { ClientSyncComponent } from '../core/client-sync.component';
import { AppearanceComponent } from '../core/appearance.component';
import { ConnectivityIndicatorComponent } from '../core/connectivity-indicator.component';
import { ClientNavigationComponent } from '../core/client-navigation.component';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgModule } from '@angular/core';
import { IonicModule } from '@ionic/angular/lazy';
import { PerfilPageRoutingModule } from './perfil-routing.module';
import { PerfilPage } from './perfil.page';
import { CollectionLocationEditorComponent } from './collection-location-editor.component';

@NgModule({
  imports: [ClientSyncComponent,AppearanceComponent,ConnectivityIndicatorComponent,ClientNavigationComponent,CommonModule, FormsModule, IonicModule, PerfilPageRoutingModule, CollectionLocationEditorComponent],
  declarations: [PerfilPage],
})
export class PerfilPageModule {}
