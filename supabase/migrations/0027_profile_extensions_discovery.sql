-- Profile identity, privacy and verification fields + the discovery/map RPCs that respect them.

alter table profiles
  add column if not exists intents text[] not null default '{}',
  add column if not exists habitual_availability text[] not null default '{}',
  add column if not exists location_updated_at timestamptz,
  add column if not exists alerts_opt_in boolean not null default true,
  add column if not exists verification_level text not null default 'none'
    check (verification_level in ('none', 'super_creator', 'pro')),
  add column if not exists xp integer not null default 0,
  add column if not exists privacy_blur_m integer not null default 500 check (privacy_blur_m in (300, 500, 1000)),
  add column if not exists ghost_until timestamptz,
  add column if not exists profile_visibility text not null default 'all' check (profile_visibility in ('all', 'verified')),
  add column if not exists is_paused boolean not null default false;

-- SECURITY FIX: "users can update their own profile" allowed ANY column, so a client could
-- have set is_admin / xp / verification_level on itself. Direct client writes (role
-- authenticated/anon) can no longer touch these; security-definer functions still can.
create or replace function protect_profile_privileged_columns()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.is_admin := false;
      new.verification_level := 'none';
      new.xp := 0;
    else
      new.is_admin := old.is_admin;
      new.verification_level := old.verification_level;
      new.xp := old.xp;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_privileged on profiles;
create trigger profiles_protect_privileged
  before insert or update on profiles
  for each row execute function protect_profile_privileged_columns();

create or replace function is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select is_admin from profiles where id = auth.uid()), false);
$$;
grant execute on function is_admin() to authenticated;

-- Extra categories used by the onboarding chips.
insert into categories (slug, label, icon, kind)
select v.slug, v.label, v.icon, v.kind::category_kind
from (values
  ('street-photo', 'Photo street', '📸', 'both'),
  ('cinematography', 'Cinématographie', '🎬', 'both'),
  ('music', 'Musique', '🎧', 'both')
) as v(slug, label, icon, kind)
where not exists (select 1 from categories c where c.slug = v.slug);

alter table creator_profiles
  add column if not exists experience_level text not null default 'beginner'
    check (experience_level in ('beginner', 'intermediate', 'pro')),
  add column if not exists equipment text[] not null default '{}',
  add column if not exists status_message text,
  add column if not exists accepts text[] not null default '{free,exchange}',
  add column if not exists skills text[] not null default '{}',
  add column if not exists learning text[] not null default '{}',
  add column if not exists min_followers integer not null default 0,
  add column if not exists available_until timestamptz;

alter table professional_profiles
  add column if not exists available_until timestamptz,
  add column if not exists equipment text[] not null default '{}',
  add column if not exists insurance_declared boolean not null default false,
  add column if not exists siret text,
  add column if not exists company_name text,
  add column if not exists service_area text,
  add column if not exists travels boolean not null default false;

alter table services
  add column if not exists tags text[] not null default '{}',
  add column if not exists inclusions text[] not null default '{}',
  add column if not exists delivery_note text;

-- "Disponible maintenant" can now expire on its own (available_until), so a forgotten
-- toggle doesn't keep someone looking free for days.
create or replace function is_available_now(flag boolean, until timestamptz)
returns boolean
language sql
stable
as $$
  select coalesce(flag, false) and (until is null or until > now());
$$;

-- Deterministic "floutage" in two steps, so that a *moving* profile cannot be tracked:
--   1. the real point is snapped to the centre of a grid cell (cell side = 2 x blur radius), so live
--      movement only shows up as jumps from cell to cell, never as a continuous trace;
--   2. a fixed per-profile offset inside the radius is added, so the cell centre itself is not
--      published as-is and repeated queries can't average the position out.
create or replace function blurred_point(p_id uuid, loc geography, blur_m integer)
returns geometry
language sql
immutable
as $$
  with r as (
    select
      (('x' || substr(md5(p_id::text), 1, 8))::bit(32)::bigint)::double precision / 4294967295.0 as u1,
      (('x' || substr(md5(p_id::text), 9, 8))::bit(32)::bigint)::double precision / 4294967295.0 as u2,
      (2.0 * greatest(blur_m, 100)) / 111320.0 as cell_lat,
      st_x(loc::geometry) as x0,
      st_y(loc::geometry) as y0
  ), c as (
    select r.*,
      (floor(y0 / cell_lat) + 0.5) * cell_lat as cy
    from r
  ), g as (
    select c.*,
      cell_lat / cos(radians(cy)) as cell_lng
    from c
  ), s as (
    select g.*, (floor(x0 / cell_lng) + 0.5) * cell_lng as cx from g
  )
  select st_setsrid(st_makepoint(
    cx + (blur_m * (0.35 + 0.65 * u2) * sin(2 * pi() * u1)) / (111320.0 * cos(radians(cy))),
    cy + (blur_m * (0.35 + 0.65 * u2) * cos(2 * pi() * u1)) / 111320.0
  ), 4326) from s;
