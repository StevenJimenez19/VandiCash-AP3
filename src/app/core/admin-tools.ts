import { Installment, Loan, balance } from './models';

// getRandomValues funciona también en HTTP de la red local; no se usan IDs aleatorios débiles.
export function operationId():string {
 const bytes=crypto.getRandomValues(new Uint8Array(16));
 bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const h=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
 return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
}
export function validMoney(value:number):boolean {return Number.isFinite(value)&&value>0&&Math.abs(value*100-Math.round(value*100))<0.000001;}
export function loanState(loan:Loan,rows:Installment[],today:string):'completed'|'overdue'|'active' {
 if(loan.status==='completed')return 'completed';
 return rows.some(i=>i.loan_id===loan.id&&i.due_date<today&&balance(i)>0)?'overdue':'active';
}
export interface LenderSettings {lender_id:string;currency:string;timezone:string;default_rate:number;default_months:number;default_frequency:string;theme:'light'|'dark'|'system'}
