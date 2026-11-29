-- Rumbo Común · tabla de viajes en Supabase.
-- Pegá esto en Supabase → SQL Editor → New query → Run.

create table if not exists public.trips (
  id          text primary key,
  data        jsonb not null,
  updated_at  timestamptz not null default now()
);

-- Seguridad: activamos RLS y NO creamos políticas. Así nadie puede leer ni escribir
-- la tabla con la clave pública; sólo el servidor de la app, que usa la clave secreta.
alter table public.trips enable row level security;

create index if not exists trips_updated_at_idx on public.trips (updated_at desc);
