-- Importes en RD$, interés fijo sobre el capital para todo el plazo.
create table public.profiles (
 id uuid primary key references auth.users on delete restrict,
 role text not null default 'client' check (role in ('client','lender')),
 active boolean not null default true, full_name text not null default '',
 phone text not null default '', identification text not null default '', address text not null default '',
 created_at timestamptz not null default now()
);
create table public.lender_clients (
 id uuid primary key default gen_random_uuid(), lender_id uuid not null references profiles,
 client_id uuid not null references profiles, active boolean not null default true,
 created_at timestamptz not null default now(), unique(lender_id,client_id), check(lender_id<>client_id)
);
create table public.loan_requests (
 id uuid primary key default gen_random_uuid(), lender_id uuid not null references profiles,
 client_id uuid not null references profiles, principal numeric(14,2) not null check(principal>0),
 months integer not null check(months between 1 and 120), frequency text not null check(frequency in ('Mensual','Quincenal')),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 decision_note text not null default '', created_at timestamptz not null default now(),
 foreign key(lender_id,client_id) references lender_clients(lender_id,client_id)
);
create table public.loans (
 id uuid primary key default gen_random_uuid(), request_id uuid unique references loan_requests,
 lender_id uuid not null references profiles, client_id uuid not null references profiles,
 principal numeric(14,2) not null check(principal>0), rate numeric(7,4) not null check(rate between 0 and 1000),
 months integer not null check(months between 1 and 120), frequency text not null check(frequency in ('Mensual','Quincenal')),
 start_date date not null, total numeric(14,2) not null check(total>=principal),
 status text not null default 'active' check(status in ('active','completed')),
 created_at timestamptz not null default now(), foreign key(lender_id,client_id) references lender_clients(lender_id,client_id)
);
create table public.installments (
 id uuid primary key default gen_random_uuid(), loan_id uuid not null references loans,
 number integer not null check(number>0), due_date date not null,
 principal numeric(14,2) not null check(principal>=0), interest numeric(14,2) not null check(interest>=0),
 paid_principal numeric(14,2) not null default 0 check(paid_principal between 0 and principal),
 paid_interest numeric(14,2) not null default 0 check(paid_interest between 0 and interest),
 unique(loan_id,number)
);
create table public.payments (
 id uuid primary key default gen_random_uuid(), loan_id uuid not null references loans,
 recorded_by uuid not null references profiles, amount numeric(14,2) not null check(amount>0),
 method text not null check(method in ('cash','transfer','other')), reference text not null default '',
 paid_at timestamptz not null, created_at timestamptz not null default now(),
 idempotency_key uuid not null unique
);
create unique index payment_reference_unique on payments(recorded_by,reference) where reference<>'';
create table public.payment_allocations (
 payment_id uuid not null references payments, installment_id uuid not null references installments,
 principal numeric(14,2) not null check(principal>=0), interest numeric(14,2) not null check(interest>=0),
 primary key(payment_id,installment_id), check(principal+interest>0)
);
create table public.notifications (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles,
 title text not null, body text not null, event_key text not null unique,
 read_at timestamptz, created_at timestamptz not null default now()
);
create table public.audit_logs (
 id bigint generated always as identity primary key, actor_id uuid references profiles,
 action text not null, entity_id uuid not null, details jsonb not null default '{}', created_at timestamptz not null default now()
);
create table public.settings (
 lender_id uuid primary key references profiles, currency text not null default 'DOP' check(currency='DOP'),
 timezone text not null default 'America/Santo_Domingo' check(timezone='America/Santo_Domingo')
);
create index lender_clients_client on lender_clients(client_id);
create index requests_owner on loan_requests(lender_id,status);
create index loans_owner on loans(lender_id,client_id);
create index loans_client on loans(client_id);
create index installments_due on installments(due_date,loan_id);
create index payments_loan on payments(loan_id,paid_at);
create index notifications_user on notifications(user_id,created_at);

create function public.new_profile() returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into profiles(id,full_name) values(new.id,left(coalesce(new.raw_user_meta_data->>'full_name',''),200));
 return new;
end $$;
create trigger auth_profile after insert on auth.users for each row execute function public.new_profile();
-- Backfill cuentas existentes sin confiar en roles de user_metadata.
insert into profiles(id,full_name) select id,left(coalesce(raw_user_meta_data->>'full_name',''),200) from auth.users on conflict do nothing;

