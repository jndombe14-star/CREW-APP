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
    ('karim@crew.test', 'karim_cut',    'Karim Cut',     'Marseille',  43.2800, 5.3900, 'pro',    'Monteur freelance • YouTube',      ARRAY['Montage'],            true),
    ('lea@crew.test',   'lea_films',    'Léa Films',     'Marseille',  43.2840, 5.3750, 'collab', 'Cadreuse • courts-métrages & clips', ARRAY['Court-métrage','Clip'], true)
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

-- Demo photos taken from the Stitch export (local testing only; real users upload their own).
update profiles set avatar_url = 'https://lh3.googleusercontent.com/aida-public/AB6AXuCjPkLk4-v0SArn3DZfsnZp1WfR87C_dVxQBAl2BTcLnkxkbR_H7r51dcETAOmJLBKcgVDz6LOm1PJagZ266cCDRFDYbIQEd-5tzvjZrrBi-18oRnzs7fcZfX20PZyKYG_hbhkOek0ZYJCYz2BYDCdl4kx06n0poR74V6tx6cjKzUHi7qpT5Rgy12PaWZ4qDMaJtUOp5nu7U1h1bROXMYOjs77RbeJ0MYN0Zt0hv4Dj' where username = 'marc_visuel' and avatar_url is null;
update profiles set avatar_url = 'https://lh3.googleusercontent.com/aida-public/AB6AXuCOggPg0UWyIhkO8l7GLsg8wqAkJGwWubl4zKkHhlxtGWGXnTBd4VfNH9nWO_WiLv2jqEe0Mi43VEdiew4KX1tEgcp3JvjzSl9OQOc9u9WqmD38GpaWgSeiws2retnfvTVz5tSjHElNkSfauGmSVAmvuqbKwKV2Gjzs9RAzIH7t0T2mmagYIPLn_l4C-oS4ln9ojn5IAebXiPyJCifT0iN9Tex1rgCxXkJYwYDG40go' where username = 'sana_model' and avatar_url is null;
update profiles set avatar_url = 'https://lh3.googleusercontent.com/aida-public/AB6AXuBWvNRTYlP-qHfTi6iTleUMgCpMMw1nRNPCfVscbqnc0vaGV1U_-nV2nlFQcR0170kO49j42FqI3nJzODI9CIMo4cvVtPmAt0gaZN8Suz4qLdgIUYSxOOyaUklMhOCynEcGb7q3Vw5et8E0UkIxEDmQc7HXTVrh_6miY-yeeAJ6aM7tybR04FC7syj7ulbuKnCOZULV-FoUc9K-kNLrzG64ZPtMrhnbn218TU0C3mkO' where username = 'theo_sound' and avatar_url is null;
update profiles set avatar_url = 'https://lh3.googleusercontent.com/aida-public/AB6AXuCOWlwYOqriJNzMMgyNoafgLoUZ7gIio6CouowWtMk5ZliH00hOJrnLEcNeNSr1y7TAtcnAr64i1pwA3QQ1ACRO6_iF48CiYhQojSwxrhPzOI7Do2gVCerHE_L3WRkxuwwyWIKkr3C9cmaxdGk6I_mmc_duoZ6iJ1DsXOZfYFz_SVQChAXplUfGHgfmRlYEOJ3rqdXH1AFkGnKvs9-4hO5rNjzm5Qy5aXcVPwVVEe45' where username = 'nina_photo' and avatar_url is null;
update profiles set avatar_url = 'https://lh3.googleusercontent.com/aida-public/AB6AXuD-wYQyN9ONEvhbXO1kAaKdwiALNjD4jj__O-S4wVahNjhhzkzSmkffyUNdK9gEeSSE8FCEV-pY1_cRjDGHt7N6uN65huOBCPIe9CHuKpWmT_8PIh9dn5hFryPYXzLiCp0sMhUYBVJoEq273XVMV_zC0T3GIyRZtOLIT7jBp7iu5n0Iu2LxwQR-Nm5QfYUaSIGAI4_t-qfBfSWvbG_WyIxEGkHIMMm_HVgvLlxEJNlO' where username = 'karim_cut' and avatar_url is null;
update profiles set avatar_url = 'https://lh3.googleusercontent.com/aida-public/AB6AXuCYrylyr2okpCJ_DhcdpAX5hztMGhs0kAIQI9NNHdbGy4qod5osE9B16CicYFTqWXnjizD-L4Ik7mpWEzMHx7rVvFzSDTVG-75ddB2jGEhJsB8FSgrIdHn6Dry5qBNZZW1ISPkUuZQ-r_A2f_GupNd66Ak1gq5SyQdFq9fTQ6r6S2V3HaEYFQ3Wnj4UJm62GOoWSeFgaGVMIWxcuyez0w8KCglYWmJMSjrz3IFkqoby' where username = 'lea_films' and avatar_url is null;
with s as (select id, row_number() over (order by name) as rn from spots where is_official and cover_url is null)
update spots set cover_url = (array[
  'https://lh3.googleusercontent.com/aida-public/AB6AXuDVAJ8ibABIZeWws4--Y-7TlWEHzW93snR2er70Sc3kgDGH11E9zd2-vsQjXqlIuGebo60e7zpw3F3wxwVfW_YEcKDSIyuX5e6h15rvenTM0q2PvrPbeSwqe8VTJrL9xInOsNfuTTRhsvRXpA7kqB9AT5q3uywD8QQUiHzVfE_8wh2f5X64IMPHaQUMoAYWJjCHuEGW0-2zmXz2PEwFPQ0pcO5hh7VQ6JLDQJX7bbqP',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuAmHc-VCt4m5ihWnT6b1AzVz4jQJi6Z6VdkvyZZa31naQz4DIFp8w90tHZyDg68KDaSyO_SDtnclmtmH2E36QEVKccc7U9Y4-CVhY3FrJNPy3keHAoHJ7Mlt_5bSjS9ELgcFtpT8SxIwE_1Ks04qu3W531lTf_xa0_i_pIA6TTUIxy7CAUvSRpJgE3N44aGKIdP2hCmDKxwE_oDfAeU1uRF9e2lRtfH8WeFYRN-P2bh',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuBQlqm8d184jRUean3RkBJG2DIM9QcMs8Y5XzRvD-A2X6Pzx-SHTR6PdbWZf4uMI0ZHoFCkP8OrqAydZV2xvAITw6MJXAfXCN0ct-T6OxPBc0Cag3tEQwKU6P2-Al1H3n9rymsfp4QBYO4MCH2IXc4-vawQLnWrsVsthMNuuY4WX6ePvxR2iBNy4057PcUWR2FW96HBrPQkYEC5qHyMwBubugNG7M_KcgvJSoxpJkyF',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuCCQVbUCHwYfdIkQI1qVAA0a16BYfJrLN-U3TRx39MH5HozzcKJa8Ro7Xes4fJETdaFpg-0xZl2a5SYosM0xWYPGUXdP-SwRIXcRUe7L9FLzxDoKaHqBzYwkC2cwguDeQK6tcpjJKEFKdR1mhLhE8Q6366z5yX1NKxXBWqfPKY9rG1WWdf2mJ7WknTYlN-O8oIuI3FPInVkqXfbHWckrYLnbwA3RMn3tpgo6QoNHVrT',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuAF1GoTfRz2npH_9sYbR-Mvyp8KX8PcqCjHXwzuutOkNar3xHj01OOSQh90e7T_UfxXRsMmoc1aL7GGos_imgldS1IOYOE74qWtlw61OACmCc-M6PYFHGAanuBE4IE6xpvbxscDpyQt3uK01mOIT66INjBAHqeT8jZZWhuaZ5vx3R6UFeMEP6eE_o6L1FmXY8keVYzD0ZQ4FavIc1mxiENAzrq0dJxpEBE7gI2-IRQu'
])[((select rn from s where s.id = spots.id) - 1) % 5 + 1]
where id in (select id from s);

-- Demo administrator (local dev only): Karim can open the admin console.
update profiles set is_admin = true where username = 'karim_cut';
