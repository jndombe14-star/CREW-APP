-- ÉTAPE 3 — espace admin (migration 0035). À coller dans le SQL Editor Supabase (New query) puis Run. Transaction unique.
begin;
-- Admin console: account suspension (with real effect), audit trail, user directory,
-- content moderation, broadcast announcements and CMS rights for challenges / academy.
-- Every admin RPC checks is_admin() itself; none is callable usefully by a regular user.

-- ---------------------------------------------------------------- suspension
alter table profiles
  add column if not exists suspended_at timestamptz,
  add column if not exists suspended_reason text;

-- Clients must never be able to lift (or set) a suspension on themselves.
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
      new.suspended_at := null;
      new.suspended_reason := null;
    else
      new.is_admin := old.is_admin;
      new.verification_level := old.verification_level;
      new.xp := old.xp;
      new.suspended_at := old.suspended_at;
      new.suspended_reason := old.suspended_reason;
    end if;
  end if;
  return new;
end;
$$;

create or replace function is_suspended()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select suspended_at is not null from profiles where id = auth.uid()), false);
$$;
grant execute on function is_suspended() to authenticated;

-- Suspended accounts disappear from everyone else's view (discovery, map, search, chat lists).
drop policy if exists "profiles are readable unless blocked" on profiles;
create policy "profiles are readable unless blocked"
  on profiles for select
  using (
    is_admin()
    or id = auth.uid()
    or (suspended_at is null and (auth.uid() is null or not is_blocked_either_way(id)))
  );

