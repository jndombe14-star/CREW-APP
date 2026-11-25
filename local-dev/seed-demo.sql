-- Demo data for local testing only (Marseille). Password for every demo account: Crew2026!ok
-- Idempotent: skips accounts that exist.
do $$
declare
  r record; uid uuid; n int := 0;
begin
  for r in select * from (values
    ('marc@crew.test',  'marc_visuel',  'Marc Visuel',   'Marseille',  43.2965, 5.3698, 'collab', 'Vidéaste • Reels & clips',        ARRAY['Vidéo','Reels'],      true),
    ('sana@crew.test',  'sana_model',   'Sana Model',    'Marseille',  43.2910, 5.3800, 'collab', 'Modèle photo & UGC',               ARRAY['Mode','UGC'],         true),
    ('theo@crew.test',  'theo_sound',   'Théo Sound',    'Aix-en-Provence', 43.5297, 5.4474, 'collab', 'Ingé son & beatmaker',         ARRAY['Son','Musique'],      false),
    ('nina@crew.test',  'nina_photo',   'Nina Photo',    'Marseille',  43.3000, 5.3600, 'pro',    'Photographe mariage & portrait',   ARRAY['Photo','Portrait'],   true),
    ('karim@crew.test', 'karim_cut',    'Karim Cut',     'Marseille',  43.2800, 5.3900, 'pro',    'Monteur freelance • YouTube',      ARRAY['Montage'],            true)
  ) as t(email, username, full_name, city, lat, lng, kind, headline, tags, avail)
  loop
    if exists (select 1 from auth.users where email = r.email) then continue; end if;
    insert into auth.users (email, encrypted_password, email_confirmed_at, raw_user_meta_data)
    values (r.email, crypt('Crew2026!ok', gen_salt('bf')), now(), jsonb_build_object('username', r.username, 'full_name', r.full_name))
    returning id into uid;
    update profiles set city = r.city, location = 'SRID=4326;POINT(' || r.lng || ' ' || r.lat || ')',
      bio = r.headline, is_collab_mode = (r.kind = 'collab'), is_pro_mode = (r.kind = 'pro'),
      habitual_availability = ARRAY['weekends'], intents = case when r.kind='pro' then ARRAY['services'] else ARRAY['create'] end
    where id = uid;
    if r.kind = 'collab' then
      insert into creator_profiles (profile_id, interests, is_available, experience_level, accepts, equipment, status_message)
      values (uid, r.tags, r.avail, 'intermediate', ARRAY['free','collaboration'], ARRAY['Sony A7', 'Micro cravate'], r.headline);
    else
      declare ppid uuid; begin
        insert into professional_profiles (profile_id, headline, is_available, service_area) values (uid, r.headline, r.avail, r.city) returning id into ppid;
        insert into services (professional_profile_id, title, description, price_amount, price_unit, duration_minutes)
        values (ppid, 'Séance ' || r.tags[1], 'Prestation sur mesure, livraison sous 7 jours.', 150, 'project', 120);
      end;
    end if;
    n := n + 1;
  end loop;
  raise notice 'demo accounts created: %', n;

  -- Open projects hosted by Marc and Sana
  insert into collaborations (creator_id, title, description, collaboration_type, location, latitude, longitude,
                              scheduled_date, status, team_size, roles_needed, experience_level, published_at, content_format, mood)
  select p.id, v.title, v.descr, v.ctype::collaboration_type, 'Marseille', v.lat, v.lng, current_date + v.days, 'open', v.team, v.roles, 'beginner', now(), 'reel', 'chill'
  from (values
    ('marc_visuel', 'Reel golden hour au Vieux-Port', 'On tourne un reel de 30s au coucher du soleil, ambiance chill. Je gère la caméra, cherche un modèle.', 'free',  43.2951, 5.3744, 3, 3, ARRAY['Modèle','Assistant']),
    ('sana_model',  'Shooting lookbook Panier',        'Lookbook street dans le quartier du Panier. Échange de visibilité.',                                     'collaboration', 43.2996, 5.3686, 5, 4, ARRAY['Photographe','Styliste'])
  ) as v(un, title, descr, ctype, lat, lng, days, team, roles)
  join profiles p on p.username = v.un
  where not exists (select 1 from collaborations c where c.title = v.title);
end $$;
