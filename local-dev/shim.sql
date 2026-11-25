-- Local-only stand-in for the Supabase platform pieces the migrations rely on.
-- Lets the real migrations run on a plain Postgres 16 (no Docker, no PostGIS, no cloud).
-- NOT used in production: production uses the real Supabase auth/storage/PostGIS.

create extension if not exists pgcrypto;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then create role authenticator noinherit login password 'crew_local'; end if;
end $$;
grant anon, authenticated, service_role to authenticator;

create schema if not exists extensions;
create schema if not exists auth;
create schema if not exists storage;
create schema if not exists net;

-- ---------------------------------------------------------------- auth
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  encrypted_password text,
  email_confirmed_at timestamptz,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  raw_app_meta_data jsonb not null default '{"provider":"email"}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_sign_in_at timestamptz,
  recovery_code text,
  recovery_sent_at timestamptz
);
create table if not exists auth.refresh_tokens (
  token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function auth.jwt() returns jsonb language sql stable as
$$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create or replace function auth.uid() returns uuid language sql stable as
$$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
create or replace function auth.role() returns text language sql stable as
$$ select nullif(auth.jwt() ->> 'role', '') $$;

grant usage on schema auth to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;

-- ---------------------------------------------------------------- storage (metadata only)
create table if not exists storage.buckets (
  id text primary key, name text not null, public boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text not null,
  owner uuid,
  created_at timestamptz not null default now(),
  metadata jsonb
);
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text) returns text[] language sql immutable as
$$ select (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)] $$;
grant usage on schema storage to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated, service_role;

-- pg_net stand-in: push delivery is a no-op locally.
create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}',
  headers jsonb default '{}', timeout_milliseconds int default 1000) returns bigint language sql as $$ select 0::bigint $$;
create or replace function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql as $$ select 0::bigint $$;
create schema if not exists extensions;
grant usage on schema net, extensions to anon, authenticated, service_role;

-- ---------------------------------------------------------------- PostGIS-lite
-- Only what CREW uses: geography points, ST_MakePoint/SetSRID/X/Y/Distance/DWithin.
-- Values are stored as EWKT text ('SRID=4326;POINT(lon lat)'), which is also what the app writes.
do $$ begin
  if not exists (select 1 from pg_type where typname = 'geometry') then create domain public.geometry as text; end if;
  if not exists (select 1 from pg_type where typname = 'geography') then create domain public.geography as text; end if;
end $$;

create or replace function public.st_makepoint(x double precision, y double precision) returns public.geometry
language sql immutable as $$ select ('POINT(' || x || ' ' || y || ')')::public.geometry $$;

create or replace function public.st_setsrid(g public.geometry, srid int) returns public.geometry
language sql immutable as $$ select ('SRID=' || srid || ';' || regexp_replace(g::text, '^SRID=[0-9]+;', ''))::public.geometry $$;

create or replace function public.__pt(g text) returns point language sql immutable as $$
  select point(
    (regexp_match(g, 'POINT\(\s*(-?[0-9.eE+-]+)\s+(-?[0-9.eE+-]+)\s*\)'))[1]::float8,
    (regexp_match(g, 'POINT\(\s*(-?[0-9.eE+-]+)\s+(-?[0-9.eE+-]+)\s*\)'))[2]::float8) $$;

create or replace function public.st_x(g public.geometry) returns double precision language sql immutable as $$ select (public.__pt(g::text))[0] $$;
create or replace function public.st_y(g public.geometry) returns double precision language sql immutable as $$ select (public.__pt(g::text))[1] $$;

create or replace function public.st_distance(a public.geography, b public.geography) returns double precision
language sql immutable as $$
  select case when a is null or b is null then null else
    2 * 6371008.8 * asin(sqrt(
      power(sin(radians((public.__pt(b::text))[1] - (public.__pt(a::text))[1]) / 2), 2) +
      cos(radians((public.__pt(a::text))[1])) * cos(radians((public.__pt(b::text))[1])) *
      power(sin(radians((public.__pt(b::text))[0] - (public.__pt(a::text))[0]) / 2), 2))) end $$;

create or replace function public.st_dwithin(a public.geography, b public.geography, meters double precision) returns boolean
language sql immutable as $$ select public.st_distance(a, b) <= meters $$;

grant usage on schema public to anon, authenticated, service_role;

-- Supabase grants new objects to the API roles by default; migrations then revoke what must stay private.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

-- Realtime publication (the real one is managed by Supabase).
do $$ begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;
