import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { supabaseConfig } from '../src/environments/supabase.config.ts';

const { supabaseUrl, supabaseAnonKey } = supabaseConfig;
const {
  VANDICASH_QA_CLIENT_EMAIL: clientEmail,
  VANDICASH_QA_CLIENT_PASSWORD: clientPassword,
  VANDICASH_QA_LENDER_EMAIL: lenderEmail,
  VANDICASH_QA_LENDER_PASSWORD: lenderPassword,
} = process.env;

assert.ok(supabaseUrl && supabaseAnonKey, 'Configura Supabase antes de ejecutar las pruebas.');
assert.ok(clientEmail && clientPassword && lenderEmail && lenderPassword, 'Configura las cuatro variables VANDICASH_QA_* para esta ejecución.');

const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
const client = createClient(supabaseUrl, supabaseAnonKey, { auth });
const lender = createClient(supabaseUrl, supabaseAnonKey, { auth });
const completed = [];

async function checked(label, query) {
  const { data, error } = await query;
  if (error) throw new Error(`${label}: ${error.code || error.status || 'error'} — ${error.message}`);
  return data;
}

function pass(label) {
  completed.push(label);
  console.log(`OK ${label}`);
}

function day(date, offset = 0) {
  const current = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santo_Domingo' }).format(date);
  const shifted = new Date(`${current}T12:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + offset);
  return shifted.toISOString().slice(0, 10);
}

async function run() {
  const { user: customer } = await checked('Inicio de sesión del cliente', client.auth.signInWithPassword({ email: clientEmail, password: clientPassword }));
  const { user: collector } = await checked('Inicio de sesión del prestamista', lender.auth.signInWithPassword({ email: lenderEmail, password: lenderPassword }));
  assert.notEqual(customer.id, collector.id);
  const customerProfile = await checked('Perfil cliente', client.from('profiles').select('role,active,full_name').eq('id', customer.id).single());
  const collectorProfile = await checked('Perfil prestamista', lender.from('profiles').select('role,active').eq('id', collector.id).single());
  assert.equal(customerProfile.role, 'client');
  assert.equal(customerProfile.active, true);
  assert.deepEqual(collectorProfile, { role: 'lender', active: true });
  pass('Autenticación de ambos roles en Supabase');

  const relationship = await checked('Asociación en la cartera', client.from('lender_clients').select('active').eq('client_id', customer.id).eq('lender_id', collector.id).single());
  const settings = await checked('Aislamiento de preferencias', client.from('settings').select('lender_id').eq('lender_id', collector.id));
  const denied = await client.rpc('manage_client', { p_client: customer.id, p_active: true });
  assert.equal(relationship.active, true);
  assert.deepEqual(settings, []);
  assert.equal(denied.error?.message, 'No autorizado');
  pass('Cliente asociado y permisos administrativos restringidos');

  if (!process.argv.includes('--run-fixtures')) return;

  assert.equal(customerProfile.full_name, 'Cliente de prueba', 'Usa una cuenta identificada como Cliente de prueba.');
  const prior = await checked('Historial previo del cliente de prueba', lender.from('loan_requests').select('id').eq('client_id', customer.id).limit(1));
  assert.deepEqual(prior, [], 'Este cliente ya tiene solicitudes. Revisa la ejecución anterior antes de crear otra prueba.');
  const existingLoans = await checked('Cartera antes de la prueba', lender.from('loans').select('id').limit(1));
  assert.deepEqual(existingLoans, [], 'Ejecuta la prueba de escritura en una cartera sin préstamos previos.');

  const date = new Date();
  const tag = `QA-${randomUUID().slice(0, 8).toUpperCase()}`;
  const newRequest = { client_id: customer.id, lender_id: collector.id, months: 2, frequency: 'Quincenal' };
  await checked('Enviar solicitudes de prueba', client.from('loan_requests').insert([
    { ...newRequest, principal: 100 }, { ...newRequest, principal: 50 },
  ]));
  const requests = await checked('Consultar solicitudes como prestamista', lender.from('loan_requests').select('id,principal,status').eq('client_id', customer.id));
  const approve = requests.find(row => Number(row.principal) === 100);
  const reject = requests.find(row => Number(row.principal) === 50);
  assert.equal(approve?.status, 'pending');
  assert.equal(reject?.status, 'pending');
  const lenderNotice = await checked('Aviso al prestamista', lender.from('notifications').select('id').eq('event_key', `request:${approve.id}`).single());
  assert.ok(lenderNotice.id);
  pass('El cliente envía solicitudes y el prestamista las recibe con aviso');

  await checked('Rechazar solicitud de prueba', lender.rpc('reject_request', { p_request: reject.id, p_note: `${tag} · Solicitud ficticia de prueba` }));
  const loanId = await checked('Aprobar préstamo de prueba', lender.rpc('grant_loan', {
    p_client: customer.id, p_request: approve.id, p_principal: 100, p_rate: 10,
    p_months: 2, p_frequency: 'Quincenal', p_start: day(date, -16),
  }));
  const customerRequests = await checked('Consultar decisiones como cliente', client.from('loan_requests').select('id,status').eq('client_id', customer.id));
  assert.equal(customerRequests.find(row => row.id === approve.id)?.status, 'approved');
  assert.equal(customerRequests.find(row => row.id === reject.id)?.status, 'rejected');
  const rejectedLoans = await checked('La solicitud rechazada no genera préstamo', lender.from('loans').select('id').eq('request_id', reject.id));
  assert.deepEqual(rejectedLoans, []);
  const installments = await checked('Consultar cuotas como cliente', client.from('installments').select('*').eq('loan_id', loanId).order('number'));
  assert.deepEqual(installments.map(row => row.number), [1, 2, 3, 4]);
  assert.equal(installments.reduce((sum, row) => sum + Number(row.principal) + Number(row.interest), 0), 110);
  assert.deepEqual(installments.map(row => row.due_date), [-1, 14, 29, 44].map(offset => day(date, offset)));
  pass('Aprobación y rechazo visibles para el cliente, cuatro cuotas y vencimientos correctos');

  await checked('Actualizar avisos de vencimiento', lender.rpc('refresh_due_notifications'));
  const collectionNotice = await checked('Consultar aviso de atraso', lender.from('notifications').select('id').eq('event_key', `due-v2:${installments[0].id}:overdue:${collector.id}`).single());
  assert.ok(collectionNotice.id);
  pass('Cuota vencida detectada y notificada al prestamista');

  const payment = {
    p_loan: loanId, p_amount: 10, p_method: 'other', p_reference: `${tag} · ABONO FICTICIO`,
    p_paid_at: date.toISOString(), p_key: randomUUID(), p_installment: installments[1].id,
  };
  assert.equal((await client.rpc('record_payment', payment)).error?.message, 'No autorizado');
  const partialId = await checked('Registrar abono en la segunda cuota', lender.rpc('record_payment', payment));
  assert.equal(await checked('Reintentar el mismo abono', lender.rpc('record_payment', payment)), partialId);
  const receipt = await checked('Consultar el comprobante como cliente', client.from('payment_allocations').select('installment_id,principal,interest').eq('payment_id', partialId).single());
  assert.equal(receipt.installment_id, installments[1].id);
  assert.equal(Number(receipt.principal) + Number(receipt.interest), 10);
  const overpayment = await lender.rpc('record_payment', { ...payment, p_amount: 101, p_installment: null, p_key: randomUUID() });
  assert.equal(overpayment.error?.message, 'El pago supera el saldo seleccionado');
  pass('Abono en cuota 2, comprobante visible, reintento sin duplicado y sobrepago bloqueado');

  await checked('Saldar el préstamo ficticio', lender.rpc('record_payment', {
    ...payment, p_amount: 100, p_reference: `${tag} · CIERRE FICTICIO`, p_key: randomUUID(), p_installment: null,
  }));
  const finalLoan = await checked('Ver el cierre como cliente', client.from('loans').select('status,total').eq('id', loanId).single());
  const finalInstallments = await checked('Consultar cuotas pagadas', client.from('installments').select('*').eq('loan_id', loanId));
  const payments = await checked('Consultar historial de pagos', client.from('payments').select('amount,reference').eq('loan_id', loanId));
  const notices = await checked('Consultar los avisos como cliente', client.from('notifications').select('event_key').in('event_key', [`loan:${loanId}`, `rejected:${reject.id}`, `payment:${partialId}`, `completed:${loanId}`]));
  assert.equal(finalLoan.status, 'completed');
  assert.equal(finalInstallments.length, 4);
  for (const row of finalInstallments) {
    assert.equal(Number(row.paid_principal), Number(row.principal));
    assert.equal(Number(row.paid_interest), Number(row.interest));
  }
  assert.equal(payments.length, 2);
  assert.equal(payments.reduce((total, row) => total + Number(row.amount), 0), Number(finalLoan.total));
  assert.equal(notices.length, 4);
  pass('Cuatro cuotas pagadas, saldo cero, historial y avisos disponibles al cliente');
  console.log(`Registros ficticios identificados como ${tag}. Préstamo de prueba ${loanId}.`);
}

try {
  await run();
  console.log(`PASS: ${completed.length} etapas verificadas en Supabase remoto.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  for (const session of [client, lender]) {
    const { data } = await session.auth.getSession();
    if (data.session) await session.auth.signOut({ scope: 'local' });
  }
}
