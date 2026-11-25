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