create function public.is_active() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from profiles where id=auth.uid() and active)
$$;
create function public.is_lender() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from profiles where id=auth.uid() and active and role='lender')
$$;
create function public.can_read_loan(p_id uuid) returns boolean language sql stable security definer set search_path=public as $$
 select is_active() and exists(select 1 from loans where id=p_id and (client_id=auth.uid() or (lender_id=auth.uid() and is_lender())))
$$;

alter table profiles enable row level security;
alter table lender_clients enable row level security;
alter table loan_requests enable row level security;
alter table loans enable row level security;
alter table installments enable row level security;
alter table payments enable row level security;
alter table payment_allocations enable row level security;
alter table notifications enable row level security;
alter table audit_logs enable row level security;
alter table settings enable row level security;

create policy profile_read on profiles for select to authenticated using (
 id=auth.uid() or (is_active() and exists(select 1 from lender_clients lc where
 (lc.lender_id=auth.uid() and lc.client_id=profiles.id and is_lender()) or
 (lc.client_id=auth.uid() and lc.lender_id=profiles.id)))
);
create policy relationship_read on lender_clients for select to authenticated using(is_active() and (client_id=auth.uid() or (lender_id=auth.uid() and is_lender())));
create policy request_read on loan_requests for select to authenticated using(is_active() and (client_id=auth.uid() or (lender_id=auth.uid() and is_lender())));
create policy request_create on loan_requests for insert to authenticated with check (
 is_active() and client_id=auth.uid() and status='pending' and decision_note='' and
 exists(select 1 from lender_clients lc join profiles p on p.id=lc.lender_id where lc.client_id=auth.uid() and lc.lender_id=loan_requests.lender_id and lc.active and p.active and p.role='lender')
);
create policy loan_read on loans for select to authenticated using(can_read_loan(id));
create policy installment_read on installments for select to authenticated using(can_read_loan(loan_id));
create policy payment_read on payments for select to authenticated using(can_read_loan(loan_id));
create policy allocation_read on payment_allocations for select to authenticated using(exists(select 1 from payments p where p.id=payment_id and can_read_loan(p.loan_id)));
create policy notification_read on notifications for select to authenticated using(is_active() and user_id=auth.uid());
create policy notification_update on notifications for update to authenticated using(is_active() and user_id=auth.uid()) with check(user_id=auth.uid());
create policy audit_read on audit_logs for select to authenticated using(is_lender() and actor_id=auth.uid());
create policy settings_read on settings for select to authenticated using(is_active() and lender_id=auth.uid());

-- No escrituras financieras directas: exclusivamente RPC con validaciones.
revoke all on all tables in schema public from anon, authenticated;
grant select on profiles,lender_clients,loan_requests,loans,installments,payments,payment_allocations,notifications,audit_logs,settings to authenticated;
grant insert(client_id,lender_id,principal,months,frequency) on loan_requests to authenticated;
grant update(read_at) on notifications to authenticated;

create function public.update_profile(p_name text,p_phone text,p_address text) returns void language plpgsql security definer set search_path=public as $$
begin
 if not is_active() then raise exception 'Cuenta inactiva'; end if;
 update profiles set full_name=left(trim(p_name),200),phone=left(p_phone,40),address=left(p_address,400) where id=auth.uid();
end $$;

-- El cliente se registra en Auth; el prestamista vincula su UUID comunicado por el cliente.
create function public.manage_client(p_client uuid,p_active boolean,p_identification text default null) returns void language plpgsql security definer set search_path=public as $$
begin
 if not is_lender() then raise exception 'No autorizado'; end if;
 if not exists(select 1 from profiles where id=p_client and role='client') then raise exception 'Cliente no registrado'; end if;
 insert into lender_clients(lender_id,client_id,active) values(auth.uid(),p_client,p_active)
 on conflict(lender_id,client_id) do update set active=excluded.active;
 -- Identificación compartida: solo asignación inicial, no sobrescribir por otro prestamista.
 if p_identification is not null then update profiles set identification=left(p_identification,80) where id=p_client and identification=''; end if;
 insert into audit_logs(actor_id,action,entity_id,details) values(auth.uid(),'manage_client',p_client,jsonb_build_object('active',p_active));
end $$;

