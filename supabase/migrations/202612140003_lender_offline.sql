-- Server confirmation and the financial mutation commit in the same transaction.
create table public.lender_operation_receipts (
 lender_id uuid not null references public.profiles(id) on delete cascade,
 operation_id uuid not null,
 fingerprint bytea not null,
 result jsonb not null,
 confirmed_at timestamptz not null default now(),
 primary key (lender_id, operation_id)
);
alter table public.lender_operation_receipts enable row level security;
revoke all on public.lender_operation_receipts from anon, authenticated;

create table public.client_registration_drafts (
 id uuid primary key default gen_random_uuid(),
 lender_id uuid not null references public.profiles(id) on delete cascade,
 name text not null,
 email text not null,
 created_at timestamptz not null default now(),
 unique (lender_id, email)
);
alter table public.client_registration_drafts enable row level security;
revoke all on public.client_registration_drafts from anon, authenticated;
grant select on public.client_registration_drafts to authenticated;
create policy own_registration_drafts on public.client_registration_drafts for select to authenticated
 using (lender_id = auth.uid() and public.is_lender());

create function public.sync_lender_operation(p_actor uuid, p_id uuid, p_kind text, p_payload jsonb, p_expected jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
 actor uuid := auth.uid();
 signature bytea := sha256(convert_to(jsonb_build_array(p_kind, p_payload, p_expected)::text, 'UTF8'));
 existing lender_operation_receipts;
 contact profiles;
 relation lender_clients;
 preferences settings;
 target uuid;
 installment uuid;
 result_id uuid;
 current_balance numeric;
 current_count integer;
 registration_email text;
 registration_name text;
 reply jsonb;
begin
 if actor is distinct from p_actor or not is_lender() then raise exception 'No autorizado' using errcode = '42501'; end if;
 if p_id is null or p_payload is null or p_kind is null then raise exception 'Operación incompleta'; end if;
 -- Serialize queues for this lender, including retries from other devices.
 perform pg_advisory_xact_lock(hashtextextended(actor::text, 0));
 select * into existing from lender_operation_receipts where lender_id = actor and operation_id = p_id;
 if found then
  if existing.fingerprint <> signature then raise exception 'El identificador ya se usó con otros datos' using errcode = 'PT409'; end if;
  return existing.result;
 end if;

 case p_kind
 when 'payment' then
  target := (p_payload->>'loan')::uuid;
  installment := (p_payload->>'installment')::uuid;
  perform 1 from loans where id = target and lender_id = actor for update;
  if not found then raise exception 'Préstamo no autorizado' using errcode = 'PT409'; end if;
  select coalesce(sum(principal + interest - paid_principal - paid_interest), 0) into current_balance
   from installments where loan_id = target and (installment is null or id = installment);
  if current_balance is distinct from (p_expected->>'balance')::numeric then
   raise exception 'El saldo cambió en Supabase. Revisa el préstamo y el historial de pagos.' using errcode = 'PT409';
  end if;
  result_id := record_payment(target, (p_payload->>'amount')::numeric, p_payload->>'method',
   p_payload->>'reference', (p_payload->>'paidAt')::timestamptz, p_id, installment);
 when 'loan' then
  target := (p_payload->>'client')::uuid;
  select count(*) into current_count from loans where client_id = target and lender_id = actor;
  if current_count is distinct from (p_expected->>'loanCount')::integer then
   raise exception 'La cartera de este cliente cambió. Revisa sus préstamos antes de otorgar otro.' using errcode = 'PT409';
  end if;
  result_id := grant_loan(target, (p_payload->>'principal')::numeric, (p_payload->>'rate')::numeric,
   (p_payload->>'months')::integer, p_payload->>'frequency', (p_payload->>'start')::date, (p_payload->>'request')::uuid);
 when 'reject' then
  target := (p_payload->>'request')::uuid;
  if nullif(trim(p_payload->>'note'), '') is null then raise exception 'Indica el motivo de rechazo'; end if;
  perform reject_request(target, p_payload->>'note');
  result_id := target;
 when 'contact', 'association' then
  target := (p_payload->>'client')::uuid;
  select * into contact from profiles where id = target for update;
  if not found then raise exception 'Cliente no disponible' using errcode = 'PT409'; end if;
  select * into relation from lender_clients where client_id = target and lender_id = actor for update;
  if p_kind = 'contact' then
   if relation.active is distinct from true then raise exception 'Relación inactiva' using errcode = 'PT409'; end if;
   if jsonb_build_object('name', contact.full_name, 'phone', contact.phone, 'address', contact.address)
      is distinct from p_expected then
    raise exception 'Los datos de contacto cambiaron. Revisa la ficha del cliente.' using errcode = 'PT409';
   end if;
   perform update_client_contact(target, p_payload->>'name', p_payload->>'phone', p_payload->>'address');
  else
   if relation.active is distinct from (p_expected->>'active')::boolean
      or (nullif(trim(p_payload->>'identification'), '') is not null and relation.id is not null
          and contact.identification is distinct from p_expected->>'identification') then
    raise exception 'La asociación cambió. Revisa la cartera.' using errcode = 'PT409';
   end if;
   perform manage_client(target, (p_payload->>'active')::boolean, p_payload->>'identification');
  end if;
  result_id := target;
 when 'registration' then
  registration_email := lower(trim(p_payload->>'email'));
  registration_name := trim(p_payload->>'name');
  if registration_email is null or length(registration_email) > 254 or
     registration_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
     or registration_name is null or length(registration_name) not between 1 and 200 then
   raise exception 'Nombre o correo inválido';
  end if;
  insert into client_registration_drafts(lender_id, name, email) values(actor, registration_name, registration_email)
   on conflict (lender_id, email) do nothing returning id into result_id;
  if result_id is null then
   select id into result_id from client_registration_drafts
    where lender_id = actor and email = registration_email and name = registration_name;
   if not found then raise exception 'El correo ya tiene un registro preparado con otro nombre.' using errcode = 'PT409'; end if;
  end if;
 when 'profile' then
  select * into contact from profiles where id = actor for update;
  if jsonb_build_object('name', contact.full_name, 'phone', contact.phone, 'address', contact.address)
     is distinct from p_expected then
   raise exception 'La información personal cambió. Revisa tu perfil.' using errcode = 'PT409';
  end if;
  perform update_profile(p_payload->>'name', p_payload->>'phone', p_payload->>'address');
  result_id := actor;
 when 'settings' then
  select * into preferences from settings where lender_id = actor for update;
  if jsonb_build_object('rate', preferences.default_rate, 'months', preferences.default_months,
     'frequency', preferences.default_frequency, 'theme', preferences.theme) is distinct from p_expected then
   raise exception 'La configuración cambió. Revisa las preferencias.' using errcode = 'PT409';
  end if;
  perform update_lender_settings((p_payload->>'rate')::numeric, (p_payload->>'months')::integer,
    p_payload->>'frequency', p_payload->>'theme');
  result_id := actor;
 else
  raise exception 'Tipo de operación desconocido';
 end case;

 reply := jsonb_build_object('operation', p_id, 'entity', result_id);
 insert into lender_operation_receipts(lender_id, operation_id, fingerprint, result) values(actor, p_id, signature, reply);
 return reply;
end $$;
revoke all on function public.sync_lender_operation(uuid,uuid,text,jsonb,jsonb) from public, anon;
grant execute on function public.sync_lender_operation(uuid,uuid,text,jsonb,jsonb) to authenticated;

create function public.complete_client_registration(p_draft uuid, p_client uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
 if not is_lender() then raise exception 'No autorizado' using errcode = '42501'; end if;
 delete from client_registration_drafts d where d.id = p_draft and d.lender_id = auth.uid()
  and exists(select 1 from lender_clients lc join auth.users u on u.id = lc.client_id
    where lc.lender_id = auth.uid() and lc.client_id = p_client and lc.active and lower(u.email) = d.email);
end $$;
revoke all on function public.complete_client_registration(uuid,uuid) from public, anon;
grant execute on function public.complete_client_registration(uuid,uuid) to authenticated;

-- One MVCC snapshot covers the balances, payments and their allocations.
create function public.lender_portfolio_snapshot() returns jsonb
language sql stable security invoker set search_path = public as $$
 select jsonb_build_object(
  'profiles', coalesce((select jsonb_agg(p order by p.id) from profiles p), '[]'::jsonb),
  'relationships', coalesce((select jsonb_agg(r order by r.id) from lender_clients r), '[]'::jsonb),
  'requests', coalesce((select jsonb_agg(r order by r.id) from loan_requests r), '[]'::jsonb),
  'loans', coalesce((select jsonb_agg(l order by l.id) from loans l), '[]'::jsonb),
  'installments', coalesce((select jsonb_agg(i order by i.loan_id, i.number) from installments i), '[]'::jsonb),
  'payments', coalesce((select jsonb_agg(p order by p.id) from payments p), '[]'::jsonb),
  'allocations', coalesce((select jsonb_agg(a order by a.payment_id, a.installment_id) from payment_allocations a), '[]'::jsonb)
 ) where is_lender()
$$;
revoke all on function public.lender_portfolio_snapshot() from public, anon;
grant execute on function public.lender_portfolio_snapshot() to authenticated;
