import { Component } from '@angular/core';
import { RefresherCustomEvent } from '@ionic/angular/lazy';
import { AuthService } from '../core/auth.service';
import { LendingService } from '../core/lending.service';
@Component({selector:'app-perfil',templateUrl:'./perfil.page.html',styleUrls:['./perfil.page.scss'],standalone:false})
export class PerfilPage {
 name=''; phone=''; address=''; password=''; message=''; busy=false;
 constructor(public auth:AuthService,private service:LendingService) {}
 async ionViewWillEnter():Promise<void> {await this.run(async()=>{const p=await this.auth.refresh();this.name=p?.full_name||'';this.phone=p?.phone||'';this.address=p?.address||'';});}
 async refrescar(event:RefresherCustomEvent):Promise<void> {try{await this.ionViewWillEnter();}finally{await event.target.complete();}}
 async run(action:()=>Promise<void>):Promise<void> {if(this.busy)return;this.busy=true;this.message='';try{await action();}catch(e){this.message=(e as Error).message;}finally{this.busy=false;}}
 editar():Promise<void> {return this.run(async()=>{await this.service.rpc('update_profile',{p_name:this.name,p_phone:this.phone,p_address:this.address});await this.auth.refresh();this.message='Perfil guardado.';});}
 cambiar():Promise<void> {return this.run(async()=>{await this.auth.password(this.password);this.password='';this.message='Contraseña actualizada.';});}
}
