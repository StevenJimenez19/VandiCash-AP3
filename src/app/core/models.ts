export interface Profile { id: string; role: 'client' | 'lender'; active: boolean; full_name: string; phone: string; identification: string; address: string }
export interface Relationship { id: string; lender_id: string; client_id: string; active: boolean }
export interface LoanRequest { id: string; lender_id: string; client_id: string; principal: number; months: number; frequency: string; status: string; decision_note: string; created_at: string }
export interface Loan { id: string; client_id: string; lender_id: string; principal: number; rate: number; months: number; frequency: string; start_date: string; total: number; status: string; created_at: string }
export interface Installment { id: string; loan_id: string; number: number; due_date: string; principal: number; interest: number; paid_principal: number; paid_interest: number }
export interface Payment { id: string; loan_id: string; amount: number; method: string; reference: string; paid_at: string; recorded_by: string; idempotency_key?: string }
export interface Allocation { payment_id: string; installment_id: string; principal: number; interest: number }
export interface Notice { id: string; title: string; body: string; created_at: string; read_at: string | null; event_key?: string; deleted_at?: string | null }
export function balance(i: Installment): number { return Math.round((Number(i.principal)+Number(i.interest)-Number(i.paid_principal)-Number(i.paid_interest))*100)/100; }
export function todayDO(): string { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santo_Domingo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
export function dayOffset(date: string, days: number): string { const d=new Date(date+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+days); return d.toISOString().slice(0,10); }
export function flatSchedule(principal: number, rate: number, months: number, frequency: string): {principal: number; interest: number}[] {
 const n=months*(frequency==='Quincenal'?2:1), p=Math.round(principal*100), interest=Math.round(p*rate/100);
 if (!Number.isFinite(p)||p<=0||!Number.isFinite(rate)||rate<0||!Number.isInteger(n)||n<1||n>240) throw new Error('Condiciones inválidas');
 return Array.from({length:n},(_,k)=>({principal:(k===n-1?p-Math.floor(p/n)*(n-1):Math.floor(p/n))/100,interest:(k===n-1?interest-Math.floor(interest/n)*(n-1):Math.floor(interest/n))/100}));
}
