-- Guest records move to a registered player, and registered players play through the server
-- (stage 3 of the approved implementation design). No row and no column is removed.

-- The guest role reaches only records that still belong to a device key.
drop policy own on learning.learners;
create policy own on learning.learners for all to kazu_play
  using (secret_hash is not null
    and (id::text = current_setting('kazu.learner', true) or secret_hash = current_setting('kazu.secret', true)))
  with check (secret_hash is not null and id::text = current_setting('kazu.learner', true));
alter policy own_read on learning.attempts using (learner_id::text = current_setting('kazu.learner', true)
  and exists (select 1 from learning.learners l where l.id = learner_id));
alter policy own_start on learning.attempts with check (learner_id::text = current_setting('kazu.learner', true)
  and exists (select 1 from learning.learners l where l.id = learner_id));
alter policy own_finish on learning.attempts using (learner_id::text = current_setting('kazu.learner', true)
  and status = 'in_progress' and exists (select 1 from learning.learners l where l.id = learner_id));
alter policy own on learning.results
  using (learner_id::text = current_setting('kazu.learner', true)
    and exists (select 1 from learning.learners l where l.id = learner_id))
  with check (learner_id::text = current_setting('kazu.learner', true)
    and exists (select 1 from learning.learners l where l.id = learner_id));

-- The registered role reaches only the records its account's players point to.
create role kazu_member_play nologin noinherit;
grant kazu_member_play to postgres;
grant usage on schema learning, question_catalog to kazu_member_play;

create function learning.own_learner(target uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from learner_accounts.players p
  where p.learner_id = target and p.user_id::text = current_setting('kazu.learner_user_id', true)) $$;
revoke all on function learning.own_learner(uuid) from public, anon, authenticated, service_role;
grant execute on function learning.own_learner(uuid) to kazu_member_play;

grant select on learning.learners to kazu_member_play;
grant update (last_used_at) on learning.learners to kazu_member_play;
grant select, insert on learning.attempts, learning.attempt_items, learning.attempt_answers, learning.results to kazu_member_play;
grant update (status, ended_at) on learning.attempts to kazu_member_play;
grant select on question_catalog.versions, question_catalog.suspensions, question_catalog.stages to kazu_member_play;

create policy member on learning.learners for all to kazu_member_play
  using (id::text = current_setting('kazu.learner', true) and learning.own_learner(id))
  with check (id::text = current_setting('kazu.learner', true) and learning.own_learner(id));
create policy member_read on learning.attempts for select to kazu_member_play
  using (learner_id::text = current_setting('kazu.learner', true) and learning.own_learner(learner_id));
create policy member_start on learning.attempts for insert to kazu_member_play
  with check (learner_id::text = current_setting('kazu.learner', true) and learning.own_learner(learner_id));
create policy member_finish on learning.attempts for update to kazu_member_play
  using (learner_id::text = current_setting('kazu.learner', true) and status = 'in_progress' and learning.own_learner(learner_id))
  with check (learner_id::text = current_setting('kazu.learner', true) and learning.own_learner(learner_id));
create policy member on learning.attempt_items for all to kazu_member_play
  using (exists (select 1 from learning.attempts a where a.id = attempt_id))
  with check (exists (select 1 from learning.attempts a where a.id = attempt_id));
create policy member on learning.attempt_answers for all to kazu_member_play
  using (exists (select 1 from learning.attempts a where a.id = attempt_id))
  with check (exists (select 1 from learning.attempts a where a.id = attempt_id));
create policy member on learning.results for all to kazu_member_play
  using (learner_id::text = current_setting('kazu.learner', true) and learning.own_learner(learner_id))
  with check (learner_id::text = current_setting('kazu.learner', true) and learning.own_learner(learner_id));
create policy member_read_versions on question_catalog.versions for select to kazu_member_play
  using (exists (select 1 from learning.attempt_items i where i.version_id = versions.version_id));
create policy member_read_suspensions on question_catalog.suspensions for select to kazu_member_play using (true);
create policy member_read_stages on question_catalog.stages for select to kazu_member_play using (true);

-- Takes a guest's record for a new player: only a key used within ninety days whose record
-- nobody has yet. The key stops working in the same transaction as the player is made.
create function learner_accounts.claim_guest_learner(key_hash text) returns uuid language sql security definer set search_path = ''
as $$
  update learning.learners l set secret_hash = null, last_used_at = now()
  where l.secret_hash = key_hash and l.last_used_at >= now() - interval '90 days'
    and not exists (select 1 from learner_accounts.players p where p.learner_id = l.id)
  returning l.id
$$;
revoke all on function learner_accounts.claim_guest_learner(text) from public, anon, authenticated, service_role;
grant execute on function learner_accounts.claim_guest_learner(text) to kazu_learner_api;

-- The administrator's list counts the rounds the server recorded as play, too.
create or replace function question_catalog.admin_learners()
returns table (player_id uuid, email text, nickname text, grade text, grade_set_at timestamptz,
  registered_at timestamptz, last_played_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  -- An account that has no player yet is listed too, with an empty player.
  select p.id, u.email::text, p.nickname, p.grade, coalesce(p.grade_updated_at, p.created_at),
    coalesce(p.created_at, a.created_at),
    greatest((select max(s.updated_at) from learner_accounts.stage_progress s where s.player_id = p.id),
      (select max(r.confirmed_at) from learning.results r where r.learner_id = p.learner_id))
  from learner_accounts.accounts a
  join auth.users u on u.id = a.user_id
  left join learner_accounts.players p on p.user_id = a.user_id
  order by coalesce(p.created_at, a.created_at) desc, p.slot
  limit 2000
$$;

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
          from learning.results r where r.learner_id = p.learner_id group by r.stage_id) s), '[]'::jsonb))
  from learner_accounts.players p
  join learner_accounts.accounts a on a.user_id = p.user_id
  join auth.users u on u.id = a.user_id
  where p.id = target
$$;