-- ...and cannot publish anything while suspended.
do $$
declare t text;
begin
  foreach t in array array['messages', 'bookings', 'reviews', 'applications', 'collaborations', 'spots',
                           'spot_reviews', 'spot_photos', 'portfolio_items', 'quotes', 'reports', 'challenge_entries']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists "suspended accounts cannot write" on %I', t);
      execute format('create policy "suspended accounts cannot write" on %I as restrictive for insert with check (not is_suspended())', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- audit trail
create table if not exists admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references profiles (id) on delete set null,
  action text not null,
  target_type text,
  target_id uuid,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_log_idx on admin_audit_log (created_at desc);
create index if not exists admin_audit_log_target_idx on admin_audit_log (target_id);
alter table admin_audit_log enable row level security;
drop policy if exists "admins read the audit log" on admin_audit_log;
create policy "admins read the audit log" on admin_audit_log for select using (is_admin());
-- no insert/update/delete policy: the log is append-only through admin_log() and triggers.

create or replace function admin_log(p_action text, p_type text, p_target uuid, p_details jsonb default '{}')
returns void
language sql
security definer
set search_path = public
as $$
  insert into admin_audit_log (admin_id, action, target_type, target_id, details)
  values (auth.uid(), p_action, p_type, p_target, coalesce(p_details, '{}'));
$$;
revoke all on function admin_log(text, text, uuid, jsonb) from public, anon, authenticated;

-- Generic trigger: logs what an admin changes directly (CMS tables) or through legacy RPCs.
create or replace function log_admin_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record := case when tg_op = 'DELETE' then old else new end;
  det jsonb;
begin
  if not is_admin() then return coalesce(new, old); end if;
  det := jsonb_build_object('op', tg_op);
  if tg_table_name in ('reports', 'verification_requests', 'challenge_entries') then
    det := det || jsonb_build_object('status', to_jsonb(r) ->> 'status');
  else
    det := det || jsonb_build_object('label', coalesce(to_jsonb(r) ->> 'title', to_jsonb(r) ->> 'label', to_jsonb(r) ->> 'slug'));
  end if;
  insert into admin_audit_log (admin_id, action, target_type, target_id, details)
  values (auth.uid(), tg_table_name || '.' || lower(tg_op), tg_table_name, (to_jsonb(r) ->> 'id')::uuid, det);
  return coalesce(new, old);
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['reports', 'verification_requests', 'challenge_entries'] loop
    execute format('drop trigger if exists admin_audit on %I', t);
    execute format('create trigger admin_audit after update of status on %I for each row when (old.status is distinct from new.status) execute function log_admin_change()', t);
  end loop;
  foreach t in array array['challenges', 'academy_guides', 'featured_formats'] loop
    execute format('drop trigger if exists admin_audit on %I', t);
    execute format('create trigger admin_audit after insert or update or delete on %I for each row execute function log_admin_change()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- CMS rights
do $$
declare t text;
begin
  foreach t in array array['challenges', 'academy_guides', 'featured_formats', 'badges'] loop
    execute format('drop policy if exists "admins manage %1$s" on %1$I', t);
    execute format('create policy "admins manage %1$s" on %1$I for all using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- dashboard
create or replace function admin_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  res jsonb;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  select jsonb_build_object(
    'users', (select count(*) from profiles),
    'new_7d', (select count(*) from profiles where created_at > now() - interval '7 days'),
    'new_30d', (select count(*) from profiles where created_at > now() - interval '30 days'),
    'pros', (select count(*) from professional_profiles),
    'creators', (select count(*) from creator_profiles),
    'verified_pros', (select count(*) from profiles where verification_level = 'pro'),
    'suspended', (select count(*) from profiles where suspended_at is not null),
    'bookings', (select count(*) from bookings),
    'bookings_7d', (select count(*) from bookings where created_at > now() - interval '7 days'),
    'quotes', (select count(*) from quotes),
    'projects', (select count(*) from collaborations),
    'projects_open', (select count(*) from collaborations where status = 'open'),
    'spots', (select count(*) from spots),
    'messages_7d', (select count(*) from messages where created_at > now() - interval '7 days'),
    'live_positions', (select count(*) from profiles where location_updated_at > now() - interval '15 minutes'),
    'todo', jsonb_build_object(
      'verifications', (select count(*) from verification_requests where status = 'pending'),
      'reports', (select count(*) from reports where status in ('pending', 'reviewing')),
      'challenges', (select count(*) from challenge_entries where status = 'submitted')
    ),
    'signups', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'n', coalesce(c.n, 0)) order by d), '[]')
      from generate_series(current_date - 13, current_date, interval '1 day') d
      left join (select created_at::date as day, count(*) n from profiles group by 1) c on c.day = d::date
    ),
    'cities', (
      select coalesce(jsonb_agg(jsonb_build_object('city', city, 'n', n) order by n desc), '[]')
      from (select city, count(*) n from profiles where city is not null and city <> '' group by city order by n desc limit 6) x
    )
  ) into res;
  return res;
end;
$$;
grant execute on function admin_dashboard() to authenticated;

-- ---------------------------------------------------------------- users
create or replace function admin_list_users(
  p_q text default null, p_filter text default 'all', p_limit integer default 40, p_offset integer default 0
)
returns table (
  id uuid, full_name text, username text, avatar_url text, city text, email text,
  verification_level text, xp integer, is_admin boolean, suspended_at timestamptz, suspended_reason text,
  created_at timestamptz, last_sign_in_at timestamptz, is_pro boolean, reports_against bigint
)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  return query
  select p.id, p.full_name, p.username, p.avatar_url, p.city, u.email::text,
    p.verification_level, p.xp, p.is_admin, p.suspended_at, p.suspended_reason,
    p.created_at, u.last_sign_in_at,
    exists (select 1 from professional_profiles pp where pp.profile_id = p.id),
    (select count(*) from reports r where r.reported_profile_id = p.id)
  from profiles p
  left join auth.users u on u.id = p.id
  where (p_q is null or p_q = '' or (p.full_name || ' ' || p.username || ' ' || coalesce(p.city, '') || ' ' || coalesce(u.email::text, '')) ilike '%' || p_q || '%')
    and case p_filter
      when 'pro' then exists (select 1 from professional_profiles pp where pp.profile_id = p.id)
      when 'verified' then p.verification_level <> 'none'
      when 'suspended' then p.suspended_at is not null
      when 'admin' then p.is_admin
      when 'reported' then exists (select 1 from reports r where r.reported_profile_id = p.id)
      else true end
  order by p.created_at desc
  limit least(p_limit, 200) offset greatest(p_offset, 0);
