import { Injectable } from '@angular/core';
import { Subscription, filter, fromEvent, interval, merge, skip } from 'rxjs';
import { SupabaseService } from './supabase.service';
import { NetworkService } from '../network.service';
import { Allocation, Installment, Loan, LoanRequest, Notice, Payment, Profile, Relationship } from './models';

@Injectable({providedIn:'root'})
export class LendingService {
 constructor(private backend:SupabaseService, private network:NetworkService) {}
 refreshWhileVisible(refresh: () => void): Subscription {
  void this.network.start().catch(() => undefined);
  return merge(
   this.network.connected$.pipe(skip(1), filter(Boolean)),
   fromEvent(document, 'visibilitychange'),
   interval(30_000),
  ).pipe(filter(() => document.visibilityState === 'visible' && this.network.connected$.value !== false))
   .subscribe(refresh);
 }
 async rows<T>(table:string):Promise<T[]> {
  // Paginación para no truncar silenciosamente carteras de más de 1000 filas.
  const rows:T[]=[];
  for(let offset=0;;offset+=500) {
   const sort=table==='payment_allocations'?'payment_id':table==='settings'?'lender_id':'id';
   let query=this.backend.client.from(table).select('*').order(sort);
   if(table==='payment_allocations')query=query.order('installment_id');
   const {data,error,status}=await query.range(offset,offset+499);
   if(error) throw {...error,status}; rows.push(...data as T[]); if(data.length<500) return rows;
  }
 }
 async snapshot() {
  const [profiles,relationships,requests,loans,installments,payments,allocations]=await Promise.all([
   this.rows<Profile>('profiles'),this.rows<Relationship>('lender_clients'),this.rows<LoanRequest>('loan_requests'),
   this.rows<Loan>('loans'),this.rows<Installment>('installments'),this.rows<Payment>('payments'),this.rows<Allocation>('payment_allocations')]);
  return {profiles,relationships,requests,loans,installments,payments,allocations};
 }
 async rpc<T=unknown>(name:string,args:Record<string,unknown>={}):Promise<T> {const {data,error,status}=await this.backend.client.rpc(name,args);if(error) throw {...error,status};return data as T;}
 async notices():Promise<Notice[]> {await this.rpc('refresh_due_notifications');return (await this.rows<Notice>('notifications')).filter(row=>!row.deleted_at);}
 async archiveNotice(id:string):Promise<void> {
  const {data,error}=await this.backend.client.from('notifications').update({deleted_at:new Date().toISOString()}).eq('id',id).select('id');
  if(error)throw error;
  if(!data?.length)throw new Error('No se pudo confirmar la eliminación.');
 }
 async noticeOperation(notice:Notice):Promise<Record<string,string>|undefined> {
  const [kind,id]=notice.event_key?.split(':') ?? [];
  if(!id || !/^[0-9a-f-]{36}$/i.test(id))return undefined;
  if(kind==='loan'||kind==='completed')return {view:'loan',loan:id};
  const table=kind==='payment'?'payments':kind?.startsWith('due')?'installments':undefined;
  if(table){
   const {data,error}=await this.backend.client.from(table).select('loan_id').eq('id',id).maybeSingle();
   if(error)throw error;
   if(data)return {view:kind==='payment'?'receipt':'collection',loan:data.loan_id,...(kind==='payment'?{payment:id}:{installment:id})};
  }
  if(kind==='request'||kind==='rejected')return {view:'loans',request:id};
  return undefined;
 }
 async readNotice(id: string): Promise<string> {
  const notices = this.backend.client.from('notifications');
  const update = await notices.update({read_at: new Date().toISOString()})
   .eq('id', id).is('read_at', null).select('read_at');
  if (update.error) throw update.error;
  const confirmed = update.data[0]?.read_at;
  if (confirmed) return confirmed;

  // Otro dispositivo puede haber marcado el aviso antes de este intento.
  const existing = await notices.select('read_at').eq('id', id).maybeSingle();
  if (existing.error) throw existing.error;
  if (!existing.data?.read_at) throw new Error('No se pudo confirmar la lectura del aviso.');
  return existing.data.read_at;
 }
}
