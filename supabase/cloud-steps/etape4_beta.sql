-- ÉTAPE 4 — bêta fermée : codes d'invitation + liste d'attente (migration 0036). À coller dans le SQL Editor Supabase (New query) puis Run. Transaction unique.
-- La porte reste OUVERTE par défaut : tu la fermes ensuite depuis Admin → Bêta & invitations.
begin;
-- Closed beta: invite codes enforced server-side at signup, a public waitlist, and admin tools.
-- invite_required defaults to FALSE so nothing breaks until an admin switches the beta gate on.

create table if not exists beta_settings (
  id boolean primary key default true check (id),
  invite_required boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into beta_settings (id) values (true) on conflict do nothing;
alter table beta_settings enable row level security;
drop policy if exists "admins read beta settings" on beta_settings;
create policy "admins read beta settings" on beta_settings for select using (is_admin());

create table if not exists invite_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  note text,
  max_uses integer not null default 1 check (max_uses between 1 and 1000),
  uses integer not null default 0,
  expires_at timestamptz,
  disabled boolean not null default false,
  created_by uuid references profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table invite_codes enable row level security;
drop policy if exists "admins read invite codes" on invite_codes;
create policy "admins read invite codes" on invite_codes for select using (is_admin());
-- no write policy: codes are created and changed only through the admin_* RPCs below.

create table if not exists invite_redemptions (
  id uuid primary key default gen_random_uuid(),
  code_id uuid not null references invite_codes (id) on delete cascade,
  profile_id uuid not null references profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists invite_redemptions_code_idx on invite_redemptions (code_id);
alter table invite_redemptions enable row level security;
drop policy if exists "admins read invite redemptions" on invite_redemptions;
create policy "admins read invite redemptions" on invite_redemptions for select using (is_admin());

create table if not exists waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  city text,
  note text,
  invited_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists waitlist_email_key on waitlist (lower(email));
alter table waitlist enable row level security;
drop policy if exists "admins read waitlist" on waitlist;
create policy "admins read waitlist" on waitlist for select using (is_admin());

-- ---------------------------------------------------------------- public RPCs
create or replace function normalize_invite_code(p text)
returns text language sql immutable as $$
  select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

create or replace function beta_status()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('invite_required', coalesce((select invite_required from beta_settings where id), false));
$$;
grant execute on function beta_status() to anon, authenticated;

create or replace function check_invite_code(p_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from invite_codes c
    where normalize_invite_code(c.code) = normalize_invite_code(p_code)
      and normalize_invite_code(p_code) <> ''
      and not c.disabled and c.uses < c.max_uses
      and (c.expires_at is null or c.expires_at > now())
  );
$$;
grant execute on function check_invite_code(text) to anon, authenticated;

-- Always answers "ok": never reveals whether an address is already on the list.
create or replace function join_waitlist(p_email text, p_city text default null, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  e text := lower(trim(coalesce(p_email, '')));
begin
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' or length(e) > 200 then
    raise exception 'invalid_email';
  end if;
  insert into waitlist (email, city, note)
  values (e, nullif(left(trim(coalesce(p_city, '')), 80), ''), nullif(left(trim(coalesce(p_note, '')), 300), ''))
  on conflict (lower(email)) do nothing;
end;
$$;
grant execute on function join_waitlist(text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------- signup enforcement
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  base_username text;
  final_username text;
  suffix int := 0;
  needs_code boolean := coalesce((select invite_required from beta_settings where id), false);
  code_row invite_codes%rowtype;
begin
  if needs_code then
    -- Lock the matching code row so two simultaneous signups cannot overspend a single-use code.
    select * into code_row from invite_codes c
    where normalize_invite_code(c.code) = normalize_invite_code(new.raw_user_meta_data ->> 'invite_code')
      and normalize_invite_code(new.raw_user_meta_data ->> 'invite_code') <> ''
      and not c.disabled and c.uses < c.max_uses
      and (c.expires_at is null or c.expires_at > now())
    for update;
    if not found then
      raise exception 'invite_required';
    end if;
    update invite_codes set uses = uses + 1 where id = code_row.id;
  end if;

  base_username := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
    'user_' || substr(new.id::text, 1, 8)
  );
  final_username := base_username;

  while exists (select 1 from public.profiles where username = final_username) loop
    suffix := suffix + 1;
    final_username := base_username || '_' || suffix;
  end loop;

  insert into public.profiles (id, full_name, username, alerts_opt_in)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'Nouveau membre'),
    final_username,
    coalesce((new.raw_user_meta_data ->> 'alerts_opt_in')::boolean, true)
  )
  on conflict (id) do nothing;

  if needs_code then
    insert into invite_redemptions (code_id, profile_id) values (code_row.id, new.id);
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------- admin RPCs
create or replace function admin_beta_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  return jsonb_build_object(
    'invite_required', coalesce((select invite_required from beta_settings where id), false),
    'codes', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.created_at desc)
      from (
        select ic.id, ic.code, ic.note, ic.max_uses, ic.uses, ic.expires_at, ic.disabled, ic.created_at,
               coalesce((
                 select jsonb_agg(jsonb_build_object('username', p.username, 'at', r.created_at) order by r.created_at desc)
                 from invite_redemptions r join profiles p on p.id = r.profile_id where r.code_id = ic.id
               ), '[]'::jsonb) as redeemed_by
        from invite_codes ic
      ) c
    ), '[]'::jsonb),
    'waitlist', coalesce((
      select jsonb_agg(to_jsonb(w) order by w.created_at desc)
      from (select id, email, city, note, invited_at, created_at from waitlist) w
    ), '[]'::jsonb)
  );