end;
$$;
grant execute on function admin_list_users(text, text, integer, integer) to authenticated;

create or replace function admin_user_detail(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  res jsonb;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  select jsonb_build_object(
    'profile', (select to_jsonb(p) - 'expo_push_token' - 'location' from profiles p where p.id = p_id),
    'email', (select email from auth.users where id = p_id),
    'last_sign_in_at', (select last_sign_in_at from auth.users where id = p_id),
    'is_pro', exists (select 1 from professional_profiles where profile_id = p_id),
    'counts', jsonb_build_object(
      'bookings', (select count(*) from bookings b where b.client_id = p_id or b.professional_profile_id in (select id from professional_profiles where profile_id = p_id)),
      'projects', (select count(*) from collaborations where creator_id = p_id),
      'applications', (select count(*) from applications where applicant_id = p_id),
      'messages', (select count(*) from messages where sender_id = p_id),
      'spots', (select count(*) from spots where created_by = p_id),
      'reports_against', (select count(*) from reports where reported_profile_id = p_id),
      'reports_filed', (select count(*) from reports where reporter_id = p_id)
    ),
    'reports', (
      select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'ref', r.ref_code, 'reason', r.reason, 'status', r.status, 'created_at', r.created_at) order by r.created_at desc), '[]')
      from (select * from reports where reported_profile_id = p_id order by created_at desc limit 10) r
    ),
    'history', (
      select coalesce(jsonb_agg(jsonb_build_object('action', a.action, 'details', a.details, 'created_at', a.created_at, 'admin', pa.username) order by a.created_at desc), '[]')
      from (select * from admin_audit_log where target_id = p_id order by created_at desc limit 15) a
      left join profiles pa on pa.id = a.admin_id
    )
  ) into res;
  return res;
end;
$$;
grant execute on function admin_user_detail(uuid) to authenticated;

