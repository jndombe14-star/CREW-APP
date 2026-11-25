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
