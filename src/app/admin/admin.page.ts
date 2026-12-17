import { ThemeService } from '../core/theme.service';
import { AppearanceComponent } from '../core/appearance.component';
import { ConnectivityIndicatorComponent } from '../core/connectivity-indicator.component';
import { NoticePanelComponent } from '../avisos/notice-panel.component';
import { NoticeCenter } from '../core/notice-center.service';
import { ChangeDetectorRef, Component, OnDestroy, Optional } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AlertController } from '@ionic/angular/lazy';
import { IonicModule } from '@ionic/angular/lazy';
import { Subscription } from 'rxjs';
import { ManagementPage } from '../management/management.page';
import { AuthService } from '../core/auth.service';
import { LendingService } from '../core/lending.service';
import { Installment, Loan, LoanRequest, Notice, Payment, Profile, balance, flatSchedule, todayDO } from '../core/models';
import { loanState, validMoney } from '../core/admin-tools';
import { NetworkService } from '../network.service';
import { LongPressDirective, PinchZoomDirective } from '../core/financial-gestures.directive';
import { LenderWorkspaceService } from '../core/lender-workspace.service';
import { CollectionRouteComponent } from './collection-route.component';
import { CollectionStop, collectionStops } from '../core/collection-location';
import { AuditOperation, LenderOperation, OperationKind, OperationPayload, RegistrationDraft, awaitingServer, projectedInstallments, selectedBalance } from '../core/lender-offline-store';

