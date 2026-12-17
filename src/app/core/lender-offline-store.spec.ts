import { LenderCache, LenderOperation, projectedInstallments, selectedBalance } from './lender-offline-store';

const lender = {id:'lender',role:'lender' as const,active:true,full_name:'Prestamista',phone:'',address:'',identification:''};
function queuedPayment(id: string, installment: string | null, amount: number, expected: number): LenderOperation {
  return {
    id, actor:lender.id, kind:'payment', createdAt:'2026-12-01', status:'pending', attempts:0,
    payload:{loan:'loan', installment, amount, method:'cash',reference:'',paidAt:'2026-12-01'},
    expected:{balance:expected},
  };
}

function cache(): LenderCache {
  return {
    snapshot:{
      profile:lender, downloadedAt:1, email:'', queueSupported:true, registrations:[], notices:[],
      data:{
        profiles:[lender], relationships:[], loans:[], requests:[], payments:[], allocations:[],
        installments:[1,2].map(number=>({
          loan_id:'loan', id:`quota-${number}`, number, due_date:'2026-12-01',
          principal:50, interest:10, paid_principal:0, paid_interest:0,
        })),
      },
    },
    operations:[],
  };
}

describe('Saldos provisionales del prestamista', () => {
  it('respeta cuotas diferentes, orden e intereses sin alterar los importes confirmados', () => {
    const state = cache();
    state.operations.push(queuedPayment('tx-1','quota-2',20,60),queuedPayment('tx-2',null,30,100));
    const rows = projectedInstallments(state);
    expect(rows.map(row=>[row.paid_interest,row.paid_principal])).toEqual([[10,20],[10,10]]);
    expect(selectedBalance(rows,'loan','quota-2')).toBe(40);
    expect(selectedBalance(state.snapshot!.data.installments,'loan')).toBe(120);
  });

  it('evita aplicar dos veces un pago que ya aparece en Supabase tras perder la respuesta', () => {
    const state = cache();
    state.operations.push(queuedPayment('tx-1','quota-2',20,60));
    state.snapshot!.data.installments[1].paid_interest=10;
    state.snapshot!.data.installments[1].paid_principal=10;
    state.snapshot!.data.payments.push({
      id:'confirmed', idempotency_key:'tx-1', loan_id:'loan', amount:20, method:'cash',
      reference:'',paid_at:'2026-12-01',recorded_by:lender.id,
    });
    expect(selectedBalance(projectedInstallments(state),'loan','quota-2')).toBe(40);
  });

  it('excluye conflictos y abonos cuyo supuesto de saldo dejó de ser válido', () => {
    const state = cache();
    state.operations.push({...queuedPayment('tx-1','quota-1',20,60),status:'conflict'},queuedPayment('tx-2',null,30,100));
    expect(selectedBalance(projectedInstallments(state),'loan')).toBe(120);
  });
});
