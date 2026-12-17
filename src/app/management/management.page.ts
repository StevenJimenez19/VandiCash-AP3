import { ConnectivityIndicatorComponent } from '../core/connectivity-indicator.component';
import { AccountOfflineStore } from '../core/lender-offline-store';
import { ClientNavigationComponent } from '../core/client-navigation.component';
import { ChangeDetectorRef, Component, OnDestroy, Optional } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular/lazy';
import { AlertController } from '@ionic/angular/lazy';
import { Subscription } from 'rxjs';
import { LongPressDirective, PinchZoomDirective } from '../core/financial-gestures.directive';
import { AuthService } from '../core/auth.service';
import { LendingService } from '../core/lending.service';
import { balance, todayDO, dayOffset, Installment, Loan, LoanRequest, Payment, Profile } from '../core/models';
import { operationId } from '../core/admin-tools';
interface PaymentForm {loan:string;installment:string;amount:number;method:string;reference:string;date:string}

@Component({selector:'app-management',standalone:true,imports:[ConnectivityIndicatorComponent,ClientNavigationComponent,CommonModule,FormsModule,RouterLink,IonicModule,LongPressDirective,PinchZoomDirective],templateUrl:'./management.page.html',styleUrls:['./management.page.scss']})
export class ManagementPage implements OnDestroy {
 data:Awaited<ReturnType<LendingService['snapshot']>>={profiles:[],relationships:[],requests:[],loans:[],installments:[],payments:[],allocations:[]};
 tab='dashboard'; busy=false; message=''; loaded=false; search=''; clientFilter=''; selectedClient='';
 from=''; to=''; collection='today'; statusFilter=''; linkId=''; identification='';
 form={client:'',principal:20000,rate:10,months:6,frequency:'Quincenal',start:todayDO(),request:null as string|null};
 payment:PaymentForm={loan:'',installment:'',amount:0,method:'cash',reference:'',date:todayDO()};
 protected pendingPayment?:{signature:string;key:string;paidAt:string;payload:PaymentForm};
 private clientRefresh?:Subscription;
 private readonly portfolioCache = new AccountOfflineStore<{data?: Awaited<ReturnType<LendingService['snapshot']>>}>('vandicash-client-portfolio',()=>({}));
 private get paymentStorageKey():string {return `vandicash-payment-intent:${this.auth.profile$.value?.id}`;}
 restorePayment():void {
  const saved=localStorage.getItem(this.paymentStorageKey);
  if(saved){this.pendingPayment=JSON.parse(saved);this.payment={...this.pendingPayment!.payload};this.message='Pago pendiente de confirmación. Reintenta los mismos datos para consultar o completar la operación sin duplicarla.';this.tab='payments';}
 }
 selectedLoan=''; receipt?:Payment; confirmedPaymentId='';
 registration={email:'',password:'',name:''};
 contact={name:'',phone:'',address:''};
 async registerClient():Promise<void> {
  await this.mutate(async()=>{const id=await this.auth.backend.registerClient(this.registration.email,this.registration.password,this.registration.name);this.linkId=id;this.registration.password='';await this.service.rpc('manage_client',{p_client:id,p_active:true});},'Cliente registrado y asociado. Debe confirmar su correo antes de entrar.');
 }
 selectClient(c:Profile):void {this.selectedClient=c.id;this.contact={name:c.full_name,phone:c.phone,address:c.address};}
 saveContact():Promise<void> {return this.mutate(()=>this.service.rpc('update_client_contact',{p_client:this.selectedClient,p_name:this.contact.name,p_phone:this.contact.phone,p_address:this.contact.address}),'Contacto guardado.');}
 balance=balance;today=todayDO();
 constructor(public auth:AuthService,private service:LendingService,private alerts:AlertController,@Optional() protected detector:ChangeDetectorRef|null=null) {}
 async installmentDetail(i:Installment):Promise<void> {const alert=await this.alerts.create({header:`Cuota ${i.number}`,message:`${i.due_date} · ${this.status(i)} · Saldo RD$ ${balance(i).toFixed(2)}`,buttons:['Cerrar']});await alert.present();}
 get admin():boolean {return this.auth.profile$.value?.role==='lender';}
 async ionViewWillEnter():Promise<void> {this.loaded=false;this.data={profiles:[],relationships:[],requests:[],loans:[],installments:[],payments:[],allocations:[]};this.receipt=undefined;this.pendingPayment=undefined;await this.load();this.selectedLoan=new URLSearchParams(window.location.search).get('loan') || '';if(this.admin)this.restorePayment();}
 ionViewDidEnter():void {if(!this.admin)this.clientRefresh=this.service.refreshWhileVisible(()=>void this.load());}
 ionViewWillLeave():void {this.clientRefresh?.unsubscribe();}
 ngOnDestroy():void {this.ionViewWillLeave();}
 async load():Promise<void> {
  await this.run(async()=>{
   const user=this.auth.profile$.value?.id;
   if(!user)return;
   const cached = !this.admin ? await this.portfolioCache.read(user).catch(()=>({data:undefined})) : undefined;
   if(this.auth.profile$.value?.id!==user)return;
   if(cached?.data){this.data=cached.data;this.loaded=true;}
   try {
    if(!navigator.onLine)throw new Error('Sin conexión.');
    await this.auth.refresh();const snapshot=await this.service.snapshot();
    if(user!==this.auth.profile$.value?.id)return;
    this.data=snapshot;this.loaded=true;this.today=todayDO();
    if(!this.admin)await this.portfolioCache.update(user,cache=>{cache.data=snapshot;});
   }catch(error){
    if(this.auth.profile$.value?.id!==user){
     this.data={profiles:[],relationships:[],requests:[],loans:[],installments:[],payments:[],allocations:[]};this.loaded=false;
     throw error;
    }
    if(!cached?.data)throw error;
    throw new Error('No se pudo actualizar. Se muestra la cartera guardada en este dispositivo.');
   }
  });
 }
 async run(action:()=>Promise<void>,success=''):Promise<void> {
  if(this.busy) return;this.busy=true;this.message='';
  try{await action();this.message=success;}catch(e){this.message=e instanceof Error?e.message:(e as {message?:string})?.message||'No se pudo completar la operación. No se ha confirmado ningún cambio.';}finally{this.busy=false;this.detector?.markForCheck();}
 }
 async mutate(action:()=>Promise<unknown>,success:string):Promise<void> {
  await this.run(async()=>{await action();this.data=await this.service.snapshot();},success);
 }
 name(id:string):string {return this.data.profiles.find(p=>p.id===id)?.full_name||id;}
 profile(id:string):Profile|undefined {return this.data.profiles.find(p=>p.id===id);}
 get clients():Profile[] {
  const ids=this.data.relationships.map(r=>r.client_id),q=this.search.toLocaleLowerCase();
  return this.data.profiles.filter(p=>ids.includes(p.id)&&[p.full_name,p.identification,p.phone].some(v=>v.toLocaleLowerCase().includes(q)));
 }
 relationshipActive(id:string):boolean {return !!this.data.relationships.find(r=>r.client_id===id&&r.active);}
 clientLoans(id:string):Loan[] {return this.data.loans.filter(l=>l.client_id===id);}
 loanBalance(id:string):number {return this.data.installments.filter(i=>i.loan_id===id).reduce((s,i)=>s+balance(i),0);}
 installments(id:string):Installment[] {return this.data.installments.filter(i=>i.loan_id===id).sort((a,b)=>a.number-b.number);}
 loanPayments(id:string):Payment[] {return this.data.payments.filter(p=>p.loan_id===id).sort((a,b)=>b.paid_at.localeCompare(a.paid_at));}
 overdue(id:string):boolean {return this.installments(id).some(i=>balance(i)>0&&i.due_date<this.today);}
 next(id:string):Installment|undefined {return this.installments(id).find(i=>balance(i)>0);}
 status(i:Installment):string {return balance(i)===0?'Pagada':i.due_date<this.today?'Vencida':Number(i.paid_interest)+Number(i.paid_principal)>0?'Parcial':'Pendiente';}
 daysLate(i:Installment):number {return Math.max(0,Math.round((Date.parse(this.today)-Date.parse(i.due_date))/86400000));}
 loan(id:string):Loan|undefined {return this.data.loans.find(l=>l.id===id);}
 get metrics():{label:string;value:number;money?:boolean}[] {
  const loans=this.data.loans,inst=this.data.installments,payments=this.data.payments;
  const sum=(items:Installment[],fn:(i:Installment)=>number)=>items.reduce((s,i)=>s+fn(i),0);
  if(!this.admin)return [
   {label:'Préstamos activos',value:loans.filter(l=>l.status==='active').length},
   {label:'Monto solicitado',value:this.data.requests.reduce((s,r)=>s+Number(r.principal),0),money:true},
   {label:'Capital aprobado',value:loans.reduce((s,l)=>s+Number(l.principal),0),money:true},
   {label:'Total pagado',value:sum(inst,i=>Number(i.paid_principal)+Number(i.paid_interest)),money:true},
   {label:'Saldo pendiente',value:sum(inst,balance),money:true},
   {label:'Cuotas vencidas',value:inst.filter(i=>i.due_date<this.today&&balance(i)>0).length},
  ];
  return [
   {label:'Clientes registrados',value:this.data.relationships.length}, {label:'Préstamos otorgados',value:loans.length},
   {label:'Activos',value:loans.filter(l=>l.status==='active').length}, {label:'Solicitudes pendientes',value:this.data.requests.filter(r=>r.status==='pending').length},
   {label:'Finalizados',value:loans.filter(l=>l.status==='completed').length}, {label:'Préstamos vencidos',value:loans.filter(l=>this.overdue(l.id)).length},
   {label:'Capital prestado',value:loans.reduce((s,l)=>s+Number(l.principal),0),money:true},
   {label:'Dinero recuperado',value:payments.reduce((s,p)=>s+Number(p.amount),0),money:true},
   {label:'Capital pendiente',value:sum(inst,i=>Number(i.principal)-Number(i.paid_principal)),money:true},
   {label:'Intereses cobrados',value:sum(inst,i=>Number(i.paid_interest)),money:true},
   {label:'Cobros de hoy pendientes',value:sum(inst.filter(i=>i.due_date===this.today),balance),money:true},
   {label:'Próximos 7 días',value:sum(inst.filter(i=>i.due_date>this.today&&i.due_date<=dayOffset(this.today,7)),balance),money:true},
   {label:'Cuotas atrasadas',value:inst.filter(i=>i.due_date<this.today&&balance(i)>0).length},
   {label:'Saldo total pendiente',value:sum(inst,balance),money:true},
  ];
 }
 get collections():Installment[] {
  return this.data.installments.filter(i=>{
   const l=this.loan(i.loan_id);if(!l) return false;
   if(this.clientFilter&&l.client_id!==this.clientFilter) return false;
   if(this.from&&i.due_date<this.from||this.to&&i.due_date>this.to) return false;
   if(this.statusFilter&&this.status(i)!==this.statusFilter) return false;
   const outstanding=balance(i)>0;
   if(this.collection==='completed') return !outstanding;
   if(!outstanding) return false;
   if(this.collection==='overdue') return i.due_date<this.today;
   if(this.collection==='today') return i.due_date===this.today;
   if(this.collection==='tomorrow') return i.due_date===dayOffset(this.today,1);
   return i.due_date>=this.today&&i.due_date<=dayOffset(this.today,Number(this.collection));
  }).sort((a,b)=>a.due_date.localeCompare(b.due_date));
 }
 get reportPayments():Payment[] {return this.data.payments.filter(p=>this.inRange(this.paymentDay(p))&&(!this.clientFilter||this.loan(p.loan_id)?.client_id===this.clientFilter));}
 paymentDay(p:Payment):string {return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santo_Domingo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(p.paid_at));}
 inRange(date:string):boolean {return (!this.from||date>=this.from)&&(!this.to||date<=this.to);}
 get reportLoans():Loan[] {return this.data.loans.filter(l=>this.inRange(l.start_date)&&(!this.clientFilter||l.client_id===this.clientFilter));}
 get report():{label:string;value:number}[] {
  const ids=this.reportPayments.map(p=>p.id),alloc=this.data.allocations.filter(a=>ids.includes(a.payment_id));
  const selectedLoans=this.data.loans.filter(l=>!this.clientFilter||l.client_id===this.clientFilter);
  const due=this.data.installments.filter(i=>selectedLoans.some(l=>l.id===i.loan_id)&&this.inRange(i.due_date));
  return [{label:'Ingresos del período',value:this.reportPayments.reduce((s,p)=>s+Number(p.amount),0)},
   {label:'Capital recuperado en el período',value:alloc.reduce((s,a)=>s+Number(a.principal),0)},
   {label:'Intereses cobrados en el período',value:alloc.reduce((s,a)=>s+Number(a.interest),0)},
   {label:'Capital otorgado en el período',value:this.reportLoans.reduce((s,l)=>s+Number(l.principal),0)},
   {label:'Deuda actual con vencimiento en el período',value:due.reduce((s,i)=>s+balance(i),0)},
   {label:'Cartera vencida del período (saldo actual)',value:due.filter(i=>i.due_date<this.today).reduce((s,i)=>s+balance(i),0)}];
 }
 link():Promise<void> {return this.mutate(()=>this.service.rpc('manage_client',{p_client:this.linkId.trim(),p_active:true,p_identification:this.identification}),'Cliente asociado.');}
 toggleClient(id:string):Promise<void> {return this.mutate(()=>this.service.rpc('manage_client',{p_client:id,p_active:!this.relationshipActive(id)}),'Estado de la relación actualizado.');}
 approve(r:LoanRequest):void {this.form={client:r.client_id,principal:Number(r.principal),rate:10,months:r.months,frequency:r.frequency,start:this.today,request:r.id};this.tab='loans';}
 newLoan():void {this.form={client:'',principal:20000,rate:10,months:6,frequency:'Quincenal',start:this.today,request:null};this.tab='loans';}
 grant():Promise<void> {return this.mutate(async()=>{await this.service.rpc('grant_loan',{p_client:this.form.client,p_principal:Number(this.form.principal),p_rate:Number(this.form.rate),p_months:Number(this.form.months),p_frequency:this.form.frequency,p_start:this.form.start,p_request:this.form.request});this.newLoan();},'Préstamo otorgado y calendario confirmado.');}
 rejectionNote='';
 reject(r:LoanRequest):Promise<void> {return this.mutate(()=>this.service.rpc('reject_request',{p_request:r.id,p_note:this.rejectionNote}),'Solicitud rechazada.');}
 collect(i:Installment):void {this.payment={loan:i.loan_id,installment:i.id,amount:balance(i),method:'cash',reference:'',date:this.today};this.tab='payments';}
 record():Promise<void> {
  return this.mutate(async()=>{
   const signature=JSON.stringify(this.payment);
   if(this.pendingPayment&&this.pendingPayment.signature!==signature) throw new Error('Hay un pago con resultado incierto. Reintenta los mismos datos y verifica el historial antes de cambiarlos.');
   const attempt=this.pendingPayment??={signature,key:operationId(),paidAt:this.payment.date===todayDO()?new Date().toISOString():this.payment.date+'T12:00:00-04:00',payload:{...this.payment}};
   localStorage.setItem(this.paymentStorageKey,JSON.stringify(attempt));
   let id:string;
   try {id=await this.service.rpc<string>('record_payment',{p_loan:this.payment.loan,p_amount:Number(this.payment.amount),p_method:this.payment.method,p_reference:this.payment.reference,p_paid_at:attempt.paidAt,p_key:attempt.key,p_installment:this.payment.installment||null});}
   catch(e){
    // SQLSTATE confirma rechazo y rollback; un error de red deja el intento para reintentar.
    if(/^[0-9A-Z]{5}$/.test((e as {code?:string}).code||'')){this.pendingPayment=undefined;localStorage.removeItem(this.paymentStorageKey);}
    throw e;
   }
   this.confirmedPaymentId=id;
   this.payment.amount=0;
   // La confirmación financiera precede a cualquier consulta secundaria del comprobante.
   localStorage.removeItem(this.paymentStorageKey);
   this.pendingPayment=undefined;
   try {const all=await this.service.rows<Payment>('payments');this.receipt=all.find(p=>p.id===id);}
   catch {throw new Error(`Pago confirmado (${id}). No se pudo consultar el comprobante. Actualiza el historial; no registres otro pago.`);}
  },'Pago confirmado por Supabase.');
 }
 download(p:Payment):void {
  this.receipt=p;
  const l=this.loan(p.loan_id),lines=['VandiCash — Comprobante de pago',`Número: ${p.id}`,`Cliente: ${l?this.name(l.client_id):''}`,`Préstamo: ${p.loan_id}`,`Importe: RD$ ${Number(p.amount).toFixed(2)}`,`Método: ${p.method}`,`Referencia: ${p.reference}`,`Fecha: ${p.paid_at}`,`Registrado por: ${p.recorded_by}`];
  for(const a of this.data.allocations.filter(a=>a.payment_id===p.id)){const i=this.data.installments.find(i=>i.id===a.installment_id);lines.push(`Cuota ${i?.number}: capital ${a.principal}, interés ${a.interest}`);}
  const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=`VandiCash-${p.id}.txt`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
}
