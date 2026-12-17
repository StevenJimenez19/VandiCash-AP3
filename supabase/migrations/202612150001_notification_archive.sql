-- Conservar event_key evita regenerar avisos de vencimiento eliminados.
alter table public.notifications add column if not exists deleted_at timestamptz;
grant update(deleted_at) on public.notifications to authenticated;
-- Se conservan las políticas existentes: solo el destinatario activo puede actualizar.