create function public.update_client_contact(p_client uuid,p_name text,p_phone text,p_address text) returns void language plpgsql security definer set search_path=public as $$
begin
 if not is_lender() or not exists(select 1 from lender_clients where lender_id=auth.uid() and client_id=p_client and active) then raise exception 'Cliente no autorizado'; end if;
 update profiles set full_name=left(trim(p_name),200),phone=left(p_phone,40),address=left(p_address,400) where id=p_client and role='client';
 insert into audit_logs(actor_id,action,entity_id) values(auth.uid(),'update_client_contact',p_client);
end $$;

create function public.grant_loan(p_client uuid,p_principal numeric,p_rate numeric,p_months integer,p_frequency text,p_start date,p_request uuid default null) returns uuid
language plpgsql security definer set search_path=public as $$
declare v_id uuid; v_n integer; v_interest numeric; v_p numeric; v_i numeric; v_due date; r loan_requests;
begin
 if not is_lender() or not exists(select 1 from lender_clients lc join profiles p on p.id=lc.client_id where lc.lender_id=auth.uid() and lc.client_id=p_client and lc.active and p.active) then raise exception 'Cliente no autorizado o inactivo'; end if;
 if p_principal is null or p_principal<=0 or p_principal>100000000 or p_principal<>round(p_principal,2) or p_rate is null or p_rate<0 or p_rate>1000 or p_months is null or p_months not between 1 and 120 or p_frequency is null or p_frequency not in ('Mensual','Quincenal') or p_start is null then raise exception 'Condiciones inválidas'; end if;
 if p_request is not null then
 select * into r from loan_requests where id=p_request for update;
 if not found or r.lender_id<>auth.uid() or r.client_id<>p_client or r.status<>'pending' then raise exception 'Solicitud no disponible'; end if;
 end if;
 v_n:=p_months*case when p_frequency='Quincenal' then 2 else 1 end;
 v_interest:=round(p_principal*p_rate/100,2);
 insert into loans(request_id,lender_id,client_id,principal,rate,months,frequency,start_date,total)
 values(p_request,auth.uid(),p_client,p_principal,p_rate,p_months,p_frequency,p_start,p_principal+v_interest) returning id into v_id;
 for k in 1..v_n loop
 v_p:=case when k=v_n then p_principal-trunc(p_principal/v_n,2)*(v_n-1) else trunc(p_principal/v_n,2) end;
 v_i:=case when k=v_n then v_interest-trunc(v_interest/v_n,2)*(v_n-1) else trunc(v_interest/v_n,2) end;
 -- Mensual anclado al día inicial; quincenal cada 15 días.
 v_due:=case when p_frequency='Mensual' then (p_start+make_interval(months=>k))::date else p_start+k*15 end;
 insert into installments(loan_id,number,due_date,principal,interest) values(v_id,k,v_due,v_p,v_i);
 end loop;
 if p_request is not null then update loan_requests set status='approved' where id=p_request; end if;
 insert into notifications(user_id,title,body,event_key) values(p_client,'Préstamo aprobado','Consulta las condiciones y todas las cuotas de tu préstamo.','loan:'||v_id);
 insert into audit_logs(actor_id,action,entity_id,details) values(auth.uid(),'grant_loan',v_id,jsonb_build_object('principal',p_principal,'rate',p_rate));
 return v_id;
end $$;

create function public.reject_request(p_request uuid,p_note text) returns void language plpgsql security definer set search_path=public as $$
declare r loan_requests;
begin
 if not is_lender() then raise exception 'No autorizado'; end if;
 select * into r from loan_requests where id=p_request and lender_id=auth.uid() for update;
 if not found or r.status<>'pending' then raise exception 'Solicitud no disponible'; end if;
 update loan_requests set status='rejected',decision_note=left(p_note,1000) where id=p_request;
 insert into notifications(user_id,title,body,event_key) values(r.client_id,'Solicitud rechazada',left(p_note,1000),'rejected:'||p_request);
 insert into audit_logs(actor_id,action,entity_id) values(auth.uid(),'reject_request',p_request);
end $$;

