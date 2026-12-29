-- Removing expired players stays quick: an index for the results of one player, and few at a time.
create index results_by_learner on learning.results (learner_id);
create or replace function learning.purge_expired() returns integer language sql security definer set search_path = ''
as $$
  with gone as (
    delete from learning.learners where id in (
      select id from learning.learners where last_used_at < now() - interval '90 days'
      order by last_used_at limit 10 for update skip locked)
    returning 1)
  select count(*)::integer from gone
$$;
