-- ÉTAPE 2/2 — migrations 0027 à 0034 (0032 en dernier). Tout est dans une seule transaction : en cas d'erreur, rien n'est appliqué.

-- ===== 0027 =====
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

-- ===== 0028 =====
-- XP, badges, challenges and the CREW Academy. XP is only ever awarded by server-side
-- functions (clients have no insert path), so levels can't be faked from the app.

create table xp_events (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles (id) on delete cascade,
  amount integer not null,
  reason text not null,
  ref_id uuid,
  created_at timestamptz not null default now()
);
create unique index xp_events_dedupe on xp_events (profile_id, reason, coalesce(ref_id, '00000000-0000-0000-0000-000000000000'::uuid));
alter table xp_events enable row level security;
create policy "users see their own xp history" on xp_events for select using (profile_id = auth.uid());

create or replace function award_xp(p_profile uuid, p_amount integer, p_reason text, p_ref uuid default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into xp_events (profile_id, amount, reason, ref_id) values (p_profile, p_amount, p_reason, p_ref)
  on conflict do nothing;
  if found then
    update profiles set xp = xp + p_amount where id = p_profile;
    return true;
  end if;
  return false;
end;
$$;
revoke all on function award_xp(uuid, integer, text, uuid) from public, anon, authenticated;

create table badges (
  slug text primary key,
  label text not null,
  description text,
  icon text not null default '🏅'
);
alter table badges enable row level security;
create policy "badges are public" on badges for select using (true);

create table profile_badges (
  profile_id uuid not null references profiles (id) on delete cascade,
  badge_slug text not null references badges (slug) on delete cascade,
  awarded_at timestamptz not null default now(),
  primary key (profile_id, badge_slug)
);
alter table profile_badges enable row level security;
create policy "profile badges are public" on profile_badges for select using (true);

create or replace function award_badge(p_profile uuid, p_slug text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into profile_badges (profile_id, badge_slug) values (p_profile, p_slug) on conflict do nothing;
$$;
revoke all on function award_badge(uuid, text) from public, anon, authenticated;

insert into badges (slug, label, description, icon) values
  ('first_project', 'Premier projet', 'A publié son premier besoin.', '🚀'),
  ('first_collab', 'Première collab', 'A terminé sa première collaboration.', '🤝'),
  ('organizer', 'Organisateur de tournages', 'A mené 3 collaborations à terme.', '🎬'),
  ('reliable', 'Fiable', 'A validé 5 collaborations.', '✅'),
  ('spot_finder', 'Dénicheur de spots', 'A partagé un spot de création.', '📍'),
  ('light_master', 'Maître de la lumière', 'A relevé le défi Golden Hour.', '🌅'),
  ('learner', 'Curieux', 'A terminé 3 guides de l’Academy.', '🎓')
on conflict do nothing;

create table challenges (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  kind text not null default 'quick' check (kind in ('featured', 'quick')),
  title text not null,
  description text,
  level text not null default 'beginner' check (level in ('beginner', 'intermediate', 'pro')),
  reward_xp integer not null default 50,
  badge_slug text references badges (slug),
  cover_url text,
  ends_at timestamptz,
  active boolean not null default true,
  participants_count integer not null default 0,
  created_at timestamptz not null default now()
);
alter table challenges enable row level security;
create policy "challenges are public" on challenges for select using (active);

create table challenge_entries (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references challenges (id) on delete cascade,
  profile_id uuid not null references profiles (id) on delete cascade,
  partner_id uuid references profiles (id) on delete set null,
  video_url text,
  status text not null default 'joined' check (status in ('joined', 'submitted', 'validated', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (challenge_id, profile_id)
);
alter table challenge_entries enable row level security;

create policy "entries visible to owner, partner and admins" on challenge_entries for select
  using (profile_id = auth.uid() or partner_id = auth.uid() or is_admin());
create policy "users join challenges" on challenge_entries for insert
  with check (profile_id = auth.uid() and status = 'joined');
create policy "users submit their own entry" on challenge_entries for update
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid() and status in ('joined', 'submitted'));
create policy "users leave a challenge" on challenge_entries for delete
  using (profile_id = auth.uid() and status in ('joined', 'submitted'));

create or replace function bump_challenge_participants()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update challenges set participants_count = (select count(*) from challenge_entries where challenge_id = coalesce(new.challenge_id, old.challenge_id))
  where id = coalesce(new.challenge_id, old.challenge_id);
  return null;
end;
$$;
create trigger challenge_entries_count after insert or delete on challenge_entries
  for each row execute function bump_challenge_participants();

create or replace function review_challenge_entry(p_entry uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  e challenge_entries;
  c challenges;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  select * into e from challenge_entries where id = p_entry;
  if e.id is null then raise exception 'entry not found'; end if;
  select * into c from challenges where id = e.challenge_id;

  update challenge_entries set status = case when p_approve then 'validated' else 'rejected' end, updated_at = now() where id = p_entry;

  if p_approve then
    perform award_xp(e.profile_id, c.reward_xp, 'challenge', c.id);
    if e.partner_id is not null then perform award_xp(e.partner_id, c.reward_xp, 'challenge', c.id); end if;
    if c.badge_slug is not null then
      perform award_badge(e.profile_id, c.badge_slug);
      if e.partner_id is not null then perform award_badge(e.partner_id, c.badge_slug); end if;
    end if;
  end if;
  perform create_notification(e.profile_id, 'challenge_reviewed',
    case when p_approve then 'Défi validé ! +' || c.reward_xp || ' XP' else 'Défi non validé' end,
    c.title, c.id);
end;
$$;
grant execute on function review_challenge_entry(uuid, boolean) to authenticated;

create table academy_guides (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  summary text,
  body text not null,
  level text not null default 'beginner' check (level in ('beginner', 'intermediate', 'pro')),
  duration_min integer not null default 4,
  category text not null default 'general',
  reward_xp integer not null default 25,
  author_name text not null default 'Équipe CREW',
  cover_url text,
  created_at timestamptz not null default now()
);
alter table academy_guides enable row level security;
create policy "guides are public" on academy_guides for select using (true);

create table guide_completions (
  profile_id uuid not null references profiles (id) on delete cascade,
  guide_id uuid not null references academy_guides (id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (profile_id, guide_id)
);
alter table guide_completions enable row level security;
create policy "users see their own completions" on guide_completions for select using (profile_id = auth.uid());

create or replace function complete_guide(p_guide uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  g academy_guides;
  done_count integer;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into g from academy_guides where id = p_guide;
  if g.id is null then raise exception 'guide not found'; end if;

  insert into guide_completions (profile_id, guide_id) values (auth.uid(), p_guide) on conflict do nothing;
  if not found then return 0; end if;

  perform award_xp(auth.uid(), g.reward_xp, 'guide', p_guide);
  select count(*) into done_count from guide_completions where profile_id = auth.uid();
  if done_count >= 3 then perform award_badge(auth.uid(), 'learner'); end if;
  return g.reward_xp;
end;
$$;
grant execute on function complete_guide(uuid) to authenticated;

create table featured_formats (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  tag text not null,
  aspect text not null default '9:16',
  note text,
  sort integer not null default 0
);
alter table featured_formats enable row level security;
create policy "formats are public" on featured_formats for select using (true);

insert into challenges (slug, kind, title, description, level, reward_xp, badge_slug) values
  ('golden-hour', 'featured', 'Défi Golden Hour', 'Tourne une capsule cinématographique de 15 à 30 s en binôme (cadreur + modèle ou co-créateur) pendant la lumière rasante de fin de journée.', 'beginner', 100, 'light_master'),
  ('metro-transition', 'quick', 'Transition métro sans coupure', 'Whip-pan ou masquage de porte : enchaîne deux lieux sans coupure visible.', 'beginner', 60, null),
  ('plan-sequence-15', 'quick', 'Plan-séquence de 15 secondes', 'Un seul plan, 15 secondes, un déplacement : raconte quelque chose sans montage.', 'intermediate', 40, null),
  ('portrait-son-direct', 'quick', 'Portrait au son direct', 'Un portrait de 20 s avec un son propre pris sur place (micro cravate ou directionnel).', 'beginner', 50, null)
on conflict do nothing;

insert into academy_guides (slug, title, summary, body, level, duration_min, category, reward_xp) values
  ('cadrer-lookbook-smartphone', 'Cadrer un lookbook dynamique au smartphone', 'Les réglages et réflexes pour des plans stables et propres, sans matériel de cinéma.', E'1. Choisis le format dès le départ : vertical 9:16 pour TikTok/Reels, horizontal pour YouTube.\n2. Règle la vidéo en 4K, 30 ou 60 images/s si tu veux ralentir.\n3. Verrouille l’exposition et la mise au point en appuyant longuement sur l’écran : ça évite les variations en plein plan.\n4. Stabilise-toi : coudes collés au corps, pas glissés, ou utilise un stabilisateur.\n5. Tourne en séquences de 5 à 8 secondes et varie les plans : large, moyen, détail.\n6. Fais bouger ton sujet plutôt que la caméra : un déplacement net vaut mieux qu’un panoramique tremblé.', 'beginner', 4, 'smartphone', 25),
  ('eviter-bruit-basse-lumiere', 'Éviter le bruit en basse lumière', 'Pourquoi sous-exposer puis relever donne du grain, et quoi faire à la place.', E'Le bruit apparaît surtout dans les ombres quand on sous-expose puis qu’on relève au montage.\n\n• Expose correctement dès la prise de vue.\n• Reste proche de l’ISO de base de ta caméra autant que possible.\n• Ajoute de la lumière (lampe LED, fenêtre, enseigne) plutôt que de monter l’ISO.\n• Place ton sujet près d’une source de lumière douce.\n• Vérifie l’image sur un écran réel, pas seulement sur le moniteur de la caméra.', 'intermediate', 3, 'camera', 35),
  ('transition-whip-pan', 'Whip-pan et masquage de porte', 'Deux transitions simples pour enchaîner deux plans sans coupure visible.', E'Whip-pan : à la fin du plan A, pivote très vite vers un côté (flou de bougé). Commence le plan B par le même mouvement rapide, depuis le même côté. Au montage, superpose les deux flous.\n\nMasquage : termine le plan A en passant derrière un obstacle qui remplit l’écran (porte, passant, mur). Commence le plan B depuis un obstacle similaire.\n\nAstuce : garde la même vitesse et la même direction des deux côtés.', 'beginner', 5, 'montage', 25),
  ('son-propre-tournage', 'Prendre un son propre en tournage', 'Micro cravate, vent, distance : l’essentiel pour une voix claire.', E'• Le son compte autant que l’image : un micro proche de la bouche vaut mieux que le micro de la caméra.\n• Cache le micro cravate sous un vêtement, à 15-20 cm de la bouche, sans frottement.\n• Dehors, protège le micro du vent avec une bonnette.\n• Écoute avec un casque avant de lancer la prise.\n• Enregistre 10 secondes de silence du lieu : utile au montage pour nettoyer le bruit.', 'beginner', 4, 'son', 25),
  ('planifier-golden-hour', 'Planifier un tournage en golden hour', 'La lumière rasante dure peu de temps : comment s’organiser.', E'• Vérifie l’heure du coucher du soleil la veille (appli météo ou calendrier solaire).\n• La meilleure lumière se situe dans l’heure qui précède le coucher : prévois d’arriver 30 minutes avant.\n• Repère le lieu à l’avance et l’orientation du soleil.\n• Prépare un plan A (soleil dégagé) et un plan B (ciel couvert, lumière douce).\n• Commence par les plans les plus importants : la lumière change vite.', 'beginner', 4, 'lumiere', 25),
  ('co-credits-droits', 'Co-crédits et droits : s’entendre avant de tourner', 'Les trois points à clarifier avant de lancer la caméra.', E'1. Qui publie quoi, et où ? Mets-toi d’accord sur les plateformes et le calendrier.\n2. Comment sont crédités les participants ? Chaque personne présente à l’image ou à la création est nommée.\n3. Que se passe-t-il pour les rushes ? Précise qui les reçoit, sous quel délai et pour quel usage.\n\nPour un projet rémunéré ou commercial, passe par un devis écrit : CREW propose cet outil aux profils PRO vérifiés.', 'beginner', 3, 'droits', 25)
on conflict do nothing;

insert into featured_formats (title, tag, aspect, note, sort) values
  ('Capsule micro-trottoir mode', 'TikTok & Reels', '9:16', 'Accroche franche dans les 2 premières secondes.', 1),
  ('Lookbook vintage étalonné', 'Rythme lent', '16:9', 'Ambiance cinématographique, grain 35mm.', 2),
  ('Transition en un plan', 'Whip-pan', '9:16', 'Deux lieux, zéro coupure visible.', 3),
  ('Portrait au son direct', 'Interview courte', '4:5', 'Voix claire, lumière naturelle.', 4)
on conflict do nothing;

-- ===== 0029 =====
-- Creation spots: places recommended for shooting content, with practical info.

create table spots (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  ambiance text,
  zone text,
  address text,
  latitude double precision not null,
  longitude double precision not null,
  best_light text,
  crowd text check (crowd in ('calm', 'moderate', 'busy')),
  transit text,
  cover_url text,
  is_official boolean not null default false,
  created_by uuid references profiles (id) on delete set null,
  avg_rating numeric(3, 2),
  review_count integer not null default 0,
  created_at timestamptz not null default now()
);
create index spots_geo_idx on spots (latitude, longitude);
alter table spots enable row level security;

create policy "spots are public" on spots for select using (true);
create policy "members share spots" on spots for insert
  with check (created_by = auth.uid() and is_official = false);
create policy "owners edit their spots" on spots for update
  using (created_by = auth.uid()) with check (created_by = auth.uid() and is_official = false);
create policy "owners delete their spots" on spots for delete using (created_by = auth.uid());

create table spot_photos (
  id uuid primary key default gen_random_uuid(),
  spot_id uuid not null references spots (id) on delete cascade,
  url text not null,
  caption text,
  created_by uuid references profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table spot_photos enable row level security;
create policy "spot photos are public" on spot_photos for select using (true);
create policy "members add photos" on spot_photos for insert with check (created_by = auth.uid());
create policy "owners delete their photos" on spot_photos for delete using (created_by = auth.uid());

create table spot_reviews (
  id uuid primary key default gen_random_uuid(),
  spot_id uuid not null references spots (id) on delete cascade,
  reviewer_id uuid not null references profiles (id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  unique (spot_id, reviewer_id)
);
alter table spot_reviews enable row level security;
create policy "spot reviews are public" on spot_reviews for select using (true);
-- One cannot rate the spot one shared (it would inflate its own rating).
create policy "members review spots" on spot_reviews for insert
  with check (reviewer_id = auth.uid()
    and not exists (select 1 from spots s where s.id = spot_id and s.created_by = auth.uid()));
create policy "members edit their review" on spot_reviews for update using (reviewer_id = auth.uid()) with check (reviewer_id = auth.uid());

create or replace function refresh_spot_rating()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare sid uuid := coalesce(new.spot_id, old.spot_id);
begin
  update spots set
    avg_rating = (select round(avg(rating)::numeric, 2) from spot_reviews where spot_id = sid),
    review_count = (select count(*) from spot_reviews where spot_id = sid)
  where id = sid;
  return null;
end;
$$;
create trigger spot_reviews_rating after insert or update or delete on spot_reviews
  for each row execute function refresh_spot_rating();

-- Sharing a spot earns XP and the "dénicheur" badge (server-side only).
create or replace function reward_spot_share()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.created_by is not null and not new.is_official then
    perform award_xp(new.created_by, 30, 'spot_shared', new.id);
    perform award_badge(new.created_by, 'spot_finder');
  end if;
  return new;
end;
$$;
create trigger spots_reward after insert on spots for each row execute function reward_spot_share();

create table spot_alerts (
  profile_id uuid not null references profiles (id) on delete cascade,
  spot_id uuid not null references spots (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, spot_id)
);
alter table spot_alerts enable row level security;
create policy "users manage their spot alerts" on spot_alerts for all
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());

-- Projects can be planned at a spot.
alter table collaborations add column if not exists spot_id uuid references spots (id) on delete set null;

-- Favorites can now point at a spot as well.
alter table favorites add column favorited_spot_id uuid references spots (id) on delete cascade;
alter table favorites drop constraint if exists favorites_check;
alter table favorites add constraint favorites_one_target check (
  (case when favorited_profile_id is not null then 1 else 0 end)
  + (case when favorited_collaboration_id is not null then 1 else 0 end)
  + (case when favorited_spot_id is not null then 1 else 0 end) = 1
);
alter table favorites add constraint favorites_owner_spot_unique unique (owner_id, favorited_spot_id);

-- Spots near a point, with the number of open/matched projects planned there.
create or replace function nearby_spots(
  p_lat double precision,
  p_lng double precision,
  p_radius_km double precision default 15
)
returns table (
  id uuid, name text, description text, ambiance text, zone text, address text,
  latitude double precision, longitude double precision, best_light text, crowd text, transit text,
  cover_url text, is_official boolean, avg_rating numeric, review_count integer,
  distance_km double precision, active_projects integer
)
language sql
stable
as $$
  select
    s.id, s.name, s.description, s.ambiance, s.zone, s.address, s.latitude, s.longitude, s.best_light, s.crowd, s.transit,
    s.cover_url, s.is_official, s.avg_rating, s.review_count,
    st_distance(st_setsrid(st_makepoint(s.longitude, s.latitude), 4326)::geography, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography) / 1000.0,
    (select count(*)::int from collaborations c where c.spot_id = s.id and c.status in ('open', 'matched'))
  from spots s
  where st_dwithin(st_setsrid(st_makepoint(s.longitude, s.latitude), 4326)::geography, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, p_radius_km * 1000)
  order by 16 asc
  limit 60;
$$;
grant execute on function nearby_spots(double precision, double precision, double precision) to authenticated;

-- Official recommendations (public places that suit content shooting). No ratings are
-- seeded: those come from real members.
insert into spots (name, description, ambiance, zone, address, latitude, longitude, best_light, crowd, transit, is_official) values
  ('Canal Saint-Martin — Passerelle des Douanes', 'Passerelles en fonte, quais calmes et reflets sur l’eau.', 'Urbain & reflets d’eau', 'Paris 10e', 'Quai de Valmy, 75010 Paris', 48.87150, 2.36420, 'Fin d’après-midi (golden hour)', 'moderate', 'Métro Jacques Bonsergent (ligne 5)', true),
  ('Place des Vosges', 'Arcades en brique, symétrie et lumière douce.', 'Classique & symétrique', 'Paris 4e', 'Place des Vosges, 75004 Paris', 48.85560, 2.36570, 'Matin et fin d’après-midi', 'moderate', 'Métro Chemin Vert (ligne 8) ou Saint-Paul (ligne 1)', true),
  ('Passerelle des Arts', 'Vue sur la Seine et l’Île de la Cité.', 'Romantique & fluvial', 'Paris 1er / 6e', 'Pont des Arts, 75006 Paris', 48.85830, 2.33750, 'Coucher de soleil', 'busy', 'Métro Pont Neuf (ligne 7)', true),
  ('Parc des Buttes-Chaumont', 'Falaises, lac et ponts suspendus : beaucoup de décors en un lieu.', 'Nature urbaine', 'Paris 19e', 'Rue Manin, 75019 Paris', 48.88090, 2.38300, 'Matin et golden hour', 'moderate', 'Métro Buttes Chaumont (ligne 7bis)', true),
  ('Esplanade du Trocadéro', 'Perspective sur la tour Eiffel, très fréquentée.', 'Iconique', 'Paris 16e', 'Place du Trocadéro, 75016 Paris', 48.86160, 2.28930, 'Lever du soleil (moins de monde)', 'busy', 'Métro Trocadéro (lignes 6 et 9)', true),
  ('Vieux-Port de Marseille', 'Quais animés, bateaux et ombrière miroir.', 'Port & mouvement', 'Marseille 1er', 'Quai du Port, 13002 Marseille', 43.29510, 5.37400, 'Matin et golden hour', 'busy', 'Métro Vieux-Port (ligne 1)', true),
  ('MuCEM et passerelle du J4', 'Architecture contemporaine face à la mer.', 'Contemporain & mer', 'Marseille 2e', 'Esplanade du J4, 13002 Marseille', 43.29670, 5.36110, 'Fin d’après-midi', 'moderate', 'Métro Joliette (ligne 2)', true),
  ('Vallon des Auffes', 'Petit port de pêcheurs sous le pont de la Corniche.', 'Authentique & pastel', 'Marseille 7e', 'Vallon des Auffes, 13007 Marseille', 43.28730, 5.35320, 'Golden hour', 'moderate', null, true)
on conflict do nothing;

-- ===== 0030 =====
-- Projects (collaborations) become a full lifecycle: draft -> open (applications) ->
-- matched (confirmed team, logistics) -> completed (validation, XP, portfolio).

alter table collaborations
  add column if not exists content_format text,
  add column if not exists mood text,
  add column if not exists team_size integer not null default 1 check (team_size between 1 and 20),
  add column if not exists roles_needed text[] not null default '{}',
  add column if not exists experience_level text check (experience_level in ('beginner', 'intermediate', 'pro')),
  add column if not exists equipment_notes text,
  add column if not exists equipment_tags text[] not null default '{}',
  add column if not exists date_option text check (date_option in ('tomorrow', 'weekend', 'custom')),
  add column if not exists light_slot text check (light_slot in ('morning', 'afternoon', 'golden_hour')),
  add column if not exists duration_minutes integer,
  add column if not exists session_format text not null default 'onsite' check (session_format in ('onsite', 'travel', 'remote')),
  add column if not exists cover_url text,
  add column if not exists accepted_count integer not null default 0,
  add column if not exists published_at timestamptz;

update collaborations set published_at = created_at where published_at is null;

drop policy if exists "collaborations are publicly readable" on collaborations;
create policy "collaborations are visible unless draft or blocked"
  on collaborations for select
  using (creator_id = auth.uid() or (status <> 'draft' and not is_blocked_either_way(creator_id)));

create or replace function is_collab_member(p_collab uuid, p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from collaborations c where c.id = p_collab and c.creator_id = p_uid)
      or exists (select 1 from applications a where a.collaboration_id = p_collab and a.applicant_id = p_uid and a.status = 'accepted');
$$;
grant execute on function is_collab_member(uuid, uuid) to authenticated;

-- Paid projects need a verified account (Super Créateur or PRO): protects talents from
-- unpaid work disguised as paid offers, and from fake paid offers.
create or replace function enforce_paid_requires_verification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.collaboration_type = 'paid' and new.status <> 'draft'
     and (tg_op = 'INSERT' or old.status = 'draft' or old.collaboration_type is distinct from new.collaboration_type)
     and coalesce((select verification_level from profiles where id = new.creator_id), 'none') = 'none' then
    raise exception 'paid_requires_verification';
  end if;
  return new;
end;
$$;
drop trigger if exists collaborations_paid_guard on collaborations;
create trigger collaborations_paid_guard before insert or update on collaborations
  for each row execute function enforce_paid_requires_verification();

-- Publishing rewards the host and alerts people following the spot.
create or replace function on_collaboration_published()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare r record;
begin
  if new.status = 'open' and (tg_op = 'INSERT' or old.status = 'draft') then
    new.published_at := coalesce(new.published_at, now());
  end if;
  return new;
end;
$$;
drop trigger if exists collaborations_before_publish on collaborations;
create trigger collaborations_before_publish before insert or update on collaborations
  for each row execute function on_collaboration_published();

create or replace function after_collaboration_published()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare r record;
begin
  if new.status = 'open' and (tg_op = 'INSERT' or old.status = 'draft') then
    perform award_xp(new.creator_id, 50, 'publish_project', new.id);
    perform award_badge(new.creator_id, 'first_project');
    if new.spot_id is not null then
      for r in select profile_id from spot_alerts where spot_id = new.spot_id and profile_id <> new.creator_id loop
        perform create_notification(r.profile_id, 'spot_new_need', 'Nouveau besoin sur un spot suivi', new.title, new.id);
      end loop;
    end if;
  end if;
  return null;
end;
$$;
drop trigger if exists collaborations_after_publish on collaborations;
create trigger collaborations_after_publish after insert or update on collaborations
  for each row execute function after_collaboration_published();

-- Applications: role, gear, showcased work, availability certification.
alter table applications
  add column if not exists role text,
  add column if not exists equipment text[] not null default '{}',
  add column if not exists showcase_item_ids uuid[] not null default '{}',
  add column if not exists availability_certified boolean not null default false;

create policy "team members see accepted teammates"
  on applications for select
  using (status = 'accepted' and is_collab_member(collaboration_id));

create policy "applicants can withdraw a pending application"
  on applications for delete
  using (applicant_id = auth.uid() and status = 'pending');

create or replace function guard_team_capacity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare c collaborations;
begin
  if new.status = 'accepted' and old.status is distinct from 'accepted' then
    select * into c from collaborations where id = new.collaboration_id;
    if c.accepted_count >= c.team_size then raise exception 'team_full'; end if;
  end if;
  return new;
end;
$$;
drop trigger if exists applications_capacity on applications;
create trigger applications_capacity before update on applications
  for each row execute function guard_team_capacity();

create or replace function sync_collab_team()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cid uuid := coalesce(new.collaboration_id, old.collaboration_id);
  n integer;
  c collaborations;
begin
  select count(*) into n from applications where collaboration_id = cid and status = 'accepted';
  update collaborations set accepted_count = n where id = cid returning * into c;
  if c.status = 'open' and n >= c.team_size then
    update collaborations set status = 'matched' where id = cid;
  end if;
  return null;
end;
$$;
drop trigger if exists applications_sync_team on applications;
create trigger applications_sync_team after insert or update or delete on applications
  for each row execute function sync_collab_team();

-- ---------------------------------------------------------------- messaging upgrades
alter table conversations
  add column if not exists collaboration_id uuid unique references collaborations (id) on delete cascade,
  add column if not exists title text;

alter table conversation_members add column if not exists last_read_at timestamptz not null default now();

alter table messages
  add column if not exists kind text not null default 'text' check (kind in ('text', 'system', 'meeting', 'invite')),
  add column if not exists meta jsonb,
  add column if not exists attachment_url text,
  add column if not exists attachment_type text check (attachment_type in ('image', 'video', 'file'));

create policy "members update their own membership"
  on conversation_members for update
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());

-- Clients can only write plain text / invites; system and meeting cards come from the server.
create or replace function guard_message_kind()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon') and new.kind in ('system', 'meeting') then
    raise exception 'reserved message kind';
  end if;
  return new;
end;
$$;
drop trigger if exists messages_guard_kind on messages;
create trigger messages_guard_kind before insert on messages for each row execute function guard_message_kind();

create or replace function ensure_project_conversation(p_collab uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  cid uuid;
  host uuid;
  t text;
begin
  select creator_id, title into host, t from collaborations where id = p_collab;
  select id into cid from conversations where collaboration_id = p_collab;
  if cid is null then
    insert into conversations (collaboration_id, title) values (p_collab, t) returning id into cid;
    insert into conversation_members (conversation_id, profile_id) values (cid, host);
  end if;
  return cid;
end;
$$;
revoke all on function ensure_project_conversation(uuid) from public, anon, authenticated;

create or replace function on_application_accepted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cid uuid;
  nm text;
  host uuid;
begin
  if new.status = 'accepted' and (tg_op = 'INSERT' or old.status is distinct from 'accepted') then
    cid := ensure_project_conversation(new.collaboration_id);
    select creator_id into host from collaborations where id = new.collaboration_id;
    insert into conversation_members (conversation_id, profile_id) values (cid, new.applicant_id) on conflict do nothing;
    select full_name into nm from profiles where id = new.applicant_id;
    insert into messages (conversation_id, sender_id, content, kind)
    values (cid, host, coalesce(nm, 'Un créateur') || ' a rejoint l''équipe de tournage.', 'system');
  end if;
  return new;
end;
$$;
drop trigger if exists applications_accepted on applications;
create trigger applications_accepted after insert or update on applications
  for each row execute function on_application_accepted();

-- 1:1 conversations only: project group chats must never be reused as a DM.
create or replace function start_conversation(other_profile_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_id uuid;
  new_id uuid;
begin
  if other_profile_id = auth.uid() then
    raise exception 'cannot start a conversation with yourself';
  end if;

  if exists (
    select 1 from user_blocks
    where (blocker_id = auth.uid() and blocked_id = other_profile_id)
       or (blocker_id = other_profile_id and blocked_id = auth.uid())
  ) then
    raise exception 'cannot start a conversation with a blocked user';
  end if;

  select cm1.conversation_id into existing_id
  from conversation_members cm1
  join conversation_members cm2 on cm2.conversation_id = cm1.conversation_id
  join conversations c on c.id = cm1.conversation_id and c.collaboration_id is null
  where cm1.profile_id = auth.uid() and cm2.profile_id = other_profile_id
  limit 1;

  if existing_id is not null then
    return existing_id;
  end if;

  insert into conversations default values returning id into new_id;
  insert into conversation_members (conversation_id, profile_id) values (new_id, auth.uid()), (new_id, other_profile_id);
  return new_id;
end;
$$;

drop function if exists list_conversations();
create or replace function list_conversations()
returns table (
  conversation_id uuid,
  collaboration_id uuid,
  title text,
  other_profile_id uuid,
  other_full_name text,
  other_username text,
  other_avatar_url text,
  member_count integer,
  last_message text,
  last_message_kind text,
  last_message_at timestamptz,
  unread_count integer
)
language sql
stable
as $$
  select
    cm.conversation_id,
    c.collaboration_id,
    c.title,
    other.id,
    other.full_name,
    other.username,
    other.avatar_url,
    (select count(*)::int from conversation_members x where x.conversation_id = cm.conversation_id),
    lm.content,
    lm.kind,
    lm.created_at,
    (select count(*)::int from messages m
       where m.conversation_id = cm.conversation_id and m.sender_id <> auth.uid() and m.created_at > cm.last_read_at)
  from conversation_members cm
  join conversations c on c.id = cm.conversation_id
  left join lateral (
    select p.* from conversation_members ocm join profiles p on p.id = ocm.profile_id
    where ocm.conversation_id = cm.conversation_id and ocm.profile_id <> cm.profile_id and c.collaboration_id is null
    limit 1
  ) other on true
  left join lateral (
    select content, kind, created_at from messages m
    where m.conversation_id = cm.conversation_id
    order by created_at desc limit 1
  ) lm on true
  where cm.profile_id = auth.uid()
  order by coalesce(lm.created_at, cm.joined_at) desc;
$$;
grant execute on function list_conversations() to authenticated;

create or replace function mark_conversation_read(p_conv uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update conversation_members set last_read_at = now() where conversation_id = p_conv and profile_id = auth.uid();
$$;
grant execute on function mark_conversation_read(uuid) to authenticated;

-- ---------------------------------------------------------------- logistics
create table collaboration_logistics (
  collaboration_id uuid primary key references collaborations (id) on delete cascade,
  meeting_name text,
  address text not null,
  latitude double precision,
  longitude double precision,
  transit_note text,
  meeting_at timestamptz,
  schedule jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table collaboration_logistics enable row level security;

-- The exact address is only readable by the host and the accepted team.
create policy "team reads logistics" on collaboration_logistics for select using (is_collab_member(collaboration_id));
create policy "host writes logistics" on collaboration_logistics for insert
  with check (exists (select 1 from collaborations c where c.id = collaboration_id and c.creator_id = auth.uid()));
create policy "host updates logistics" on collaboration_logistics for update
  using (exists (select 1 from collaborations c where c.id = collaboration_id and c.creator_id = auth.uid()));

create table collaboration_tasks (
  id uuid primary key default gen_random_uuid(),
  collaboration_id uuid not null references collaborations (id) on delete cascade,
  assignee_id uuid references profiles (id) on delete set null,
  equipment text not null,
  note text,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
alter table collaboration_tasks enable row level security;
create policy "team reads tasks" on collaboration_tasks for select using (is_collab_member(collaboration_id));
create policy "host manages tasks" on collaboration_tasks for all
  using (exists (select 1 from collaborations c where c.id = collaboration_id and c.creator_id = auth.uid()))
  with check (exists (select 1 from collaborations c where c.id = collaboration_id and c.creator_id = auth.uid()));
create policy "assignee ticks their task" on collaboration_tasks for update
  using (assignee_id = auth.uid()) with check (assignee_id = auth.uid());

-- Saving a meeting point posts a "Rendez-vous fixé" card in the project chat.
create or replace function post_meeting_card()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cid uuid;
  host uuid;
begin
  if tg_op = 'UPDATE' and old.meeting_at is not distinct from new.meeting_at and old.address is not distinct from new.address then
    return new;
  end if;
  select creator_id into host from collaborations where id = new.collaboration_id;
  cid := ensure_project_conversation(new.collaboration_id);
  insert into messages (conversation_id, sender_id, content, kind, meta)
  values (cid, host, 'Rendez-vous fixé', 'meeting', jsonb_build_object(
    'meeting_at', new.meeting_at, 'address', new.address, 'name', new.meeting_name,
    'latitude', new.latitude, 'longitude', new.longitude));
  return new;
end;
$$;
drop trigger if exists logistics_meeting_card on collaboration_logistics;
create trigger logistics_meeting_card after insert or update on collaboration_logistics
  for each row execute function post_meeting_card();

-- ---------------------------------------------------------------- completion
create table collaboration_completions (
  collaboration_id uuid not null references collaborations (id) on delete cascade,
  profile_id uuid not null references profiles (id) on delete cascade,
  validated_at timestamptz not null default now(),
  primary key (collaboration_id, profile_id)
);
alter table collaboration_completions enable row level security;
create policy "team sees completions" on collaboration_completions for select using (is_collab_member(collaboration_id));

create or replace function validate_collaboration(p_collab uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c collaborations;
  total integer;
  validated integer;
  m record;
  hosted integer;
  done_count integer;
begin
  if auth.uid() is null or not is_collab_member(p_collab) then raise exception 'not a member'; end if;
  select * into c from collaborations where id = p_collab;
  if c.status not in ('open', 'matched', 'completed') or c.accepted_count < 1 then raise exception 'not_ready'; end if;

  insert into collaboration_completions (collaboration_id, profile_id) values (p_collab, auth.uid()) on conflict do nothing;

  total := 1 + c.accepted_count;
  select count(*) into validated from collaboration_completions where collaboration_id = p_collab;

  if validated >= total and c.status <> 'completed' then
    update collaborations set status = 'completed' where id = p_collab;
    for m in
      select c.creator_id as pid
      union
      select applicant_id from applications where collaboration_id = p_collab and status = 'accepted'
    loop
      perform award_xp(m.pid, 50, 'collab_completed', p_collab);
      perform award_badge(m.pid, 'first_collab');
      select count(*) into done_count from collaboration_completions cc join collaborations c2 on c2.id = cc.collaboration_id
        where cc.profile_id = m.pid and c2.status = 'completed';
      if done_count >= 5 then perform award_badge(m.pid, 'reliable'); end if;
      perform create_notification(m.pid, 'collab_completed', 'Projet terminé — +50 XP', c.title, p_collab);
    end loop;
    select count(*) into hosted from collaborations where creator_id = c.creator_id and status = 'completed';
    if hosted >= 3 then perform award_badge(c.creator_id, 'organizer'); end if;
  end if;

  return jsonb_build_object('validated', validated, 'total', total, 'completed', validated >= total);
end;
$$;
grant execute on function validate_collaboration(uuid) to authenticated;

-- Host can lock the team before it is full.
create or replace function confirm_team(p_collab uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update collaborations set status = 'matched'
  where id = p_collab and creator_id = auth.uid() and status = 'open' and accepted_count >= 1;
  if not found then raise exception 'cannot confirm team'; end if;
end;
$$;
grant execute on function confirm_team(uuid) to authenticated;

-- ---------------------------------------------------------------- portfolio for everyone
alter table portfolio_items alter column professional_profile_id drop not null;
alter table portfolio_items
  add column if not exists profile_id uuid references profiles (id) on delete cascade,
  add column if not exists collaboration_id uuid references collaborations (id) on delete set null,
  add column if not exists visibility text not null default 'public' check (visibility in ('public', 'crew', 'private')),
  add column if not exists thumbnail_url text,
  add column if not exists duration_seconds integer,
  add column if not exists description text;

update portfolio_items pi set profile_id = pp.profile_id
from professional_profiles pp where pp.id = pi.professional_profile_id and pi.profile_id is null;
alter table portfolio_items alter column profile_id set not null;
create index if not exists portfolio_items_profile_idx on portfolio_items (profile_id, created_at desc);

do $$
declare r record;
begin
  for r in select policyname from pg_policies where tablename = 'portfolio_items' and schemaname = 'public' loop
    execute format('drop policy %I on portfolio_items', r.policyname);
  end loop;
end $$;

create policy "portfolio visibility" on portfolio_items for select
  using (visibility = 'public' or profile_id = auth.uid() or (visibility = 'crew' and auth.uid() is not null));
create policy "owners add portfolio items" on portfolio_items for insert with check (profile_id = auth.uid());
create policy "owners edit portfolio items" on portfolio_items for update using (profile_id = auth.uid()) with check (profile_id = auth.uid());
create policy "owners delete portfolio items" on portfolio_items for delete using (profile_id = auth.uid());

create table portfolio_credits (
  item_id uuid not null references portfolio_items (id) on delete cascade,
  profile_id uuid not null references profiles (id) on delete cascade,
  role text,
  primary key (item_id, profile_id)
);
alter table portfolio_credits enable row level security;
create policy "credits are public" on portfolio_credits for select using (true);
create policy "owners credit teammates" on portfolio_credits for insert
  with check (exists (select 1 from portfolio_items pi where pi.id = item_id and pi.profile_id = auth.uid()));
create policy "owners remove credits" on portfolio_credits for delete
  using (exists (select 1 from portfolio_items pi where pi.id = item_id and pi.profile_id = auth.uid()));

-- ===== 0031 =====
-- Verification (Super Créateur / PRO), quotes (devis), richer reports and account controls.

-- SIRET check digit (Luhn), run server-side so the client can't skip it.
create or replace function valid_siret(s text)
returns boolean
language plpgsql
immutable
as $$
declare
  total integer := 0;
  d integer;
  i integer;
begin
  if s is null or s !~ '^[0-9]{14}$' then return false; end if;
  for i in 1..14 loop
    d := substr(s, i, 1)::int;
    if i % 2 = 1 then
      d := d * 2;
      if d > 9 then d := d - 9; end if;
    end if;
    total := total + d;
  end loop;
  return total % 10 = 0;
end;
$$;

create table verification_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles (id) on delete cascade,
  kind text not null check (kind in ('super_creator', 'pro')),
  siret text,
  company_name text,
  document_path text,
  notes text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewer_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check (kind <> 'pro' or valid_siret(siret))
);
create index verification_requests_status_idx on verification_requests (status, created_at);
alter table verification_requests enable row level security;

create policy "owners and admins read verification requests" on verification_requests for select
  using (profile_id = auth.uid() or is_admin());
create policy "owners submit verification requests" on verification_requests for insert
  with check (profile_id = auth.uid() and status = 'pending' and reviewer_note is null);

create or replace function review_verification(p_id uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r verification_requests;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  select * into r from verification_requests where id = p_id;
  if r.id is null then raise exception 'request not found'; end if;

  update verification_requests set status = case when p_approve then 'approved' else 'rejected' end,
    reviewer_note = p_note, reviewed_at = now() where id = p_id;

  if p_approve then
    if r.kind = 'pro' then
      update profiles set verification_level = 'pro' where id = r.profile_id;
      update professional_profiles set siret = r.siret, company_name = coalesce(r.company_name, company_name) where profile_id = r.profile_id;
    else
      update profiles set verification_level = 'super_creator' where id = r.profile_id and verification_level = 'none';
      update social_accounts set verified = true, source = 'manual' where profile_id = r.profile_id;
    end if;
  end if;

  perform create_notification(r.profile_id, 'verification_reviewed',
    case when p_approve then 'Vérification acceptée ✓' else 'Vérification refusée' end,
    coalesce(p_note, case when r.kind = 'pro' then 'Demande PRO' else 'Demande Super Créateur' end), r.id);
end;
$$;
grant execute on function review_verification(uuid, boolean, text) to authenticated;

-- Private documents (SIRET proof, report evidence): owner + admins only.
insert into storage.buckets (id, name, public) values ('private-docs', 'private-docs', false) on conflict (id) do nothing;
create policy "owners upload private docs" on storage.objects for insert
  with check (bucket_id = 'private-docs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owners and admins read private docs" on storage.objects for select
  using (bucket_id = 'private-docs' and ((storage.foldername(name))[1] = auth.uid()::text or is_admin()));
create policy "owners delete private docs" on storage.objects for delete
  using (bucket_id = 'private-docs' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------- quotes
create table quotes (
  id uuid primary key default gen_random_uuid(),
  professional_profile_id uuid not null references professional_profiles (id) on delete cascade,
  client_id uuid not null references profiles (id) on delete cascade,
  service_id uuid references services (id) on delete set null,
  title text not null,
  description text,
  period_start date,
  period_end date,
  delivery_format text,
  budget_amount numeric(10, 2),
  status text not null default 'requested' check (status in ('requested', 'quoted', 'accepted', 'declined', 'cancelled')),
  quoted_amount numeric(10, 2),
  quote_note text,
  valid_until date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index quotes_pro_idx on quotes (professional_profile_id, status);
create index quotes_client_idx on quotes (client_id, status);
alter table quotes enable row level security;

create policy "client and pro read their quotes" on quotes for select
  using (client_id = auth.uid() or exists (select 1 from professional_profiles pp where pp.id = professional_profile_id and pp.profile_id = auth.uid()));
create policy "clients request quotes" on quotes for insert
  with check (client_id = auth.uid() and status = 'requested' and quoted_amount is null
    and not exists (select 1 from professional_profiles pp where pp.id = professional_profile_id and pp.profile_id = auth.uid()));

create or replace function send_quote(p_quote uuid, p_amount numeric, p_note text, p_valid_until date)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update quotes q set status = 'quoted', quoted_amount = p_amount, quote_note = p_note, valid_until = p_valid_until, updated_at = now()
  where q.id = p_quote and q.status = 'requested'
    and exists (select 1 from professional_profiles pp where pp.id = q.professional_profile_id and pp.profile_id = auth.uid());
  if not found then raise exception 'cannot send quote'; end if;
end;
$$;
grant execute on function send_quote(uuid, numeric, text, date) to authenticated;

-- action: 'decline' (pro), 'accept' | 'refuse' (client, on a quoted offer), 'cancel' (client, while requested)
create or replace function respond_quote(p_quote uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  q quotes;
  is_pro boolean;
begin
  select * into q from quotes where id = p_quote;
  if q.id is null then raise exception 'quote not found'; end if;
  is_pro := exists (select 1 from professional_profiles pp where pp.id = q.professional_profile_id and pp.profile_id = auth.uid());

  if p_action = 'decline' and is_pro and q.status = 'requested' then
    update quotes set status = 'declined', updated_at = now() where id = p_quote;
  elsif p_action = 'accept' and q.client_id = auth.uid() and q.status = 'quoted' then
    update quotes set status = 'accepted', updated_at = now() where id = p_quote;
  elsif p_action = 'refuse' and q.client_id = auth.uid() and q.status = 'quoted' then
    update quotes set status = 'declined', updated_at = now() where id = p_quote;
  elsif p_action = 'cancel' and q.client_id = auth.uid() and q.status = 'requested' then
    update quotes set status = 'cancelled', updated_at = now() where id = p_quote;
  else
    raise exception 'action not allowed';
  end if;
end;
$$;
grant execute on function respond_quote(uuid, text) to authenticated;

create or replace function notify_quote_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  pro_profile uuid;
begin
  select profile_id into pro_profile from professional_profiles where id = new.professional_profile_id;
  if tg_op = 'INSERT' then
    perform create_notification(pro_profile, 'quote_requested', 'Nouvelle demande de devis', new.title, new.id);
  elsif old.status is distinct from new.status then
    if new.status = 'quoted' then
      perform create_notification(new.client_id, 'quote_sent', 'Tu as reçu un devis', new.title, new.id);
    elsif new.status = 'declined' then
      perform create_notification(case when auth.uid() = new.client_id then pro_profile else new.client_id end,
        'quote_status_changed', 'Devis refusé', new.title, new.id);
    elsif new.status = 'accepted' then
      perform create_notification(pro_profile, 'quote_status_changed', 'Devis accepté ✓', new.title, new.id);
    end if;
  end if;
  return null;
end;
$$;
create trigger quotes_notify after insert or update on quotes for each row execute function notify_quote_changes();

create trigger quotes_set_updated_at before update on quotes for each row execute function set_updated_at();

-- ---------------------------------------------------------------- reports
create sequence if not exists report_ref_seq start 1000;

alter table reports
  add column if not exists category text,
  add column if not exists collaboration_id uuid references collaborations (id) on delete set null,
  add column if not exists evidence_paths text[] not null default '{}',
  add column if not exists status text not null default 'pending' check (status in ('pending', 'reviewing', 'resolved', 'dismissed')),
  add column if not exists ref_code text not null default ('CRW-' || nextval('report_ref_seq')),
  add column if not exists resolution_note text,
  add column if not exists reviewed_at timestamptz;

create or replace function resolve_report(p_id uuid, p_status text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if p_status not in ('reviewing', 'resolved', 'dismissed') then raise exception 'bad status'; end if;
  update reports set status = p_status, resolution_note = p_note, reviewed_at = now() where id = p_id;
end;
$$;
grant execute on function resolve_report(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------- account controls (RGPD)
create or replace function export_my_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not authenticated'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) - 'expo_push_token' from profiles p where p.id = uid),
    'creator_profile', (select to_jsonb(c) from creator_profiles c where c.profile_id = uid),
    'professional_profile', (select to_jsonb(pp) from professional_profiles pp where pp.profile_id = uid),
    'services', (select coalesce(jsonb_agg(to_jsonb(s)), '[]') from services s join professional_profiles pp on pp.id = s.professional_profile_id where pp.profile_id = uid),
    'social_accounts', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from social_accounts x where x.profile_id = uid),
    'bookings', (select coalesce(jsonb_agg(to_jsonb(b)), '[]') from bookings b where b.client_id = uid or b.professional_profile_id in (select id from professional_profiles where profile_id = uid)),
    'quotes', (select coalesce(jsonb_agg(to_jsonb(q)), '[]') from quotes q where q.client_id = uid or q.professional_profile_id in (select id from professional_profiles where profile_id = uid)),
    'collaborations', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from collaborations c where c.creator_id = uid),
    'applications', (select coalesce(jsonb_agg(to_jsonb(a)), '[]') from applications a where a.applicant_id = uid),
    'messages_sent', (select coalesce(jsonb_agg(to_jsonb(m)), '[]') from messages m where m.sender_id = uid),
    'portfolio', (select coalesce(jsonb_agg(to_jsonb(pi)), '[]') from portfolio_items pi where pi.profile_id = uid),
    'reviews_written', (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from reviews r where r.reviewer_id = uid),
    'favorites', (select coalesce(jsonb_agg(to_jsonb(f)), '[]') from favorites f where f.owner_id = uid),
    'xp_events', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from xp_events x where x.profile_id = uid),
    'notifications', (select coalesce(jsonb_agg(to_jsonb(n)), '[]') from notifications n where n.recipient_id = uid)
  );
end;
$$;
grant execute on function export_my_data() to authenticated;

create or replace function delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  delete from auth.users where id = auth.uid();
end;
$$;
grant execute on function delete_my_account() to authenticated;

-- ===== 0033 =====
-- Public, honest numbers for a profile page (no invented "presence score").
create or replace function profile_stats(p_profile uuid)
returns table (collabs_completed integer, hosted_completed integer)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*)::int from collaborations c
       where c.status = 'completed'
         and (c.creator_id = p_profile or exists (
           select 1 from applications a where a.collaboration_id = c.id and a.applicant_id = p_profile and a.status = 'accepted'))),
    (select count(*)::int from collaborations c where c.status = 'completed' and c.creator_id = p_profile);
$$;
grant execute on function profile_stats(uuid) to authenticated;

-- ===== 0034 =====
-- Integrity hardening found by running the e2e suite against the real schema.
--
-- 1. bookings: RLS only checked "you are a party", so a client could insert a booking already
--    'completed' (then leave an unlimited supply of fake reviews) or accept their own request.
--    The status machine is now enforced in the database.
-- 2. collaborations: the "creators manage their own" policy let a host write any status/accepted_count
--    directly (e.g. mark a project 'completed' without validation). Only draft→open, →cancelled are
--    client-driven; matched/completed come from the SECURITY DEFINER RPCs/triggers.
-- 3. XP: per-reason daily caps so publishing/sharing junk in bulk cannot farm levels.
--
-- Client calls run as the 'authenticated'/'anon' role; SECURITY DEFINER code runs as the function owner,
-- so `current_user` tells the two apart without any session flag.

-- ---------------------------------------------------------------- 1. bookings
create or replace function enforce_booking_rules()
returns trigger
language plpgsql
as $$
declare
  pro_profile uuid;
  svc_pro uuid;
  ok boolean := false;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;

  select profile_id into pro_profile from professional_profiles where id = new.professional_profile_id;

  if tg_op = 'INSERT' then
    if new.status <> 'requested' then raise exception 'invalid_booking_status'; end if;
    if new.client_id = pro_profile then raise exception 'cannot_book_yourself'; end if;
    select professional_profile_id into svc_pro from services where id = new.service_id;
    if svc_pro is distinct from new.professional_profile_id then raise exception 'service_mismatch'; end if;
    return new;
  end if;

  if new.service_id <> old.service_id
     or new.professional_profile_id <> old.professional_profile_id
     or new.client_id <> old.client_id then
    raise exception 'booking_immutable';
  end if;

  if new.status is distinct from old.status then
    if auth.uid() = pro_profile then
      ok := (old.status = 'requested' and new.status in ('accepted', 'declined'))
         or (old.status = 'accepted' and new.status in ('completed', 'cancelled'));
    elsif auth.uid() = old.client_id then
      ok := old.status in ('requested', 'accepted') and new.status = 'cancelled';
    end if;
    if not ok then raise exception 'invalid_booking_transition'; end if;
  end if;
  return new;
end;
$$;

drop trigger if exists bookings_enforce_rules on bookings;
create trigger bookings_enforce_rules before insert or update on bookings
  for each row execute function enforce_booking_rules();

-- ---------------------------------------------------------------- 2. collaborations
create or replace function enforce_collaboration_rules()
returns trigger
language plpgsql
as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;

  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'open') then raise exception 'invalid_project_status'; end if;
    new.accepted_count := 0;
    return new;
  end if;

  if new.creator_id <> old.creator_id then raise exception 'project_immutable'; end if;
  new.accepted_count := old.accepted_count;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'draft' and new.status in ('open', 'cancelled'))
      or (old.status in ('open', 'matched') and new.status = 'cancelled')
    ) then
      raise exception 'invalid_project_transition';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists collaborations_enforce_rules on collaborations;
create trigger collaborations_enforce_rules before insert or update on collaborations
  for each row execute function enforce_collaboration_rules();

-- ---------------------------------------------------------------- 3. XP daily caps
create table if not exists xp_daily_caps (
  reason text primary key,
  max_per_day integer not null check (max_per_day > 0)
);
alter table xp_daily_caps enable row level security;
insert into xp_daily_caps (reason, max_per_day) values
  ('publish_project', 3),
  ('spot_shared', 3),
  ('collab_completed', 3)
on conflict (reason) do nothing;

create or replace function award_xp(p_profile uuid, p_amount integer, p_reason text, p_ref uuid default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare cap integer;
begin
  select max_per_day into cap from xp_daily_caps where reason = p_reason;
  if cap is not null
     and (select count(*) from xp_events
          where profile_id = p_profile and reason = p_reason and created_at > now() - interval '24 hours') >= cap then
    return false;
  end if;

  insert into xp_events (profile_id, amount, reason, ref_id) values (p_profile, p_amount, p_reason, p_ref)
  on conflict do nothing;
  if found then
    update profiles set xp = xp + p_amount where id = p_profile;
    return true;
  end if;
  return false;
end;
$$;
revoke all on function award_xp(uuid, integer, text, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- 4. portfolio claims & co-credits
-- A portfolio item can only claim a project the owner actually completed as host or accepted member,
-- and only people from that same team can be credited on it (no fake collaborations / name-dropping).
create or replace function is_project_team_member(p_collab uuid, p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from collaborations c where c.id = p_collab and c.creator_id = p_profile)
      or exists (select 1 from applications a where a.collaboration_id = p_collab and a.applicant_id = p_profile and a.status = 'accepted');
$$;
-- Returns only a yes/no about team membership (the confirmed team is already shown on the project page).
revoke all on function is_project_team_member(uuid, uuid) from public, anon;
grant execute on function is_project_team_member(uuid, uuid) to authenticated;

create or replace function enforce_portfolio_item_rules()
returns trigger
language plpgsql
as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.collaboration_id is not null
     and (tg_op = 'INSERT' or new.collaboration_id is distinct from old.collaboration_id) then
    if not exists (select 1 from collaborations c where c.id = new.collaboration_id and c.status = 'completed')
       or not is_project_team_member(new.collaboration_id, new.profile_id) then
      raise exception 'not_a_project_member';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists portfolio_items_enforce_rules on portfolio_items;
create trigger portfolio_items_enforce_rules before insert or update on portfolio_items
  for each row execute function enforce_portfolio_item_rules();

create or replace function enforce_portfolio_credit_rules()
returns trigger
language plpgsql
as $$
declare cid uuid;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  select collaboration_id into cid from portfolio_items where id = new.item_id;
  if cid is null or not is_project_team_member(cid, new.profile_id) then
    raise exception 'credit_not_in_team';
  end if;
  return new;
end;
$$;
drop trigger if exists portfolio_credits_enforce_rules on portfolio_credits;
create trigger portfolio_credits_enforce_rules before insert or update on portfolio_credits
  for each row execute function enforce_portfolio_credit_rules();

-- ---------------------------------------------------------------- 5. near-real-time position
-- While a profile is "available now", the app sends its position every ~30 s. The server throttles
-- (15 s), validates, and only ever exposes the grid-snapped + offset point (see blurred_point).
create or replace function update_my_position(p_lat double precision, p_lng double precision)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare last timestamptz;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'invalid_position';
  end if;
  select location_updated_at into last from profiles where id = auth.uid();
  if last is not null and last > now() - interval '15 seconds' then return last; end if;
  update profiles
     set location = st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, location_updated_at = now()
   where id = auth.uid();
  return now();
end;
$$;
revoke all on function update_my_position(double precision, double precision) from public, anon;
grant execute on function update_my_position(double precision, double precision) to authenticated;

-- ===== 0032 =====
-- The old nearby_* functions returned exact coordinates; discover_people (blurred,
-- block/pause aware) replaces them.
drop function if exists nearby_professionals(double precision, double precision, double precision);
drop function if exists nearby_creators(double precision, double precision, double precision);