create or replace function admin_set_suspended(p_profile uuid, p_suspended boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if p_profile = auth.uid() then raise exception 'cannot suspend yourself'; end if;
  if p_suspended and exists (select 1 from profiles where id = p_profile and is_admin) then
    raise exception 'remove admin rights before suspending an admin';
  end if;
  if p_suspended and coalesce(trim(p_reason), '') = '' then raise exception 'a reason is required'; end if;

  update profiles set suspended_at = case when p_suspended then now() end,
    suspended_reason = case when p_suspended then trim(p_reason) end where id = p_profile;
  if not found then raise exception 'profile not found'; end if;

  perform admin_log(case when p_suspended then 'user.suspend' else 'user.reinstate' end, 'profiles', p_profile,
    jsonb_build_object('reason', p_reason));
  perform create_notification(p_profile, 'account_status',
    case when p_suspended then 'Compte suspendu' else 'Compte rétabli' end,
    case when p_suspended then coalesce(p_reason, 'Suspendu par la modération CREW.') else 'Ton compte est de nouveau actif.' end, p_profile);
end;
$$;
grant execute on function admin_set_suspended(uuid, boolean, text) to authenticated;

create or replace function admin_set_verification(p_profile uuid, p_level text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if p_level not in ('none', 'super_creator', 'pro') then raise exception 'bad level'; end if;
  update profiles set verification_level = p_level where id = p_profile;
  if not found then raise exception 'profile not found'; end if;
  perform admin_log('user.verification', 'profiles', p_profile, jsonb_build_object('level', p_level));
end;
$$;
grant execute on function admin_set_verification(uuid, text) to authenticated;

create or replace function admin_set_admin(p_profile uuid, p_value boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if p_profile = auth.uid() then raise exception 'cannot change your own admin rights'; end if;
  update profiles set is_admin = p_value, suspended_at = case when p_value then null else suspended_at end where id = p_profile;
  if not found then raise exception 'profile not found'; end if;
  perform admin_log(case when p_value then 'user.make_admin' else 'user.remove_admin' end, 'profiles', p_profile, '{}');
end;
$$;
grant execute on function admin_set_admin(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------- content moderation
create or replace function admin_list_content(p_kind text, p_q text default null, p_limit integer default 40)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  res jsonb;
  q text := '%' || coalesce(p_q, '') || '%';
  lim integer := least(p_limit, 100);
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if p_kind = 'spot' then
    select coalesce(jsonb_agg(x order by (x ->> 'created_at') desc), '[]') into res from (
      select jsonb_build_object('id', s.id, 'title', s.name, 'subtitle', coalesce(s.zone, s.address), 'owner_id', s.created_by,
        'owner', p.username, 'created_at', s.created_at, 'image', s.cover_url, 'meta', s.review_count || ' avis') x
      from spots s left join profiles p on p.id = s.created_by
      where (s.name || ' ' || coalesce(s.description, '')) ilike q order by s.created_at desc limit lim) t;
  elsif p_kind = 'portfolio' then
    select coalesce(jsonb_agg(x order by (x ->> 'created_at') desc), '[]') into res from (
      select jsonb_build_object('id', i.id, 'title', coalesce(i.title, 'Sans titre'), 'subtitle', i.media_type, 'owner_id', i.profile_id,
        'owner', p.username, 'created_at', i.created_at, 'image', coalesce(i.thumbnail_url, i.media_url), 'meta', i.visibility) x
      from portfolio_items i left join profiles p on p.id = i.profile_id
      where (coalesce(i.title, '') || ' ' || coalesce(i.description, '')) ilike q order by i.created_at desc limit lim) t;
  elsif p_kind = 'review' then
    select coalesce(jsonb_agg(x order by (x ->> 'created_at') desc), '[]') into res from (
      select jsonb_build_object('id', r.id, 'title', r.rating || '/5 · ' || coalesce(r.comment, '(sans commentaire)'), 'subtitle', 'sur @' || pe.username,
        'owner_id', r.reviewer_id, 'owner', p.username, 'created_at', r.created_at, 'meta', 'avis') x
      from reviews r left join profiles p on p.id = r.reviewer_id left join profiles pe on pe.id = r.reviewee_id
      where coalesce(r.comment, '') ilike q order by r.created_at desc limit lim) t;
  elsif p_kind = 'spot_review' then
    select coalesce(jsonb_agg(x order by (x ->> 'created_at') desc), '[]') into res from (
      select jsonb_build_object('id', r.id, 'title', r.rating || '/5 · ' || coalesce(r.comment, '(sans commentaire)'), 'subtitle', 'spot ' || s.name,
        'owner_id', r.reviewer_id, 'owner', p.username, 'created_at', r.created_at, 'meta', 'avis spot') x
      from spot_reviews r join spots s on s.id = r.spot_id left join profiles p on p.id = r.reviewer_id
      where coalesce(r.comment, '') ilike q order by r.created_at desc limit lim) t;
  elsif p_kind = 'project' then
    select coalesce(jsonb_agg(x order by (x ->> 'created_at') desc), '[]') into res from (
      select jsonb_build_object('id', c.id, 'title', c.title, 'subtitle', coalesce(c.location, ''), 'owner_id', c.creator_id,
        'owner', p.username, 'created_at', c.created_at, 'meta', c.status::text) x
      from collaborations c left join profiles p on p.id = c.creator_id
      where (c.title || ' ' || coalesce(c.description, '')) ilike q order by c.created_at desc limit lim) t;
  elsif p_kind = 'booking' then
    select coalesce(jsonb_agg(x order by (x ->> 'created_at') desc), '[]') into res from (
      select jsonb_build_object('id', b.id, 'title', coalesce(sv.title, 'Réservation'), 'subtitle', 'pour le ' || b.requested_date, 'owner_id', b.client_id,
        'owner', p.username, 'created_at', b.created_at, 'meta', b.status::text) x
      from bookings b left join services sv on sv.id = b.service_id left join profiles p on p.id = b.client_id
      order by b.created_at desc limit lim) t;
  elsif p_kind = 'quote' then
    select coalesce(jsonb_agg(x order by (x ->> 'created_at') desc), '[]') into res from (
      select jsonb_build_object('id', qt.id, 'title', qt.title, 'subtitle', coalesce(qt.quoted_amount, qt.budget_amount)::text || ' €', 'owner_id', qt.client_id,
        'owner', p.username, 'created_at', qt.created_at, 'meta', qt.status::text) x
      from quotes qt left join profiles p on p.id = qt.client_id
      where qt.title ilike q order by qt.created_at desc limit lim) t;
  else
    raise exception 'unknown kind';
  end if;
  return res;
end;
$$;
grant execute on function admin_list_content(text, text, integer) to authenticated;

create or replace function admin_remove_content(p_kind text, p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  snap jsonb;
  owner uuid;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'a reason is required'; end if;

  if p_kind = 'spot' then
    select to_jsonb(s), s.created_by into snap, owner from spots s where id = p_id;
    delete from spots where id = p_id;
  elsif p_kind = 'portfolio' then
    select to_jsonb(i), i.profile_id into snap, owner from portfolio_items i where id = p_id;
    delete from portfolio_items where id = p_id;
  elsif p_kind = 'review' then
    select to_jsonb(r), r.reviewer_id into snap, owner from reviews r where id = p_id;
    delete from reviews where id = p_id;
  elsif p_kind = 'spot_review' then
    select to_jsonb(r), r.reviewer_id into snap, owner from spot_reviews r where id = p_id;
    delete from spot_reviews where id = p_id;
  elsif p_kind = 'project' then
    select to_jsonb(c), c.creator_id into snap, owner from collaborations c where id = p_id;
    update collaborations set status = 'cancelled' where id = p_id and status <> 'cancelled';
  else
    raise exception 'this content cannot be removed';
  end if;
  if snap is null then raise exception 'content not found'; end if;

  perform admin_log('content.remove', p_kind, p_id, jsonb_build_object('reason', p_reason, 'snapshot', snap));
  if owner is not null then
    perform create_notification(owner, 'content_removed', 'Contenu retiré par la modération', trim(p_reason), p_id);
  end if;
end;
$$;
grant execute on function admin_remove_content(text, uuid, text) to authenticated;

-- ---------------------------------------------------------------- announcements
create or replace function admin_broadcast(p_title text, p_body text, p_audience text default 'all', p_city text default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'title required'; end if;
  if p_audience not in ('all', 'pro', 'creators') then raise exception 'bad audience'; end if;

  insert into notifications (recipient_id, type, title, body)
  select p.id, 'announcement', trim(p_title), nullif(trim(coalesce(p_body, '')), '')
  from profiles p
  where p.suspended_at is null
    and (p_city is null or p_city = '' or lower(p.city) = lower(p_city))
    and case p_audience
      when 'pro' then exists (select 1 from professional_profiles pp where pp.profile_id = p.id)
      when 'creators' then exists (select 1 from creator_profiles cp where cp.profile_id = p.id)
      else true end;
  get diagnostics n = row_count;
  perform admin_log('broadcast', 'notifications', null, jsonb_build_object('title', p_title, 'audience', p_audience, 'city', p_city, 'recipients', n));
  return n;
end;
$$;
grant execute on function admin_broadcast(text, text, text, text) to authenticated;
commit;
