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
