-- The growth path, first part (C72, DD_GROWTH 2, 3, 5 and 6): rounds that belong to no stage,
-- and the list of missed questions with their later checks. Nothing recorded is removed:
-- columns and tables are added, and restart_adventure also clears the new ones when a player
-- chooses to begin again.

alter table learning.attempts alter column stage_id drop not null;
alter table learning.attempts
  add column mode text not null default 'road' check (mode in ('road','daily','weak','retention','free')),
  add column target jsonb,
  add column reflected_at timestamptz,
  -- A round on the road names its stage; a round of the growth path names its questions' stages.
  add constraint attempts_stage_of_mode check ((mode = 'road') = (stage_id is not null));
alter table learning.results alter column stage_id drop not null;
alter table learning.attempt_items
  add column source_stage_id text references question_catalog.stages,
  add column purpose text check (purpose in ('retention','weak','similar','basic','new','strong','free')),
  add column weak_question_id text;

create table learning.weak_items (
  learner_id uuid not null references learning.learners on delete cascade,
  question_id text not null,
  source_stage_id text not null,
  reason text not null default 'wrong' check (reason in ('wrong','unknown')),
  state text not null check (state in ('open','checking','settled')),
  step smallint not null default 0 check (step between 0 and 4),
  opened_at timestamptz not null,
  overcome_at timestamptz,
  due_date date,
  primary key (learner_id, question_id)
);
-- Only added to (DD_GROWTH 3.1).
create table learning.weak_events (
  id bigint generated always as identity primary key,
  learner_id uuid not null references learning.learners on delete cascade,
  question_id text not null,
  attempt_id uuid not null,
  kind text not null check (kind in ('added','tried','overcome','confirmed','returned')),
  asked_question_id text not null,
  used_hint boolean not null,
  first_time boolean not null,
  at timestamptz not null
);
create index weak_events_by_asked on learning.weak_events (learner_id, asked_question_id);
create table learning.question_stats (
  learner_id uuid not null references learning.learners on delete cascade,
  question_id text not null,
  source_stage_id text not null,
  asked integer not null,
  correct integer not null,
  wrong integer not null,
  -- The newest three results, newest first.
  recent boolean[] not null,
  used_hint boolean not null,
  first_time boolean not null,
  answered_at timestamptz not null,
  primary key (learner_id, question_id)
);
-- Nobody reads or writes these directly; only the functions below do.
alter table learning.weak_items enable row level security;
alter table learning.weak_events enable row level security;
alter table learning.question_stats enable row level security;

-- Enters one finished round into the list and the counts, once (DD_GROWTH 3.2, 6.1).
create function learning.apply_attempt(round_id uuid) returns void language plpgsql security definer set search_path = ''
as $$
declare
  round learning.attempts%rowtype;
  item record;
  at_time timestamptz;
  today date;
  first_answer boolean;
  before text;
  other record;
