import { convertToParamMap, ActivatedRoute, Router } from '@angular/router';
import { AlertController } from '@ionic/angular/lazy';
import { BehaviorSubject } from 'rxjs';
import { AdminPage } from './admin.page';
import { AuthService } from '../core/auth.service';
import { LendingService } from '../core/lending.service';
import { NetworkService } from '../network.service';
import { Loan, Profile } from '../core/models';
import { operationId } from '../core/admin-tools';

const profile=(id:string,name:string):Profile=>({id,full_name:name,role:'client',active:true,phone:'8091234567',identification:id,address:''});
const loan=(id:string,client:string):Loan=>({id,client_id:client,lender_id:'lender',principal:100,rate:10,months:1,frequency:'Mensual',start_date:'2026-01-01',total:110,status:'active',created_at:'2026-01-01T00:00:00Z'});
describe('Administración con datos de la cartera',()=>{
 let page:AdminPage;let navigate:ReturnType<typeof vi.fn>;let params:BehaviorSubject<ReturnType<typeof convertToParamMap>>;let rpc:ReturnType<typeof vi.fn>;
 beforeEach(()=>{
  localStorage.clear();navigate=vi.fn().mockResolvedValue(true);rpc=vi.fn().mockResolvedValue('payment-id');
  params=new BehaviorSubject(convertToParamMap({view:'home'}));
  const auth={profile$:new BehaviorSubject({...profile('lender','Prueba'),role:'lender'})};
  const service={rpc,rows:vi.fn().mockRejectedValue(new Error('Sin conexión')),snapshot:vi.fn()};
  page=new AdminPage(auth as unknown as AuthService,service as unknown as LendingService,{} as AlertController,{navigate} as unknown as Router,{queryParamMap:params} as unknown as ActivatedRoute,{connected$:new BehaviorSubject(true)} as NetworkService);
  page.today='2026-12-14';page.loaded=true;
  page.data={profiles:[profile('a','Ana'),profile('b','Beatriz')],relationships:[{id:'r1',lender_id:'lender',client_id:'a',active:true},{id:'r2',lender_id:'lender',client_id:'b',active:false}],requests:[],loans:[loan('loan-a','a'),loan('loan-b','b')],installments:[{id:'i-a',loan_id:'loan-a',number:2,due_date:'2026-12-13',principal:100,interest:10,paid_principal:0,paid_interest:0},{id:'i-b',loan_id:'loan-b',number:1,due_date:'2026-12-15',principal:100,interest:10,paid_principal:100,paid_interest:10}],payments:[],allocations:[]};
 });
 afterEach(()=>page.ngOnDestroy());
 it('filtra atrasados, inactivos y búsqueda sin perder el historial',()=>{
  page.clientState='overdue';expect(page.visibleClients.map(c=>c.id)).toEqual(['a']);
  page.clientState='inactive';expect(page.visibleClients.map(c=>c.id)).toEqual(['b']);
  page.clientState='all';page.search='beatr';expect(page.visibleClients.map(c=>c.id)).toEqual(['b']);
  expect(page.clientDebt('a')).toBe(110);expect(page.clientDebt('b')).toBe(0);
 });
 it('abre el cobro de la cuota elegida, incluida una cuota posterior a la primera',()=>{
  page.startPayment(page.data.installments[0]);expect(page.payment.installment).toBe('i-a');expect(page.payment.amount).toBe(110);
  expect(navigate).toHaveBeenCalledWith([],{relativeTo:expect.anything(),queryParams:{view:'payment-form'}});
 });
 it('rechaza sobrepagos y transferencias sin referencia antes de confirmar',()=>{
  page.startPayment(page.data.installments[0]);page.payment.amount=111;expect(page.canPay).toBe(false);
  page.payment.amount=10;page.payment.method='transfer';expect(page.canPay).toBe(false);
  page.payment.reference='BANCO-1';expect(page.canPay).toBe(true);
 });
 it('mantiene el pago confirmado cuando falla la consulta secundaria del recibo',async()=>{
  page.startPayment(page.data.installments[0]);await page.record();
  expect(page.confirmedPaymentId).toBe('payment-id');expect(page.payment.amount).toBe(0);expect(page.canPay).toBe(false);
  expect(page.message).toContain('Pago confirmado');expect(rpc).toHaveBeenCalledTimes(1);
 });
 it('interpreta la navegación y limita los saldos a las cuotas existentes',()=>{
  params.next(convertToParamMap({view:'collection',installment:'i-a'}));expect(page.currentInstallment?.number).toBe(2);
  params.next(convertToParamMap({view:'not-a-view'}));expect(page.view).toBe('home');
  page.payment.installment='foreign-installment';expect(page.paymentLimit).toBe(0);
 });
 it('genera IDs v4 también en la red local sin depender de randomUUID',()=>{
  expect(operationId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
 });
 it('muestra la cuota real correspondiente a cada asignación del comprobante',()=>{expect(page.allocationNumber('i-a')).toBe(2);expect(page.allocationNumber('i-b')).toBe(1);});
});
