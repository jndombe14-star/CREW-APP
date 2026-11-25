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
