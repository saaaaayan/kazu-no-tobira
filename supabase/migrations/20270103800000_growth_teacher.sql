-- The growth path, fourth part (C72, DD_GROWTH 9): the teacher a player chose. It changes
-- words and pictures only; the server's list of teachers decides which names may be kept.
alter table learning.study_settings add column teacher_id text check (teacher_id ~ '^[a-z]{1,20}$');

create function learning.growth_teacher() returns text
language sql stable security definer set search_path = ''
as $$
  select s.teacher_id from learning.study_settings s where s.learner_id::text = current_setting('kazu.learner', true)
$$;

create function learning.save_growth_teacher(chosen text) returns void
language sql security definer set search_path = ''
as $$
  insert into learning.study_settings (learner_id, teacher_id)
    select l.id, chosen from learning.learners l where l.id::text = current_setting('kazu.learner', true)
    on conflict (learner_id) do update set teacher_id = excluded.teacher_id, updated_at = now()
$$;

revoke all on function learning.growth_teacher(), learning.save_growth_teacher(text) from public, anon, authenticated, service_role;
grant execute on function learning.growth_teacher(), learning.save_growth_teacher(text) to kazu_member_play;
