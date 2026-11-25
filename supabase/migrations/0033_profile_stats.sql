-- Public, honest numbers for a profile page (no invented "presence score").
create or replace function profile_stats(p_profile uuid)
returns table (collabs_completed integer, hosted_completed integer)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*)::int from collaborations c
       where c.status = 'completed'
         and (c.creator_id = p_profile or exists (
           select 1 from applications a where a.collaboration_id = c.id and a.applicant_id = p_profile and a.status = 'accepted'))),
    (select count(*)::int from collaborations c where c.status = 'completed' and c.creator_id = p_profile);
$$;
grant execute on function profile_stats(uuid) to authenticated;
