-- ============================================================
-- 0019 · Avisos en el teléfono del entrenador (Web Push)
-- Cada teléfono o navegador donde el entrenador activa los avisos
-- guarda aquí su suscripción. La función `recordatorios` les manda
-- el mismo resumen del correo, en corto. Solo al entrenador.
-- Un mismo navegador pertenece a quien activó los avisos por última
-- vez (si otra cuenta entra en ese teléfono y los activa, pasa a ella).
-- ============================================================
create table if not exists public.dispositivos_push (
  id            uuid primary key default gen_random_uuid(),
  trainer_id    uuid not null default auth.uid() references public.perfiles(id) on delete cascade,
  endpoint      text not null unique,
  p256dh        text not null,
  auth          text not null,
  agente        text not null default '',
  ultimo_error  text,
  created_at    timestamptz not null default now()
);
create index if not exists dispositivos_push_trainer_idx on public.dispositivos_push (trainer_id);

alter table public.dispositivos_push enable row level security;

-- Ver y quitar los propios. Para agregar se usa la función de abajo.
create policy dispositivos_push_lectura on public.dispositivos_push for select to authenticated
  using (trainer_id = (select auth.uid()));
create policy dispositivos_push_borrar on public.dispositivos_push for delete to authenticated
  using (trainer_id = (select auth.uid()));

-- Registra este navegador para el entrenador con sesión. Si el navegador ya
-- estaba registrado (por esta u otra cuenta), lo reemplaza. Máximo 10 por entrenador.
create or replace function public.registrar_dispositivo_push(p_endpoint text, p_p256dh text, p_auth text, p_agente text default '')
returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'Sin sesión'; end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'Suscripción de avisos no válida';
  end if;
  delete from public.dispositivos_push where endpoint = p_endpoint;
  insert into public.dispositivos_push (trainer_id, endpoint, p256dh, auth, agente)
  values (v_uid, p_endpoint, left(p_p256dh, 200), left(p_auth, 100), left(coalesce(p_agente, ''), 200));
  delete from public.dispositivos_push
   where id in (select id from public.dispositivos_push where trainer_id = v_uid order by created_at desc offset 10);
end $$;

revoke execute on function public.registrar_dispositivo_push(text, text, text, text) from public, anon;
grant execute on function public.registrar_dispositivo_push(text, text, text, text) to authenticated;
