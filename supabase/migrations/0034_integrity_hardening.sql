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
