-- The growth path, second part (C72, DD_GROWTH 6): the checks after a missed question is overcome.
-- Two functions to read; the records themselves are already written by 20270103300000.

-- The named player's questions still being checked that can be asked now: published and not
-- stopped, the oldest due first. days_left is counted in Japan's days; 0 or less is due.
create function learning.growth_checks()
returns table (question_id text, source_stage_id text, stage_id text, version_id bigint, unit_id text,
  unit_name text, grade_id text, unit_position integer, pattern text, days_left integer)
language sql stable security definer set search_path = ''
as $$
  select w.question_id, w.source_stage_id, p.stage_id, p.version_id, u.id, u.name, u.grade_id, u.position,
      p.pattern, w.due_date - (now() at time zone 'Asia/Tokyo')::date
    from learning.weak_items w
    join question_catalog.stages own on own.id = w.source_stage_id
    join question_catalog.units u on u.id = own.unit_id
    join lateral (
      select pub.stage_id, pub.version_id, v.pattern from question_catalog.publications pub
        join question_catalog.versions v on v.version_id = pub.version_id
        join question_catalog.stages t on t.id = pub.stage_id
        where pub.question_id = w.question_id
          and not exists (select 1 from question_catalog.suspensions s
            where s.lifted_at is null and (s.fingerprint is null or s.fingerprint = v.fingerprint)
              and (s.question_id = pub.question_id or s.stage_id = pub.stage_id or s.island_id = t.island_id))
        order by (pub.stage_id <> w.source_stage_id), pub.stage_id limit 1
    ) p on true
    where w.learner_id::text = current_setting('kazu.learner', true) and w.state = 'checking'
    order by w.due_date, w.opened_at, w.question_id
$$;

-- Which of these the named player has already been given, in any round (DD_GROWTH 6.2).
create function learning.growth_asked(candidates text[]) returns setof text
language sql stable security definer set search_path = ''
as $$
  select distinct i.question_id from learning.attempts a
    join learning.attempt_items i on i.attempt_id = a.id
    where a.learner_id::text = current_setting('kazu.learner', true) and i.question_id = any(candidates)
$$;

revoke all on function learning.growth_checks(), learning.growth_asked(text[]) from public, anon, authenticated, service_role;
grant execute on function learning.growth_checks(), learning.growth_asked(text[]) to kazu_member_play;