end;
$$;
grant execute on function admin_beta_overview() to authenticated;

create or replace function admin_set_invite_required(p_value boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  update beta_settings set invite_required = p_value, updated_at = now() where id;
  perform admin_log('beta.gate', 'beta_settings', null, jsonb_build_object('invite_required', p_value));
end;
$$;
grant execute on function admin_set_invite_required(boolean) to authenticated;

create or replace function gen_invite_code()
returns text language sql volatile as $$
  select upper(substr(md5(gen_random_uuid()::text), 1, 4) || '-' || substr(md5(gen_random_uuid()::text), 1, 4));
$$;
revoke all on function gen_invite_code() from public, anon, authenticated;

create or replace function admin_create_invite(p_note text default null, p_max_uses integer default 1, p_expires_days integer default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  c text;
  new_id uuid;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if p_max_uses is null or p_max_uses < 1 or p_max_uses > 1000 then raise exception 'bad max_uses'; end if;
  loop
    c := gen_invite_code();
    exit when not exists (select 1 from invite_codes where code = c);
  end loop;
  insert into invite_codes (code, note, max_uses, expires_at, created_by)
  values (c, nullif(left(trim(coalesce(p_note, '')), 120), ''), p_max_uses,
          case when p_expires_days is null then null else now() + make_interval(days => p_expires_days) end, auth.uid())
  returning id into new_id;
  perform admin_log('invite.create', 'invite_codes', new_id, jsonb_build_object('code', c, 'max_uses', p_max_uses, 'note', p_note));
  return c;
end;
$$;
grant execute on function admin_create_invite(text, integer, integer) to authenticated;

create or replace function admin_set_invite_disabled(p_id uuid, p_disabled boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  update invite_codes set disabled = p_disabled where id = p_id;
  if not found then raise exception 'not found'; end if;
  perform admin_log(case when p_disabled then 'invite.disable' else 'invite.enable' end, 'invite_codes', p_id, '{}');
end;
$$;
grant execute on function admin_set_invite_disabled(uuid, boolean) to authenticated;

-- Turns a waitlist entry into a single-use code (valid 14 days) the admin sends to the person.
create or replace function admin_invite_waitlist(p_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  w waitlist%rowtype;
  c text;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  select * into w from waitlist where id = p_id;
  if not found then raise exception 'not found'; end if;
  c := admin_create_invite('Liste d''attente : ' || w.email, 1, 14);
  update waitlist set invited_at = now() where id = p_id;
  perform admin_log('waitlist.invite', 'waitlist', p_id, jsonb_build_object('email', w.email));
  return c;
end;
$$;
grant execute on function admin_invite_waitlist(uuid) to authenticated;

create or replace function admin_delete_waitlist(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  delete from waitlist where id = p_id;
  perform admin_log('waitlist.delete', 'waitlist', p_id, '{}');
end;
$$;
grant execute on function admin_delete_waitlist(uuid) to authenticated;
commit;