type View='home'|'clients'|'client'|'register'|'loans'|'loan'|'loan-form'|'collections'|'collection'|'payment-form'|'history'|'receipt'|'notices'|'profile'|'personal'|'security'|'settings'|'reports'|'guide'|'sync';
const VIEWS:View[]=['home','clients','client','register','loans','loan','loan-form','collections','collection','payment-form','history','receipt','notices','profile','personal','security','settings','reports','guide','sync'];
const AUDIT_LABELS:Record<string,string>={
 manage_client:'Asociación de cliente',update_client_contact:'Contacto actualizado',
 grant_loan:'Préstamo otorgado',reject_request:'Solicitud rechazada',update_lender_settings:'Preferencias actualizadas',
};
@Component({selector:'app-admin',standalone:true,imports:[AppearanceComponent,ConnectivityIndicatorComponent,NoticePanelComponent,CommonModule,FormsModule,RouterModule,IonicModule,LongPressDirective,PinchZoomDirective,CollectionRouteComponent],templateUrl:'./admin.page.html',styleUrls:['./admin.page.scss']})
export class AdminPage extends ManagementPage implements OnDestroy {
 view:View='home';clientId='';loanId='';installmentId='';paymentId='';
 clientState='all';loanFilter='all';loanSearch='';historySearch='';noticeFilter='all';
 contactOpen=false;accountEmail='';lastUpdated=0;
 notices:Notice[]=[];preferences={rate:10,months:6,frequency:'Quincenal',theme:'light' as 'light'|'dark'|'system'};
 personal={name:'',phone:'',address:'',password:''};
 operations:LenderOperation[]=[];
 registrations:RegistrationDraft[]=[];
 audit:AuditOperation[]=[];
 queueSupported=false;
 syncStatus='idle';
 syncMessage='';
 projected:Installment[]=[];
 routeStops:CollectionStop[]=[];
 routeLocationsError='';
 routeVisible=false;
 draftId='';
 private snapshotDate=0;
 readonly connections;private subscriptions=new Subscription();
 constructor(auth:AuthService,private lenderService:LendingService,private dialogs:AlertController,private router:Router,private route:ActivatedRoute,network:NetworkService,@Optional() detector:ChangeDetectorRef|null=null,@Optional() private workspace:LenderWorkspaceService|null=null, @Optional() public noticeCenter:NoticeCenter|null=null, @Optional() public theme:ThemeService|null=null) {
  super(auth,lenderService,dialogs,detector);this.connections=network.connected$;
  this.preferences.theme = theme?.preference$.value ?? 'system';
  this.subscriptions.add(route.queryParamMap.subscribe(params=>{
   const value=params.get('view') as View;this.view=VIEWS.includes(value)?value:'home';
   this.clientId=params.get('client')||'';this.loanId=params.get('loan')||'';this.installmentId=params.get('installment')||'';this.paymentId=params.get('payment')||'';
   const nextDraft=params.get('draft')||'';
   if(this.draftId && !nextDraft && this.view==='register')this.registration={name:'',email:'',password:''};
   this.draftId=nextDraft;
   if(params.has('collection'))this.collection=params.get('collection')||'today';
   this.contactOpen=false;this.detector?.markForCheck();
  }));
  if (workspace) {
   this.subscriptions.add(workspace.cache$.subscribe(cache => {
    this.operations = cache.operations;
    this.projected = projectedInstallments(cache);
    const snapshot = cache.snapshot;
    this.loaded = !!snapshot;
    this.queueSupported = !!snapshot?.queueSupported;
    if (snapshot) {
     this.today = todayDO();
     this.lastUpdated = snapshot.downloadedAt;
     if (this.snapshotDate !== snapshot.downloadedAt) {
      this.snapshotDate = snapshot.downloadedAt;
      this.data = snapshot.data;
      this.routeStops = collectionStops(
       snapshot.collectionLocations ?? [], this.data.profiles, this.data.loans, this.data.installments, this.today,
      );
      this.routeLocationsError = snapshot.collectionLocationsError ?? '';
      this.notices = [...snapshot.notices].sort((a,b)=>b.created_at.localeCompare(a.created_at));
      this.registrations = snapshot.registrations;
      this.audit = [...(snapshot.audit ?? [])].sort((a,b)=>b.created_at.localeCompare(a.created_at));
      this.accountEmail = snapshot.email;
      if (snapshot.settings && this.view !== 'settings') {
       const s = snapshot.settings;
       this.preferences = { rate: Number(s.default_rate), months: s.default_months, frequency: s.default_frequency, theme: this.theme?.preference$.value ?? s.theme };
      }
      if (this.view !== 'personal') {
       const p = snapshot.profile;
       this.personal = { name: p.full_name, phone: p.phone, address: p.address, password: this.personal.password };
      }
     }
    } else {
     this.snapshotDate = 0;
     this.accountEmail = '';
     this.pendingPayment = undefined;
     this.registration = {name:'',email:'',password:''};
     this.personal = {name:'',phone:'',address:'',password:''};
     this.payment = {loan:'',installment:'',amount:0,method:'cash',reference:'',date:todayDO()};
     this.contact = {name:'',phone:'',address:''};
     this.notices = [];
     this.registrations = [];
     this.audit = [];
     this.routeStops = [];
     this.routeLocationsError = '';
     this.receipt = undefined;
     this.data = {profiles:[],relationships:[],requests:[],loans:[],installments:[],payments:[],allocations:[]};
    }
    this.detector?.markForCheck();
   }));
   this.subscriptions.add(workspace.status$.subscribe(state => { this.syncStatus = state; this.detector?.markForCheck(); }));
   this.subscriptions.add(workspace.message$.subscribe(message => { this.syncMessage = message; this.detector?.markForCheck(); }));
  }
 }
 override ngOnDestroy():void {super.ngOnDestroy();this.subscriptions.unsubscribe();}
 override async ionViewWillEnter():Promise<void> {
  this.routeVisible = true;
  this.restorePayment();
  if (this.pendingPayment && this.payment.loan) await this.go('payment-form');
  await this.load();
 }
 override ionViewWillLeave():void {
  super.ionViewWillLeave();
  this.routeVisible = false;
  this.detector?.markForCheck();
 }
 showCollectionLoan(id:string):void {void this.go('loan',{loan:id});}
 override async load():Promise<void> {
  if (!this.workspace) return super.load();
  await this.workspace.synchronize();
  if (!this.auth.profile$.value && this.syncStatus === 'idle') await this.router.navigateByUrl('/login');
 }
 async refreshWorkspace(event: Event): Promise<void> {
  try { await this.load(); }
  finally { await (event.target as HTMLIonRefresherElement).complete(); }
 }
 get offline(): boolean {return this.connections.value === false || this.syncStatus === 'offline' || this.syncStatus === 'unavailable';}
 get pendingLegacy(): boolean {return !!this.pendingPayment;}
 get queueCount(): number {return this.operations.filter(item => awaitingServer(item) || item.status === 'conflict' && !item.reviewed).length;}
 get provisionalOutstanding(): number {return this.queueSupported ? selectedBalance(this.projected) : this.outstanding;}
 get syncLabel(): string {
  switch (this.syncStatus) {
   case 'offline': return 'Estás sin conexión. Puedes continuar trabajando con tu cartera guardada.';
   case 'unavailable': return 'Tienes red, pero Supabase no responde. Puedes continuar con tu cartera guardada.';
   case 'syncing': return 'Sincronizando información…';
   case 'synced': return 'Información sincronizada correctamente';
   case 'error': return 'No se pudo completar la sincronización';
   case 'conflict': return 'Una operación en conflicto requiere revisión.';
   case 'online': return 'Estás en línea';
   default: return 'Comprobando conexión…';
  }
 }
 operationLabel(operation: LenderOperation): string {
  switch (operation.kind) {
   case 'payment': return `Cobro de ${this.money(operation.payload.amount)} · ${this.code(operation.payload.loan)}`;
   case 'loan': return `Préstamo de ${this.money(operation.payload.principal)} · ${this.name(operation.payload.client)}`;
   case 'registration': return `Registro de ${operation.payload.name}`;
   case 'association': return `Asociación de ${this.name(operation.payload.client)}`;
   case 'contact': return `Contacto de ${operation.payload.name}`;
   case 'profile': return 'Información personal';
   case 'settings': return 'Preferencias del prestamista';
   case 'reject': return 'Rechazo de solicitud';
  }
 }
 operationStatus(operation: LenderOperation): string {
  if (this.offline && operation.status === 'syncing') return 'Pendiente';
  return {pending:'Pendiente',syncing:'Sincronizando',synced:'Sincronizada',error:'Error',conflict:'Conflicto'}[operation.status];
 }
 trackById(_index: number, record: {id: string | number}): string | number {return record.id;}
 async reviewConflict(operation: LenderOperation): Promise<void> {
  const alert = await this.dialogs.create({
   header: 'Resolver conflicto',
   message: 'Verifica el historial actualizado. Al continuar, esta operación quedará en revisión y la cola podrá avanzar. Si corresponde, prepara una nueva con los datos correctos.',
   buttons: [{ text: 'Volver', role: 'cancel' }, { text: 'Continuar cola', handler: () => {
    void this.run(async () => { await this.workspace?.acknowledge(operation.id); }, 'Conflicto revisado.');
   } }],
  });
  await alert.present();
 }
 private async queue<K extends OperationKind>(
  kind: K, payload: OperationPayload[K], after?: () => void,
 ): Promise<void> {
  await this.run(async () => {
   await this.workspace!.enqueue(kind, payload);
   after?.();
  }, 'Cambios guardados localmente. Consulta la cola para ver la confirmación de Supabase.');
 }
 go(view:View,params:Record<string,string>={}):Promise<boolean> {return this.router.navigate([], {relativeTo:this.route,queryParams:{view,...params}});}
 get firstName():string {return this.auth.profile$.value?.full_name.trim().split(' ')[0]||'prestamista';}
 get initials():string {return (this.auth.profile$.value?.full_name||'VC').split(' ').slice(0,2).map(v=>v[0]).join('').toUpperCase();}
 code(id:string):string {return `VC-${id.slice(0,8).toUpperCase()}`;}
 money(value:number):string {return new Intl.NumberFormat('es-DO',{style:'currency',currency:'DOP',currencyDisplay:'narrowSymbol',minimumFractionDigits:2}).format(value).replace('$','RD$');}
 state(l:Loan):string {return loanState(l,this.data.installments,this.today);}
 stateLabel(l:Loan):string {return this.state(l)==='completed'?'Finalizado':this.state(l)==='overdue'?'Vencido':'Activo';}
 get outstanding():number {return this.data.installments.reduce((s,i)=>s+balance(i),0);}
 get todayInstallments():Installment[] {return this.data.installments.filter(i=>i.due_date===this.today);}
 get todayReceived():number {return this.data.payments.filter(p=>this.paymentDay(p)===this.today).reduce((s,p)=>s+Number(p.amount),0);}
 get todayRemaining():number {return this.todayInstallments.reduce((s,i)=>s+balance(i),0);}
 get todayCompleted():number {return this.todayInstallments.filter(i=>balance(i)===0).length;}
 get pendingRequests():LoanRequest[] {return this.data.requests.filter(r=>r.status==='pending');}
 get nextCollection():Installment|undefined {return this.data.installments.filter(i=>balance(i)>0).sort((a,b)=>a.due_date.localeCompare(b.due_date)||a.number-b.number)[0];}
 get visibleClients():Profile[] {
  return this.clients.filter(c=>this.clientState==='all'||this.clientState==='inactive'&&!this.relationshipActive(c.id)||this.clientState==='overdue'&&this.clientOverdue(c.id)||this.clientState==='current'&&this.relationshipActive(c.id)&&!this.clientOverdue(c.id));
 }
 clientOverdue(id:string):boolean {return this.clientLoans(id).some(l=>this.overdue(l.id));}
 clientDebt(id:string):number {return this.clientLoans(id).reduce((s,l)=>s+this.loanBalance(l.id),0);}
 get currentClient():Profile|undefined {return this.profile(this.clientId);}
 get currentLoan():Loan|undefined {return this.loan(this.loanId||this.currentInstallment?.loan_id||'');}
 get currentInstallment():Installment|undefined {return this.data.installments.find(i=>i.id===this.installmentId);}
 get currentReceipt():Payment|undefined {return this.data.payments.find(p=>p.id===this.paymentId)||(this.receipt?.id===this.paymentId?this.receipt:undefined);}
 currentReceiptAvailable(id:string):boolean {return this.data.payments.some(payment=>payment.id===id);}
 get allClients():Profile[] {return this.data.profiles.filter(p=>this.data.relationships.some(r=>r.client_id===p.id));}
 get filteredLoans():Loan[] {const q=this.loanSearch.toLocaleLowerCase();return this.data.loans.filter(l=>(this.loanFilter==='all'||this.state(l)===this.loanFilter)&&[this.name(l.client_id),this.code(l.id)].some(s=>s.toLocaleLowerCase().includes(q)));}
 get filteredHistory():Payment[] {const q=this.historySearch.toLocaleLowerCase();return this.reportPayments.filter(p=>[this.name(this.loan(p.loan_id)?.client_id||''),this.code(p.loan_id),p.reference].some(s=>s.toLocaleLowerCase().includes(q))).sort((a,b)=>b.paid_at.localeCompare(a.paid_at));}
 get operationHistory():AuditOperation[] {
  const query=this.historySearch.toLocaleLowerCase();
  const date=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santo_Domingo',year:'numeric',month:'2-digit',day:'2-digit'});
  return this.audit.filter(operation=>{
   if(operation.action==='record_payment'||!this.inRange(date.format(new Date(operation.created_at))))return false;
   const client=this.loan(operation.entity_id)?.client_id??
     this.data.requests.find(request=>request.id===operation.entity_id)?.client_id??operation.entity_id;
   if(this.clientFilter&&this.clientFilter!==client)return false;
   return [this.auditLabel(operation),this.name(client),this.code(operation.entity_id)].some(value=>value.toLocaleLowerCase().includes(query));
  });
 }
 auditLabel(operation:AuditOperation):string {return AUDIT_LABELS[operation.action]??'Operación registrada';}
 get visibleNotices():Notice[] {return this.notices.filter(n=>this.noticeFilter==='all'||!n.read_at);}
 get unread():number {return (this.noticeCenter?.notices$.value ?? this.notices).filter(n=>!n.read_at).length;}
 get preview():{principal:number;interest:number}[] {try{return flatSchedule(Number(this.form.principal),Number(this.form.rate),Number(this.form.months),this.form.frequency);}catch{return [];}}
 get paymentLimit():number {
  const rows = this.queueSupported && !this.pendingPayment ? this.projected : this.data.installments;
  return this.payment.loan ? selectedBalance(rows, this.payment.loan, this.payment.installment) : 0;
 }
 allocationNumber(id:string):number|string {return this.data.installments.find(i=>i.id===id)?.number||'—';}
 get canPay():boolean {return !!this.payment.loan&&validMoney(Number(this.payment.amount))&&Number(this.payment.amount)<=this.paymentLimit&&!!this.payment.date&&this.payment.date<=this.today&&(this.payment.method!=='transfer'||!!this.payment.reference.trim());}
 openNewLoan(client=''):void {super.newLoan();this.form={...this.form,client,rate:this.preferences.rate,months:this.preferences.months,frequency:this.preferences.frequency};void this.go('loan-form');}
 review(r:LoanRequest):void {super.approve(r);void this.go('loan-form');}
 openCollection(i:Installment):void {void this.go('collection',{installment:i.id});}
 startPayment(i?:Installment,loan?:Loan):void {
  if(i)super.collect(i);else if(loan)this.payment={loan:loan.id,installment:'',amount:this.loanBalance(loan.id),method:'cash',reference:'',date:this.today};
  if (this.queueSupported) this.payment.amount = this.paymentLimit;
  void this.go('payment-form');
 }
 async confirmLoan():Promise<void> {
  const f=this.form;
  if(!f.client||!validMoney(Number(f.principal))||Number(f.principal)>100000000||!Number.isFinite(Number(f.rate))||Number(f.rate)<0||Number(f.rate)>1000||!Number.isInteger(Number(f.months))||Number(f.months)<1||Number(f.months)>120||!f.start){this.message='Revisa cliente, capital, tasa, plazo y fecha inicial.';return;}
  const alert=await this.dialogs.create({header:'Confirmar préstamo',message:`Capital ${this.money(Number(f.principal))}. Interés fijo ${f.rate} %. ${this.preview.length} cuotas. Total ${this.money(Math.round(Number(f.principal)*(1+Number(f.rate)/100)*100)/100)}.`,buttons:[{text:'Volver',role:'cancel'},{text:this.offline?'Guardar pendiente':'Otorgar',handler:()=>{void this.finishLoan();}}]});await alert.present();
 }
 private async finishLoan():Promise<void> {
  if (!this.queueSupported) {
   await super.grant();
   if (this.message === 'Préstamo otorgado y calendario confirmado.') await this.go('loans');
   return;
  }
  await this.queue('loan', { ...this.form }, () => void this.go('sync'));
 }
 async confirmPayment():Promise<void> {
  if(!this.canPay){this.message='Revisa el importe, el saldo disponible, la referencia y la fecha del pago.';return;}
  const alert=await this.dialogs.create({header:'Confirmar cobro recibido',message:`Registrar ${this.money(Number(this.payment.amount))} a ${this.name(this.loan(this.payment.loan)!.client_id)}. Confirma que recibiste este dinero.`,buttons:[{text:'Volver',role:'cancel'},{text:'Confirmar',handler:()=>{void this.finishPayment();}}]});await alert.present();
 }
 private async finishPayment():Promise<void> {
  if (!this.queueSupported || this.pendingPayment) {
   this.confirmedPaymentId='';
   await super.record();
   if (this.payment.amount === 0 && this.confirmedPaymentId) await this.go('receipt',{payment:this.confirmedPaymentId});
   return;
  }
  const p = this.payment;
  await this.queue('payment', {
   loan:p.loan, installment:p.installment || null, amount:Number(p.amount), method:p.method,
   reference:p.reference.trim(), paidAt:p.date === todayDO() ? new Date().toISOString() : p.date+'T12:00:00-04:00',
  }, () => { this.payment.amount = 0; void this.go('sync'); });
 }
 async decline(r:LoanRequest):Promise<void> {
  const alert=await this.dialogs.create({header:'Rechazar solicitud',inputs:[{name:'reason',type:'textarea',placeholder:'Motivo del rechazo'}],buttons:[{text:'Volver',role:'cancel'},{text:'Rechazar',handler:(values:{reason:string})=>{if(!values.reason?.trim())return false;this.rejectionNote=values.reason;void (this.queueSupported ? this.queue('reject',{request:r.id,note:values.reason.trim()}) : super.reject(r));return true;}}]});await alert.present();
 }
 async register():Promise<void> {
  if(!this.registration.name.trim()||!/^\S+@\S+\.\S+$/.test(this.registration.email)||this.registration.password.length<8){this.message='Completa nombre, correo válido y una contraseña de al menos 8 caracteres.';return;}
  await super.registerClient();
  if(this.message.startsWith('Cliente registrado')) {
   if (this.draftId) {
    try { await this.lenderService.rpc('complete_client_registration',{p_draft:this.draftId,p_client:this.linkId}); }
    catch { this.message = 'La cuenta está asociada. No se pudo actualizar el registro preparado.'; }
    this.draftId='';
   }
   this.registration={name:'',email:'',password:''};
   await this.load();
   await this.go('clients');
  }
 }
 async saveRegistration():Promise<void> {
  const name = this.registration.name.trim();
  const email = this.registration.email.trim().toLowerCase();
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) { this.message = 'Completa el nombre y un correo válido.'; return; }
  await this.queue('registration', {name,email}, () => {
   this.registration = {name:'',email:'',password:''};
   void this.go('sync');
  });
 }
 openRegistration(draft: RegistrationDraft):void {
  this.draftId = draft.id;
  this.registration = {name:draft.name,email:draft.email,password:''};
  void this.go('register', {draft:draft.id});
 }
 async linkRegistered():Promise<void> {
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(this.linkId.trim())){this.message='Introduce el identificador completo que aparece en el perfil del cliente.';return;}
  if (!this.queueSupported) return super.link();
  await this.queue('association',{client:this.linkId.trim(),active:true,identification:this.identification.trim()});
 }
 editClient(c:Profile):void {super.selectClient(c);this.contactOpen=true;}
 async clientActions(c: Profile): Promise<void> {
  const alert = await this.dialogs.create({
   header:c.full_name,
   buttons:[
    {text:'Cerrar',role:'cancel'},
    {text:'Ver cliente',handler:()=>{void this.go('client',{client:c.id});}},
    {text:'Ver pagos',handler:()=>{this.clientFilter=c.id;void this.go('history');}},
   ],
  });
  await alert.present();
 }
 override async saveContact():Promise<void> {
  if (!this.queueSupported) return super.saveContact();
  await this.queue('contact',{client:this.selectedClient,...this.contact},()=>{this.contactOpen=false;});
 }
 override async toggleClient(id:string):Promise<void> {
  if (!this.queueSupported) return super.toggleClient(id);
  const active = !this.relationshipActive(id);
  const alert = await this.dialogs.create({
   header: active ? 'Activar cliente' : 'Desactivar cliente',
   message: 'Confirma el cambio de acceso de este cliente a nuevos préstamos.',
   buttons:[{text:'Volver',role:'cancel'},{text:'Confirmar',handler:()=>{void this.queue('association',{client:id,active});}}],
  });
  await alert.present();
 }
 async savePersonal():Promise<void> {
  const {name,phone,address}=this.personal;
  if(!name.trim()){this.message='El nombre es obligatorio.';return;}
  if(this.queueSupported){await this.queue('profile',{name,phone,address});return;}
  await this.run(async()=>{await this.lenderService.rpc('update_profile',{p_name:name,p_phone:phone,p_address:address});await this.auth.refresh();},'Información personal guardada.');
 }
 async savePassword():Promise<void> {if(this.personal.password.length<8){this.message='Usa una contraseña de al menos 8 caracteres.';return;}await this.run(async()=>{await this.auth.password(this.personal.password);this.personal.password='';},'Contraseña actualizada.');}
 async saveSettings():Promise<void> {
  this.preferences.theme = this.theme?.preference$.value ?? this.preferences.theme;
  if(this.queueSupported){await this.queue('settings',{...this.preferences});return;}
  await this.run(async()=>{await this.lenderService.rpc('update_lender_settings',{p_rate:Number(this.preferences.rate),p_months:Number(this.preferences.months),p_frequency:this.preferences.frequency,p_theme:this.preferences.theme});},'Configuración guardada. Se aplicará a los préstamos nuevos.');
 }
 async markRead(n:Notice):Promise<void> {await this.run(async()=>{await this.lenderService.readNotice(n.id);n.read_at=new Date().toISOString();},'Aviso marcado como leído.');}
 metricTarget(label:string):void {
  if(label.includes('Clientes')){void this.go('clients');return;}
  if(label.includes('hoy')){void this.go('collections',{collection:'today'});return;}
  if(label.includes('7 días')){void this.go('collections',{collection:'7'});return;}
  if(label.includes('atrasadas')||label.includes('vencidos')){void this.go('collections',{collection:'overdue'});return;}
  if(['Préstamos otorgados','Activos','Solicitudes pendientes','Finalizados'].includes(label)){this.loanFilter=label==='Activos'?'active':label==='Finalizados'?'completed':'all';void this.go('loans');return;}
  void this.go('reports');
 }
 get chart():{label:string;value:number;width:number}[] {
  const rows=[{label:'Capital recuperado',value:this.data.installments.reduce((s,i)=>s+Number(i.paid_principal),0)},{label:'Intereses cobrados',value:this.data.installments.reduce((s,i)=>s+Number(i.paid_interest),0)},{label:'Saldo pendiente',value:this.outstanding}];
  const total=rows.reduce((s,r)=>s+r.value,0);return rows.map(r=>({...r,width:total?r.value/total*100:0}));
 }
 mapsUrl(id:string):string {return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(this.profile(id)?.address||'')}`;}
}
