import { ChangeDetectorRef, Component, OnDestroy } from '@angular/core';
import { RefresherCustomEvent } from '@ionic/angular';
import { IonItemSliding } from '@ionic/angular/lazy';
import { Subscription } from 'rxjs';
import { LendingService } from '../core/lending.service';
import { Notice, todayDO } from '../core/models';
interface Aviso {id:string;titulo:string;detalle:string;icono:string;tono:string;grupo:'Hoy'|'Anteriores'}
@Component({selector:'app-avisos',templateUrl:'./avisos.page.html',styleUrls:['./avisos.page.scss'],standalone:false})
export class AvisosPage implements OnDestroy {
 avisos:Aviso[]=[];message='';
 private refreshing=false;
 private refreshSubscription?:Subscription;
 constructor(private service:LendingService,private detector:ChangeDetectorRef) {}
 async ionViewWillEnter():Promise<void> {
  if(this.refreshing)return;
  this.refreshing=true;
  try{this.avisos=(await this.service.notices()).filter(n=>!n.read_at).map(n=>this.map(n));this.message='';}
  catch(e){this.message=(e as Error).message;}
  finally{this.refreshing=false;this.detector.markForCheck();}
 }
 ionViewDidEnter():void {this.refreshSubscription=this.service.refreshWhileVisible(()=>void this.ionViewWillEnter());}
 ionViewWillLeave():void {this.refreshSubscription?.unsubscribe();}
 ngOnDestroy():void {this.ionViewWillLeave();}
 map(n:Notice):Aviso {const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santo_Domingo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(n.created_at));return {id:n.id,titulo:n.title,detalle:n.body,icono:'notifications-outline',tono:'primary',grupo:day===todayDO()?'Hoy':'Anteriores'};}
 porGrupo(grupo:Aviso['grupo']):Aviso[] {return this.avisos.filter(a=>a.grupo===grupo);}
 async refrescar(event:RefresherCustomEvent):Promise<void> {try{await this.ionViewWillEnter();}finally{await event.target.complete();}}
 async eliminar(id:string,sliding?:IonItemSliding):Promise<void> {try{await this.service.readNotice(id);this.avisos=this.avisos.filter(a=>a.id!==id);await sliding?.close();}catch(e){this.message=(e as Error).message;}finally{this.detector.markForCheck();}}
 onSwipe(id:string,sliding:IonItemSliding):void {void this.eliminar(id,sliding);}
}
