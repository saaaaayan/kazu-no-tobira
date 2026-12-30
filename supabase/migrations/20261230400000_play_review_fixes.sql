-- Fixes from the independent review (2026-12-30).

-- The play role no longer deletes players or sees other players' expired rows.
-- Expired players are removed only by this function, a few at a time.
revoke delete on learning.learners from kazu_play;
drop policy own on learning.learners;
create policy own on learning.learners for all to kazu_play
  using (id::text = current_setting('kazu.learner', true) or secret_hash = current_setting('kazu.secret', true))
  with check (id::text = current_setting('kazu.learner', true));
create index learners_last_used on learning.learners (last_used_at);
create function learning.purge_expired() returns integer language sql security definer set search_path = ''
as $$
  with gone as (
    delete from learning.learners where id in (
      select id from learning.learners where last_used_at < now() - interval '90 days'
      order by last_used_at limit 100 for update skip locked)
    returning 1)
  select count(*)::integer from gone
$$;
revoke all on function learning.purge_expired() from public;
grant execute on function learning.purge_expired() to kazu_play;

-- A finished or given-up attempt cannot be rewritten.
drop policy own on learning.attempts;
create policy own_read on learning.attempts for select to kazu_play
  using (learner_id::text = current_setting('kazu.learner', true));
create policy own_start on learning.attempts for insert to kazu_play
  with check (learner_id::text = current_setting('kazu.learner', true));
create policy own_finish on learning.attempts for update to kazu_play
  using (learner_id::text = current_setting('kazu.learner', true) and status = 'in_progress')
  with check (learner_id::text = current_setting('kazu.learner', true));
revoke update on learning.attempts from kazu_play;
grant update (status, ended_at) on learning.attempts to kazu_play;
create index attempts_by_learner on learning.attempts (learner_id, started_at);

alter table learning.attempts add constraint attempts_owner unique (id, learner_id);
alter table learning.results
  add constraint results_owner foreign key (attempt_id, learner_id) references learning.attempts (id, learner_id) on delete cascade,
  add constraint results_count check (correct <= total);
