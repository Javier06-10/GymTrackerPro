-- ============================================================
-- 0018 · Fotos de progreso por medición
-- El entrenador sube hasta 3 fotos (frente, lado, espalda) a cada
-- medición. Los archivos van a un bucket PRIVADO de Storage, en la
-- carpeta del entrenador: <trainer_id>/<atleta_id>/<medida_id>/...
-- La tabla fotos_medida guarda qué foto es de qué medición.
-- Se ven con URLs firmadas de 1 hora; nunca hay enlace público.
-- ============================================================

-- ---------- Bucket privado (3 MB por archivo, solo imágenes) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-progreso', 'fotos-progreso', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- ---------- Tabla ----------
create table if not exists public.fotos_medida (
  id          uuid primary key default gen_random_uuid(),
  trainer_id  uuid not null default auth.uid() references public.perfiles(id) on delete cascade,
  atleta_id   uuid not null references public.atletas(id) on delete cascade,
  medida_id   uuid not null references public.medidas(id) on delete cascade,
  posicion    text not null check (posicion in ('frente', 'lado', 'espalda')),
  ruta        text not null unique,
  created_at  timestamptz not null default now(),
  unique (medida_id, posicion)
);
create index if not exists fotos_medida_trainer_idx on public.fotos_medida (trainer_id);
create index if not exists fotos_medida_atleta_idx on public.fotos_medida (atleta_id);

alter table public.fotos_medida enable row level security;

-- Igual que el resto de tablas del entrenador: leer lo propio siempre,
-- escribir con suscripción vigente. Al insertar se exige además que la
-- medición sea suya y de ese atleta, y que la ruta esté en su carpeta.
create policy fotos_medida_lectura on public.fotos_medida for select to authenticated
  using (trainer_id = (select auth.uid()));
create policy fotos_medida_insertar on public.fotos_medida for insert to authenticated
  with check (
    trainer_id = (select auth.uid())
    and public.suscripcion_vigente()
    and split_part(ruta, '/', 1) = (select auth.uid())::text
    and exists (
      select 1 from public.medidas m
      where m.id = medida_id and m.atleta_id = fotos_medida.atleta_id and m.trainer_id = (select auth.uid())
    )
  );
create policy fotos_medida_borrar on public.fotos_medida for delete to authenticated
  using (trainer_id = (select auth.uid()) and public.suscripcion_vigente());

-- ---------- Storage: cada entrenador solo toca su carpeta ----------
create policy fotos_progreso_leer on storage.objects for select to authenticated
  using (bucket_id = 'fotos-progreso' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy fotos_progreso_subir on storage.objects for insert to authenticated
  with check (
    bucket_id = 'fotos-progreso'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.suscripcion_vigente()
  );
-- Borrar no exige plan vigente: es limpiar archivos propios (p. ej. al borrar un atleta).
create policy fotos_progreso_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'fotos-progreso' and (storage.foldername(name))[1] = (select auth.uid())::text);
