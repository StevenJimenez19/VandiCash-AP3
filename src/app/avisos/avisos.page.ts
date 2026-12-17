import { Component } from '@angular/core';
import { NoticeCenter } from '../core/notice-center.service';
@Component({selector:'app-avisos',templateUrl:'./avisos.page.html',standalone:false})
export class AvisosPage {
 constructor(public center:NoticeCenter) {}
 ionViewWillEnter():void { this.center.fresh$.next(false); void this.center.refresh(); }
 async refrescar(event:any):Promise<void> { try { await this.center.refresh(); } finally { await event.target.complete(); } }
}
