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