$$;

create table if not exists social_accounts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles (id) on delete cascade,
  platform text not null check (platform in ('instagram', 'tiktok', 'youtube', 'twitch', 'portfolio')),
  handle text,
  url text,
  followers integer,
  engagement_rate numeric(5, 2),
  -- Only an admin review (or, later, a real OAuth sync) can set verified = true.
  verified boolean not null default false,
  source text not null default 'manual' check (source in ('manual', 'oauth')),
  last_synced_at timestamptz,
  show_public boolean not null default true,
  created_at timestamptz not null default now(),
  unique (profile_id, platform)
);

alter table social_accounts enable row level security;

create policy "social accounts: public ones are readable, owners see all"
  on social_accounts for select
  using (show_public or profile_id = auth.uid() or is_admin());

create policy "owners manage their social accounts"
  on social_accounts for insert
  with check (profile_id = auth.uid() and verified = false and source = 'manual');

create policy "owners update their social accounts"
  on social_accounts for update
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

create policy "owners delete their social accounts"
  on social_accounts for delete
  using (profile_id = auth.uid());

create or replace function protect_social_verification()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.verified := false;
      new.source := 'manual';
    else
      new.verified := old.verified;
      new.source := old.source;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists social_accounts_protect on social_accounts;
create trigger social_accounts_protect
  before insert or update on social_accounts
  for each row execute function protect_social_verification();

-- Existing handles become manual social accounts.
insert into social_accounts (profile_id, platform, handle, url)
select id, 'instagram', instagram_handle, 'https://instagram.com/' || instagram_handle
from profiles where instagram_handle is not null and instagram_handle <> ''
on conflict do nothing;
insert into social_accounts (profile_id, platform, handle, url)
select id, 'tiktok', tiktok_handle, 'https://tiktok.com/@' || tiktok_handle
from profiles where tiktok_handle is not null and tiktok_handle <> ''
on conflict do nothing;

-- One RPC powers Découvrir (list) and Carte (map), for creators and for pros.
-- Applies blocking, pause/ghost mode, "verified members only" visibility and the location
-- blur; distance is computed from the BLURRED point so it can't be used to triangulate.
create or replace function discover_people(
  p_kind text default 'collab',
  p_lat double precision default null,
  p_lng double precision default null,
  p_radius_km double precision default 50,
  p_query text default null,
  p_only_available boolean default false,
  p_accepts text default null,
  p_category text default null,
  p_limit integer default 60
)
returns table (
  profile_id uuid,
  sub_id uuid,
  kind text,
  full_name text,
  username text,
  avatar_url text,
  city text,
  headline text,
  bio text,
  tags text[],
  experience_level text,
  equipment text[],
  accepts text[],
  verification_level text,
  xp integer,
  rating numeric,
  review_count integer,
  price_from numeric,
  services_count integer,
  is_available boolean,
  available_until timestamptz,
  has_upcoming_booking boolean,
  distance_km double precision,
  latitude double precision,
  longitude double precision,
  habitual text[],
  seen_at timestamptz
)
language plpgsql
stable
as $$
declare
  viewer_level text;
  origin geography;
