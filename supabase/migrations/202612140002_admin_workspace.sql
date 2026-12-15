-- Preferencias del prestamista y avisos administrativos basados en eventos reales.
alter table public.settings
 add column default_rate numeric(7,4) not null default 10 check(default_rate between 0 and 1000),
 add column default_months integer not null default 6 check(default_months between 1 and 120),
 add column default_frequency text not null default 'Quincenal' check(default_frequency in ('Mensual','Quincenal')),
 add column theme text not null default 'light' check(theme in ('light','dark','system'));

insert into public.settings(lender_id) select id from public.profiles where role='lender' on conflict do nothing;

create function public.update_lender_settings(p_rate numeric,p_months integer,p_frequency text,p_theme text)
returns void language plpgsql security definer set search_path=public as $$
begin
 if not is_lender() then raise exception 'No autorizado'; end if;
 if p_rate is null or p_rate<0 or p_rate>1000 or p_months is null or p_months not between 1 and 120 or p_frequency is null or p_frequency not in ('Mensual','Quincenal') or p_theme is null or p_theme not in ('light','dark','system') then raise exception 'Preferencias inválidas'; end if;
 insert into settings(lender_id,default_rate,default_months,default_frequency,theme)
 values(auth.uid(),p_rate,p_months,p_frequency,p_theme)
 on conflict(lender_id) do update set default_rate=excluded.default_rate,default_months=excluded.default_months,default_frequency=excluded.default_frequency,theme=excluded.theme;
 insert into audit_logs(actor_id,action,entity_id) values(auth.uid(),'update_settings',auth.uid());
end $$;
revoke all on function public.update_lender_settings(numeric,integer,text,text) from public,anon,authenticated;
grant execute on function public.update_lender_settings(numeric,integer,text,text) to authenticated;

create function public.notify_lender_request() returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into notifications(user_id,title,body,event_key)
 values(new.lender_id,'Nueva solicitud de préstamo','Un cliente de tu cartera solicita RD$ '||new.principal||'. Revisa las condiciones antes de aprobar.','request:'||new.id);
 return new;
end $$;
revoke all on function public.notify_lender_request() from public,anon,authenticated;
create trigger lender_request_notice after insert on public.loan_requests for each row execute function public.notify_lender_request();
insert into public.notifications(user_id,title,body,event_key)
select lender_id,'Solicitud pendiente','Revisa la solicitud de RD$ '||principal||' en Préstamos.','request:'||id
from public.loan_requests where status='pending' on conflict(event_key) do nothing;

create or replace function public.refresh_due_notifications() returns void language plpgsql security definer set search_path=public as $$
declare today date := (now() at time zone 'America/Santo_Domingo')::date;
begin
 if not is_active() then raise exception 'Cuenta inactiva'; end if;
 insert into notifications(user_id,title,body,event_key)
 select auth.uid(),case when i.due_date<today then 'Cuota atrasada' else 'Próximo vencimiento' end,
 'Cuota '||i.number||' · '||i.due_date||' · saldo RD$ '||(i.principal+i.interest-i.paid_principal-i.paid_interest),
 'due-v2:'||i.id||':'||case when i.due_date<today then 'overdue' else 'upcoming' end||':'||auth.uid()
 from installments i join loans l on l.id=i.loan_id
 where (l.client_id=auth.uid() or (l.lender_id=auth.uid() and is_lender()))
 and i.due_date<=today+3 and i.principal+i.interest>i.paid_principal+i.paid_interest
 on conflict(event_key) do nothing;
end $$;
