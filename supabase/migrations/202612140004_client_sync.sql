create table public.saved_simulations (
 id uuid primary key,
 user_id uuid not null references public.profiles(id) on delete cascade,
 principal numeric(14,2) not null check (principal > 0),
 months integer not null check (months between 1 and 120),
 frequency text not null check (frequency in ('Mensual','Quincenal')),
 created_at timestamptz not null default now()
);
alter table public.saved_simulations enable row level security;
revoke all on public.saved_simulations from public, anon, authenticated;
grant select on public.saved_simulations to authenticated;
create policy own_saved_simulations on public.saved_simulations for select to authenticated
 using (user_id=auth.uid() and public.is_active());

create function public.sync_client_item(
 p_actor uuid, p_id uuid, p_kind text, p_lender uuid, p_principal numeric, p_months integer, p_frequency text
) returns uuid language plpgsql security definer set search_path=public as $$
declare
 actor uuid := auth.uid();
 simulation saved_simulations;
 request loan_requests;
begin
 if actor is null or actor is distinct from p_actor or not is_active() then
  raise exception 'No autorizado' using errcode='42501';
 end if;
 if p_id is null or p_principal is null or not (p_principal between 0.01 and 100000000)
    or p_principal <> round(p_principal,2) or p_months is null or p_months not between 1 and 120
    or p_frequency is null or p_frequency not in ('Mensual','Quincenal') then
  raise exception 'Revisa el monto, el plazo y la frecuencia';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
 if p_kind='simulation' and p_lender is null then
  select * into simulation from saved_simulations where id=p_id;
  if found then
   if (simulation.user_id,simulation.principal,simulation.months,simulation.frequency)
      is distinct from (actor,p_principal,p_months,p_frequency) then
    raise exception 'El identificador ya corresponde a otro registro' using errcode='PT409';
   end if;
  else
   insert into saved_simulations(id,user_id,principal,months,frequency)
    values(p_id,actor,p_principal,p_months,p_frequency);
  end if;
 elsif p_kind='request' and p_lender is not null then
  if not exists(select 1 from profiles where id=actor and role='client') then
   raise exception 'Solo una cuenta de cliente puede solicitar préstamos' using errcode='42501';
  end if;
  select * into request from loan_requests where id=p_id;
  if found then
   if (request.client_id,request.lender_id,request.principal,request.months,request.frequency)
      is distinct from (actor,p_lender,p_principal,p_months,p_frequency) then
    raise exception 'El identificador ya corresponde a otro registro' using errcode='PT409';
   end if;
  else
   if not exists(select 1 from lender_clients lc join profiles p on p.id=lc.lender_id
       where lc.client_id=actor and lc.lender_id=p_lender and lc.active and p.active and p.role='lender') then
    raise exception 'El prestamista ya no está asociado o está inactivo' using errcode='PT409';
   end if;
   insert into loan_requests(id,client_id,lender_id,principal,months,frequency)
    values(p_id,actor,p_lender,p_principal,p_months,p_frequency);
  end if;
 else
  raise exception 'Tipo de registro inválido';
 end if;
 return p_id;
end $$;
revoke all on function public.sync_client_item(uuid,uuid,text,uuid,numeric,integer,text) from public,anon;
grant execute on function public.sync_client_item(uuid,uuid,text,uuid,numeric,integer,text) to authenticated;
