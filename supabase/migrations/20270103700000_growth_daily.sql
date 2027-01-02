-- The growth path, third part (C72, DD_GROWTH 4): today's study.

-- What the player chose on the growth path. It is kept when the adventure is begun again
-- (DD_GROWTH 3.1). The teacher is added to it later.
create table learning.study_settings (
  learner_id uuid primary key references learning.learners on delete cascade,
  daily_minutes smallint not null default 15 check (daily_minutes in (5, 15, 30, 60)),
  updated_at timestamptz not null default now()
);
alter table learning.study_settings enable row level security;

create function learning.growth_minutes() returns integer
language sql stable security definer set search_path = ''
as $$
  select coalesce((select s.daily_minutes::integer from learning.study_settings s
    where s.learner_id::text = current_setting('kazu.learner', true)), 15)
$$;

create function learning.save_growth_minutes(chosen integer) returns void
language sql security definer set search_path = ''
as $$
  insert into learning.study_settings (learner_id, daily_minutes)
    select l.id, chosen from learning.learners l where l.id::text = current_setting('kazu.learner', true)
    on conflict (learner_id) do update set daily_minutes = excluded.daily_minutes, updated_at = now()
$$;

-- The named player's answered questions, newest first: the latest result, and whether the
-- question is still on the list, being checked or settled.
create function learning.growth_history()
returns table (question_id text, source_stage_id text, unit_id text, right_last boolean, answered_at timestamptz, state text)
language sql stable security definer set search_path = ''
as $$
  select q.question_id, q.source_stage_id, t.unit_id, q.recent[1], q.answered_at, w.state
    from learning.question_stats q
    join question_catalog.stages t on t.id = q.source_stage_id
    left join learning.weak_items w on w.learner_id = q.learner_id and w.question_id = q.question_id
    where q.learner_id::text = current_setting('kazu.learner', true)
    order by q.answered_at desc, q.question_id
$$;

-- What today's study has already asked, and how many of its rounds were finished, by Japan's day.
create function learning.growth_today()
returns table (question_id text, rounds integer)
language sql stable security definer set search_path = ''
as $$
  with mine as (select a.id, a.status, a.ended_at from learning.attempts a
      where a.learner_id::text = current_setting('kazu.learner', true) and a.mode = 'daily'),
    done as (select count(*)::integer as rounds from mine
      where status = 'confirmed' and (ended_at at time zone 'Asia/Tokyo')::date = (now() at time zone 'Asia/Tokyo')::date)
  select asked.question_id, done.rounds from done left join lateral (
    select distinct i.question_id from mine
      join learning.attempt_items i on i.attempt_id = mine.id
      join learning.attempt_answers r on r.attempt_id = i.attempt_id and r.seq = i.seq
      where (r.answered_at at time zone 'Asia/Tokyo')::date = (now() at time zone 'Asia/Tokyo')::date) asked on true
$$;

revoke all on function learning.growth_minutes(), learning.save_growth_minutes(integer), learning.growth_history(),
  learning.growth_today() from public, anon, authenticated, service_role;
grant execute on function learning.growth_minutes(), learning.save_growth_minutes(integer), learning.growth_history(),
  learning.growth_today() to kazu_member_play;