begin
  select p.verification_level into viewer_level from profiles p where p.id = auth.uid();
  if p_lat is not null and p_lng is not null then
    origin := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
  end if;

  if p_kind = 'pro' then
    return query
    with base as (
      select
        p.id as pid, pp.id as sid, p.full_name as fn, p.username as un, p.avatar_url as av, p.city as ct,
        pp.headline as hl, p.bio as bi,
        array_remove(array[(select c.slug from categories c where c.id = pp.primary_category_id)], null) as tg,
        pp.equipment as eq, p.verification_level as vl, p.xp as xpv,
        pr.avg_rating as rt, pr.review_count::int as rc,
        (select min(s.price_amount) from services s where s.professional_profile_id = pp.id and s.price_unit <> 'negotiable') as pf,
        (select count(*) from services s where s.professional_profile_id = pp.id)::int as sc,
        pp.is_available as flag, pp.available_until as until,
        exists (
          select 1 from bookings b where b.professional_profile_id = pp.id and b.status = 'accepted' and b.requested_date >= current_date
        ) as upcoming,
        p.habitual_availability as hab,
        p.location_updated_at as seen,
        case when p.location is not null then blurred_point(p.id, p.location, p.privacy_blur_m) end as bp
      from professional_profiles pp
      join profiles p on p.id = pp.profile_id
      left join profile_ratings pr on pr.profile_id = p.id
      where p.id is distinct from auth.uid()
        and not p.is_paused
        and (p.ghost_until is null or p.ghost_until < now())
        and (p.profile_visibility = 'all' or coalesce(viewer_level, 'none') <> 'none')
        and (p_category is null or exists (
          select 1 from categories c where c.slug = p_category and (c.id = pp.primary_category_id or c.id = any(pp.secondary_category_ids))
        ))
    )
    select b.pid, b.sid, 'pro'::text, b.fn, b.un, b.av, b.ct, b.hl, b.bi, b.tg, 'pro'::text, b.eq, array['paid']::text[],
      b.vl, b.xpv, b.rt, b.rc, b.pf, b.sc, is_available_now(b.flag, b.until), b.until, b.upcoming,
      case when origin is not null and b.bp is not null then st_distance(b.bp::geography, origin) / 1000.0 end,
      case when b.bp is not null then st_y(b.bp) end,
      case when b.bp is not null then st_x(b.bp) end,
      b.hab,
      b.seen
    from base b
    where (origin is null or (b.bp is not null and st_dwithin(b.bp::geography, origin, p_radius_km * 1000)))
      and (not p_only_available or is_available_now(b.flag, b.until))
      and (p_query is null or (b.fn || ' ' || b.un || ' ' || coalesce(b.hl, '') || ' ' || coalesce(b.bi, '') || ' ' ||
            array_to_string(b.tg, ' ') || ' ' || array_to_string(b.eq, ' ')) ilike '%' || p_query || '%')
    order by is_available_now(b.flag, b.until) desc, 23 asc nulls last, b.xpv desc
    limit p_limit;
  else
    return query
    with base as (
      select
        p.id as pid, cp.id as sid, p.full_name as fn, p.username as un, p.avatar_url as av, p.city as ct,
        coalesce(cp.status_message, left(p.bio, 120)) as hl, p.bio as bi,
        cp.interests as tg, cp.equipment as eq, cp.experience_level as ex, cp.accepts as ac,
        p.verification_level as vl, p.xp as xpv, pr.avg_rating as rt, pr.review_count::int as rc,
        cp.is_available as flag, cp.available_until as until,
        (
          exists (select 1 from collaborations c where c.creator_id = p.id and c.status = 'matched' and c.scheduled_date >= current_date)
          or exists (
            select 1 from applications a join collaborations c2 on c2.id = a.collaboration_id
            where a.applicant_id = p.id and a.status = 'accepted' and c2.scheduled_date >= current_date
          )
        ) as upcoming,
        p.habitual_availability as hab,
        p.location_updated_at as seen,
        case when p.location is not null then blurred_point(p.id, p.location, p.privacy_blur_m) end as bp
      from creator_profiles cp
      join profiles p on p.id = cp.profile_id
      left join profile_ratings pr on pr.profile_id = p.id
      where p.id is distinct from auth.uid()
        and not p.is_paused
        and (p.ghost_until is null or p.ghost_until < now())
        and (p.profile_visibility = 'all' or coalesce(viewer_level, 'none') <> 'none')
        and (p_accepts is null or p_accepts = any(cp.accepts))
        and (p_category is null or p_category = any(cp.interests))
    )
    select b.pid, b.sid, 'collab'::text, b.fn, b.un, b.av, b.ct, b.hl, b.bi, b.tg, b.ex, b.eq, b.ac,
      b.vl, b.xpv, b.rt, b.rc, null::numeric, 0, is_available_now(b.flag, b.until), b.until, b.upcoming,
      case when origin is not null and b.bp is not null then st_distance(b.bp::geography, origin) / 1000.0 end,
      case when b.bp is not null then st_y(b.bp) end,
      case when b.bp is not null then st_x(b.bp) end,
      b.hab,
      b.seen
    from base b
    where (origin is null or (b.bp is not null and st_dwithin(b.bp::geography, origin, p_radius_km * 1000)))
      and (not p_only_available or is_available_now(b.flag, b.until))
      and (p_query is null or (b.fn || ' ' || b.un || ' ' || coalesce(b.hl, '') || ' ' || coalesce(b.bi, '') || ' ' ||
            array_to_string(b.tg, ' ') || ' ' || array_to_string(b.eq, ' ')) ilike '%' || p_query || '%')
    order by is_available_now(b.flag, b.until) desc, 23 asc nulls last, b.xpv desc
    limit p_limit;
  end if;
end;
$$;

grant execute on function discover_people(text, double precision, double precision, double precision, text, boolean, text, text, integer) to authenticated;

-- Real counts for the welcome/onboarding copy (never invented numbers).
create or replace function community_stats()
returns table (creators_total integer, available_now integer, completed_this_month integer)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*) from profiles where not is_paused)::int,
    (select count(*) from creator_profiles cp join profiles p on p.id = cp.profile_id
       where is_available_now(cp.is_available, cp.available_until) and not p.is_paused
         and (p.ghost_until is null or p.ghost_until < now()))::int,
    (select count(*) from collaborations where status = 'completed' and updated_at >= date_trunc('month', now()))::int;
$$;
grant execute on function community_stats() to anon, authenticated;

-- Profile creation trigger now also keeps the alerts opt-in from the signup form.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  base_username text;
  final_username text;
  suffix int := 0;
begin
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

  return new;
end;
$$;