begin
  select * into round from learning.attempts a where a.id = round_id for update;
  if not found or round.status <> 'confirmed' or round.reflected_at is not null then return; end if;
  at_time := coalesce(round.ended_at, now());
  today := (at_time at time zone 'Asia/Tokyo')::date;
  for item in
    select i.question_id, i.weak_question_id, i.purpose, r.is_correct, r.used_hint,
        coalesce(i.source_stage_id, own.id, round.stage_id) as source
      from learning.attempt_items i
      join learning.attempt_answers r on r.attempt_id = i.attempt_id and r.seq = i.seq
      join question_catalog.versions v on v.version_id = i.version_id
      left join question_catalog.stages own on own.id = split_part(i.question_id, ':', 2)
      -- An empty answer is a place left unanswered in a test (or a stopped question made
      -- good), and a stopped question counts for nothing (DD_GROWTH 5.1, 2).
      where i.attempt_id = round_id and r.input <> ''
        and not exists (select 1 from question_catalog.suspensions s
          join question_catalog.stages t on t.id = coalesce(i.source_stage_id, round.stage_id)
          where s.lifted_at is null and (s.fingerprint is null or s.fingerprint = v.fingerprint)
            and (s.question_id = i.question_id or s.stage_id = t.id or s.island_id = t.island_id
              or s.stage_id = split_part(i.question_id, ':', 2)))
      order by i.seq
  loop
    continue when item.source is null;
    first_answer := not exists (select 1 from learning.question_stats q
        where q.learner_id = round.learner_id and q.question_id = item.question_id)
      and not exists (select 1 from learning.attempts a
        join learning.attempt_items i on i.attempt_id = a.id and i.question_id = item.question_id
        join learning.attempt_answers r on r.attempt_id = i.attempt_id and r.seq = i.seq
        where a.learner_id = round.learner_id and a.status = 'abandoned' and r.input <> '');
    insert into learning.question_stats as q (learner_id, question_id, source_stage_id, asked, correct, wrong,
        recent, used_hint, first_time, answered_at)
      values (round.learner_id, item.question_id, item.source, 1, item.is_correct::int, (not item.is_correct)::int,
        array[item.is_correct], item.used_hint, first_answer, at_time)
      on conflict (learner_id, question_id) do update set source_stage_id = excluded.source_stage_id,
        asked = q.asked + 1, correct = q.correct + excluded.correct, wrong = q.wrong + excluded.wrong,
        recent = (excluded.recent || q.recent)[1:3], used_hint = excluded.used_hint,
        first_time = false, answered_at = excluded.answered_at;

    -- The question itself.
    select w.state into before from learning.weak_items w
      where w.learner_id = round.learner_id and w.question_id = item.question_id;
    if not item.is_correct then
      insert into learning.weak_items as w (learner_id, question_id, source_stage_id, state, opened_at)
        values (round.learner_id, item.question_id, item.source, 'open', at_time)
        on conflict (learner_id, question_id) do update set state = 'open', step = 0, due_date = null,
          overcome_at = null, reason = 'wrong',
          opened_at = case when w.state = 'open' then w.opened_at else excluded.opened_at end;
      insert into learning.weak_events (learner_id, question_id, attempt_id, kind, asked_question_id, used_hint, first_time, at)
        values (round.learner_id, item.question_id, round_id,
          case when before is null then 'added' when before = 'open' then 'tried' else 'returned' end,
          item.question_id, item.used_hint, first_answer, at_time);
    elsif before = 'open' then
      update learning.weak_items w set state = 'checking', step = 0, overcome_at = at_time, due_date = today + 1
        where w.learner_id = round.learner_id and w.question_id = item.question_id;
      insert into learning.weak_events (learner_id, question_id, attempt_id, kind, asked_question_id, used_hint, first_time, at)
        values (round.learner_id, item.question_id, round_id, 'overcome', item.question_id, item.used_hint, first_answer, at_time);
    else
      perform learning.advance_check(round.learner_id, item.question_id, item.question_id, round_id, today, at_time,
        item.used_hint, first_answer);
    end if;

    -- The missed question this one was asked for, or was once asked to check (6.1).
    for other in
      select w.question_id, w.state from learning.weak_items w
        where w.learner_id = round.learner_id and w.question_id <> item.question_id
          -- Practising a similar question is not a check: only a check moves a question
          -- that has already left the list (6.1).
          and ((w.question_id = item.weak_question_id and (w.state = 'open' or item.purpose = 'retention'))
            or (not item.is_correct and w.question_id in
            (select e.question_id from learning.weak_events e where e.learner_id = round.learner_id
              and e.asked_question_id = item.question_id and e.kind in ('confirmed','returned'))))
    loop
      if other.state = 'open' then
        insert into learning.weak_events (learner_id, question_id, attempt_id, kind, asked_question_id, used_hint, first_time, at)
          values (round.learner_id, other.question_id, round_id, 'tried', item.question_id, item.used_hint, first_answer, at_time);
      elsif not item.is_correct then
        update learning.weak_items w set state = 'open', step = 0, due_date = null, overcome_at = null,
          reason = 'wrong', opened_at = at_time
          where w.learner_id = round.learner_id and w.question_id = other.question_id;
        insert into learning.weak_events (learner_id, question_id, attempt_id, kind, asked_question_id, used_hint, first_time, at)
          values (round.learner_id, other.question_id, round_id, 'returned', item.question_id, item.used_hint, first_answer, at_time);
      else
        perform learning.advance_check(round.learner_id, other.question_id, item.question_id, round_id, today, at_time,
          item.used_hint, first_answer);
      end if;
    end loop;
  end loop;
  update learning.attempts set reflected_at = now() where id = round_id;
end $$;

-- A right answer on or after the due day moves the check one step: 3, 7, 30 days, then settled (6.2).
create function learning.advance_check(who uuid, missed text, asked text, round uuid, today date,
  at_time timestamptz, hinted boolean, first_answer boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update learning.weak_items w set step = w.step + 1,
      state = case when w.step + 1 >= 4 then 'settled' else 'checking' end,
      due_date = case w.step + 1 when 1 then today + 3 when 2 then today + 7 when 3 then today + 30 end
    where w.learner_id = who and w.question_id = missed and w.state = 'checking' and w.due_date <= today;
  if found then
    insert into learning.weak_events (learner_id, question_id, attempt_id, kind, asked_question_id, used_hint, first_time, at)
      values (who, missed, round, 'confirmed', asked, hinted, first_answer, at_time);
  end if;
end $$;

-- The server calls this in the transaction that confirms a round, for the player it has named.
create function learning.reflect_attempt(round_id uuid) returns void language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from learning.attempts a
      where a.id = round_id and a.learner_id::text = current_setting('kazu.learner', true)) then
    perform learning.apply_attempt(round_id);
  end if;
end $$;

