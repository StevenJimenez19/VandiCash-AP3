create table if not exists public.collection_locations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  lender_id uuid not null,
  latitude numeric(9,6) not null check (latitude between -90 and 90),
  longitude numeric(9,6) not null check (longitude between -180 and 180),
  address text not null check (length(trim(address)) between 1 and 400),
  radius_m integer not null default 100 check (radius_m in (50,100,200,500,1000)),
  updated_at timestamptz not null default now(),
  unique (client_id,lender_id),
  foreign key (lender_id,client_id)
    references public.lender_clients(lender_id,client_id) on delete cascade
);
create index if not exists collection_locations_lender_idx on public.collection_locations(lender_id,id);
alter table public.collection_locations enable row level security;
revoke all on public.collection_locations from public, anon, authenticated;
grant select,delete on public.collection_locations to authenticated;
grant insert(client_id,lender_id,latitude,longitude,address,radius_m) on public.collection_locations to authenticated;
grant update(latitude,longitude,address,radius_m) on public.collection_locations to authenticated;

create or replace function public.touch_collection_location() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.touch_collection_location() from public, anon, authenticated;
drop trigger if exists collection_location_updated on public.collection_locations;
create trigger collection_location_updated before update on public.collection_locations
for each row execute function public.touch_collection_location();

-- Keep the policies consistent when the table already exists from a manual install.
drop policy if exists collection_locations_read on public.collection_locations;
drop policy if exists collection_locations_insert on public.collection_locations;
drop policy if exists collection_locations_update on public.collection_locations;
drop policy if exists collection_locations_revoke on public.collection_locations;

create policy collection_locations_read on public.collection_locations for select to authenticated
using (
  public.is_active() and (
    client_id = auth.uid()
    or (
      lender_id = auth.uid() and public.is_lender()
      and exists (select 1 from public.lender_clients lc
        where lc.client_id = collection_locations.client_id
          and lc.lender_id = collection_locations.lender_id and lc.active)
      and exists (select 1 from public.profiles p
        where p.id = collection_locations.client_id and p.active and p.role = 'client')
    )
  )
);
create policy collection_locations_insert on public.collection_locations for insert to authenticated
with check (
  client_id = auth.uid() and public.is_active() and not public.is_lender()
  and exists (select 1 from public.lender_clients lc join public.profiles p on p.id = lc.lender_id
    where lc.client_id = collection_locations.client_id
      and lc.lender_id = collection_locations.lender_id and lc.active and p.active and p.role = 'lender')
);
create policy collection_locations_update on public.collection_locations for update to authenticated
using (client_id = auth.uid() and public.is_active() and not public.is_lender())
with check (
  client_id = auth.uid() and public.is_active() and not public.is_lender()
  and exists (select 1 from public.lender_clients lc join public.profiles p on p.id = lc.lender_id
    where lc.client_id = collection_locations.client_id
      and lc.lender_id = collection_locations.lender_id and lc.active and p.active and p.role = 'lender')
);
create policy collection_locations_revoke on public.collection_locations for delete to authenticated
using (client_id = auth.uid() and public.is_active());