create function public.record_payment(p_loan uuid,p_amount numeric,p_method text,p_reference text,p_paid_at timestamptz,p_key uuid,p_installment uuid default null) returns uuid
language plpgsql security definer set search_path=public as $$
declare l loans; i installments; existing payments; v_id uuid; v_balance numeric; v_left numeric; v_i numeric; v_p numeric;
begin
 if not is_lender() then raise exception 'No autorizado'; end if;
 -- Serializa TODOS los pagos del préstamo para evitar sobrepagos concurrentes.
 select * into l from loans where id=p_loan and lender_id=auth.uid() for update;
 if not found then raise exception 'Préstamo no autorizado'; end if;
 select * into existing from payments where idempotency_key=p_key;
 if found then
 if existing.loan_id<>p_loan or existing.amount<>p_amount or existing.method<>p_method or existing.reference<>coalesce(trim(p_reference),'') or existing.paid_at<>p_paid_at or not exists(select 1 from payment_allocations where payment_id=existing.id and (p_installment is null or installment_id=p_installment)) then raise exception 'Clave de reintento utilizada con otros datos'; end if;
 return existing.id;
 end if;
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) or p_method is null or p_method not in ('cash','transfer','other') or p_paid_at is null or p_paid_at>now()+interval '5 minutes' or p_key is null then raise exception 'Pago inválido'; end if;
 if p_method='transfer' and coalesce(trim(p_reference),'')='' then raise exception 'Indica la referencia de transferencia'; end if;
 select coalesce(sum(principal+interest-paid_principal-paid_interest),0) into v_balance from installments where loan_id=p_loan and (p_installment is null or id=p_installment);
 if p_amount>v_balance then raise exception 'El pago supera el saldo seleccionado'; end if;
 insert into payments(loan_id,recorded_by,amount,method,reference,paid_at,idempotency_key) values(p_loan,auth.uid(),p_amount,p_method,coalesce(trim(p_reference),''),p_paid_at,p_key) returning id into v_id;
 v_left:=p_amount;
 for i in select * from installments where loan_id=p_loan and (p_installment is null or id=p_installment) order by number for update loop
 exit when v_left=0;
 v_i:=least(v_left,i.interest-i.paid_interest); v_left:=v_left-v_i;
 v_p:=least(v_left,i.principal-i.paid_principal); v_left:=v_left-v_p;
 if v_i+v_p>0 then
 update installments set paid_interest=paid_interest+v_i,paid_principal=paid_principal+v_p where id=i.id;
 insert into payment_allocations values(v_id,i.id,v_p,v_i);
 end if;
 end loop;
 if v_left<>0 then raise exception 'No fue posible asignar el pago'; end if;
 if not exists(select 1 from installments where loan_id=p_loan and principal+interest>paid_principal+paid_interest) then
 update loans set status='completed' where id=p_loan;
 insert into notifications(user_id,title,body,event_key) values(l.client_id,'Préstamo finalizado','Todas las cuotas han sido saldadas.','completed:'||p_loan);
 end if;
 insert into notifications(user_id,title,body,event_key) values(l.client_id,'Pago registrado','Se registró un pago de RD$ '||p_amount||'. Comprobante: '||v_id,'payment:'||v_id);
 insert into audit_logs(actor_id,action,entity_id,details) values(auth.uid(),'record_payment',v_id,jsonb_build_object('amount',p_amount,'loan_id',p_loan));
 return v_id;
end $$;

-- Ejecutar al consultar avisos; también se puede programar diariamente con pg_cron.
create function public.refresh_due_notifications() returns void language plpgsql security definer set search_path=public as $$
declare today date := (now() at time zone 'America/Santo_Domingo')::date;
begin
 if not is_active() then raise exception 'Cuenta inactiva'; end if;
 insert into notifications(user_id,title,body,event_key)
 select l.client_id,case when i.due_date<today then 'Cuota atrasada' else 'Próximo vencimiento' end,
 'Cuota '||i.number||' · '||i.due_date||' · saldo RD$ '||(i.principal+i.interest-i.paid_principal-i.paid_interest),
 'due:'||i.id||':'||case when i.due_date<today then 'overdue' else 'upcoming' end
 from installments i join loans l on l.id=i.loan_id where l.client_id=auth.uid() and i.due_date<=today+3 and i.principal+i.interest>i.paid_principal+i.paid_interest
 on conflict(event_key) do nothing;
end $$;

revoke execute on all functions in schema public from public,anon,authenticated;
grant execute on function public.is_active(),public.is_lender(),public.can_read_loan(uuid),public.update_profile(text,text,text),public.manage_client(uuid,boolean,text),public.grant_loan(uuid,numeric,numeric,integer,text,date,uuid),public.reject_request(uuid,text),public.record_payment(uuid,numeric,text,text,timestamptz,uuid,uuid),public.refresh_due_notifications() to authenticated;
grant execute on function public.update_client_contact(uuid,text,text,text) to authenticated;
