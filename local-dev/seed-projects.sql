-- Extra demo scenario for the Projets screen (run after seed-demo.sql): an open need with applications,
-- a full team, a finished project and portfolio items with co-credits. Local testing only.
do $$
declare marc uuid; sana uuid; lea uuid; theo uuid; p_open uuid; p_matched uuid; p_done uuid; it1 uuid; it2 uuid;
begin
  select id into marc from profiles where username='marc_visuel';
  select id into sana from profiles where username='sana_model';
  select id into lea from profiles where username='lea_films';
  select id into theo from profiles where username='theo_sound';
  select id into p_open from collaborations where title like 'Reel golden hour%';
  update collaborations set content_format='TikTok & Reels', created_at = now() - interval '2 days', scheduled_date = current_date + 3, scheduled_time='18:00', location='Paris Bastille' where id = p_open;
  insert into applications (collaboration_id, applicant_id, message, role) values (p_open, sana, 'Partante !', 'Modèle'), (p_open, lea, 'Je cadre !', 'Cadreuse') on conflict do nothing;
  insert into collaborations (creator_id, title, collaboration_type, status, team_size, content_format, scheduled_date, scheduled_time, location, latitude, longitude)
    values (marc, 'Test Optique Anamorphique 50mm', 'exchange', 'open', 2, 'Matériel & Optiques', current_date + 2, '14:00', 'Studio Canal St-Martin', 43.29, 5.37) returning id into p_matched;
  insert into applications (collaboration_id, applicant_id, status) values (p_matched, sana, 'accepted'), (p_matched, theo, 'accepted');
  insert into collaborations (creator_id, title, collaboration_type, status, team_size, content_format, scheduled_date, latitude, longitude, location)
    values (marc, 'Capsule Lookbook Automne', 'free', 'open', 2, 'Lookbook', current_date - 20, 43.29, 5.37, 'Marseille') returning id into p_done;
  insert into applications (collaboration_id, applicant_id, status) values (p_done, sana, 'accepted'), (p_done, lea, 'accepted');
  update collaborations set status='completed' where id = p_done;
  insert into portfolio_items (profile_id, media_url, media_type, title, description, visibility, duration_seconds, collaboration_id)
    values (marc, (select avatar_url from profiles where id = sana), 'photo', 'Neon Silhouette 01', 'Session #48 Bastille', 'public', 45, p_done) returning id into it1;
  insert into portfolio_items (profile_id, media_url, media_type, title, description, visibility, duration_seconds)
    values (marc, (select avatar_url from profiles where id = lea), 'photo', 'Subway Skate Drill', 'Collab Open Stage', 'crew', 30) returning id into it2;
  insert into portfolio_credits (item_id, profile_id, role) values (it1, sana, 'Modèle'), (it1, lea, 'Cadreuse');
  insert into collaborations (creator_id, title, collaboration_type, status) values (marc, 'Clip nocturne (brouillon)', 'free', 'draft');
end $$;
