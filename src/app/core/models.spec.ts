import { balance, dayOffset, flatSchedule } from './models';
describe('Cálculo financiero',()=>{
 it('conserva exactamente el capital y el interés en todos los plazos',()=>{
  for(const months of [1,3,6,12,120])for(const frequency of ['Mensual','Quincenal'])for(const amount of [0.01,999.99,20000,50000.37]){
   const rows=flatSchedule(amount,10,months,frequency);
   expect(rows.reduce((s,r)=>s+Math.round(r.principal*100),0)).toBe(Math.round(amount*100));
   expect(rows.reduce((s,r)=>s+Math.round(r.interest*100),0)).toBe(Math.round(amount*10));
  }
 });
 it('calcula el saldo parcial sin residuos binarios',()=>{expect(balance({id:'i',loan_id:'l',number:2,due_date:'2026-01-01',principal:100,interest:10,paid_principal:0.1,paid_interest:10})).toBe(99.9);});
 it('calcula filtros entre meses y años',()=>{expect(dayOffset('2026-12-31',1)).toBe('2027-01-01');});
});
