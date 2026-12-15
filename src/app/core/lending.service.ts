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
 async notices():Promise<Notice[]> {await this.rpc('refresh_due_notifications');return this.rows<Notice>('notifications');}
 async readNotice(id:string):Promise<void> {const {error}=await this.backend.client.from('notifications').update({read_at:new Date().toISOString()}).eq('id',id);if(error) throw error;}
}