-- The named player's missed questions that can be asked now: published and not stopped. The
-- place it was missed in is preferred, else the first other place that still publishes it.
create function learning.growth_weak()
returns table (question_id text, source_stage_id text, stage_id text, version_id bigint, unit_id text,
  unit_name text, grade_id text, unit_position integer, pattern text, opened_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select w.question_id, w.source_stage_id, p.stage_id, p.version_id, u.id, u.name, u.grade_id, u.position,
      p.pattern, w.opened_at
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
    where w.learner_id::text = current_setting('kazu.learner', true) and w.state = 'open'
    order by w.opened_at, w.question_id
$$;

revoke all on function learning.apply_attempt(uuid), learning.advance_check(uuid, text, text, uuid, date, timestamptz, boolean, boolean),
  learning.reflect_attempt(uuid), learning.growth_weak() from public, anon, authenticated, service_role;
grant execute on function learning.reflect_attempt(uuid) to kazu_play, kazu_member_play;
grant execute on function learning.growth_weak() to kazu_member_play;

-- A round of the growth path has no stage, so it is left out of the administrator's progress.
create or replace function question_catalog.admin_learner(target uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'player_id', p.id, 'email', u.email, 'nickname', p.nickname, 'grade', p.grade,
    'grade_set_at', coalesce(p.grade_updated_at, p.created_at), 'start_grade', p.start_grade, 'slot', p.slot,
    'membership', a.membership, 'account_registered_at', a.created_at, 'registered_at', p.created_at,
    'pin_set', p.pin_hash is not null,
    'progress', coalesce((select jsonb_agg(jsonb_build_object('stage_id', s.stage_id,
        'best_correct', s.best_correct, 'perfect', s.perfect, 'updated_at', s.updated_at) order by s.updated_at desc)
      from (select stage_id, best_correct::int as best_correct, perfect, updated_at
          from learner_accounts.stage_progress where player_id = p.id
        union all
        -- Rounds the server judged, under the question stage id.
        select r.stage_id, max(r.correct * 10 / r.total)::int, bool_or(r.correct = r.total and not exists
          (select 1 from learning.attempt_answers a where a.attempt_id = r.attempt_id and a.used_hint)), max(r.confirmed_at)
          from learning.results r where r.learner_id = p.learner_id and r.stage_id is not null group by r.stage_id) s), '[]'::jsonb))
  from learner_accounts.players p
  join learner_accounts.accounts a on a.user_id = p.user_id
  join auth.users u on u.id = a.user_id
  where p.id = target
$$;

-- Beginning again removes the growth path's records with the rounds (DD_GROWTH 3.1).
create or replace function learner_accounts.restart_adventure(target uuid, island text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  own learner_accounts.players%rowtype;
begin
  if island is not null and island !~ '^(preschool|e[1-6]|j[1-3]|h[1-3])$' then
    return false;
  end if;
  select * into own from learner_accounts.players p
    where p.id = target and p.user_id::text = current_setting('kazu.learner_user_id', true)
      and p.relation in ('self', 'child') and p.state = 'active' and p.delete_requested_at is null
    for update;
  if not found or exists (select 1 from learner_accounts.accounts a where a.user_id = own.user_id and a.delete_requested_at is not null) then
    return false;
  end if;
  -- Choosing the start again needs a learning record to hold it.
  if own.learner_id is null then
    update learner_accounts.players set learner_id = learner_accounts.new_learner() where id = own.id returning learner_id into own.learner_id;
  end if;
  perform 1 from learning.learners l where l.id = own.learner_id for update;
  -- The questions, answers, drafts and results of an attempt go with it.
  delete from learning.attempts where learner_id = own.learner_id;
  delete from learning.departures where learner_id = own.learner_id;
  delete from learning.weak_items where learner_id = own.learner_id;
  delete from learning.weak_events where learner_id = own.learner_id;
  delete from learning.question_stats where learner_id = own.learner_id;
  update learning.learners set start_grade = null where id = own.learner_id;
  delete from learner_accounts.stage_progress where user_id = own.user_id and player_id = own.id;
  update learner_accounts.players set start_grade = coalesce(island, start_grade), start_pending = (island is null),
    record_epoch = record_epoch + 1 where id = own.id;
  -- A screen still showing this player has to choose it again.
  update learner_accounts.sessions set player_id = null where user_id = own.user_id and player_id = own.id;
  -- The count the player begins with: everything counted lower was removed.
  insert into learner_accounts.restarts(user_id, player_id, epoch) values (own.user_id, own.id, own.record_epoch + 1);
  return true;
end $$;

-- The rounds finished before this, entered once in the order they were finished (DD_GROWTH 3.2).
-- The made-up accounts of the development database are left out (owner, 2027-01-02).
do $$
declare
  one uuid;
begin
  for one in select a.id from learning.attempts a
    where a.status = 'confirmed' and a.reflected_at is null
      and not exists (select 1 from learner_accounts.players p join auth.users u on u.id = p.user_id
        where p.learner_id = a.learner_id and u.raw_app_meta_data->>'kazu_test_seed' is not null)
    order by a.ended_at, a.started_at
  loop
    perform learning.apply_attempt(one);
  end loop;
end $$;
