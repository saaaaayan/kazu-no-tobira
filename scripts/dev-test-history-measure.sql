-- DEVELOPMENT ONLY. Sizes, and the time of the database's part of the main screens (best of five,
-- inside the database: no network, no server function). The player is the one with the most results.
create or replace function pg_temp.best(statement text) returns numeric language plpgsql as $$
declare started timestamptz; took numeric; least_ numeric;
begin
  for n in 1..5 loop
    started := clock_timestamp();
    execute statement;
    took := extract(epoch from clock_timestamp() - started) * 1000;
    least_ := least(coalesce(least_, took), took);
  end loop;
  return round(least_, 2);
end $$;
create or replace function pg_temp.measure() returns json language plpgsql as $$
declare
  learner uuid; who uuid; account uuid; attempt uuid; rounds bigint; times json; results_ms numeric; map_ms numeric; today_ms numeric; open_ms numeric; answer_ms numeric;
  list_ms numeric; detail_ms numeric; players_ms numeric; start_ms numeric;
begin
  select r.learner_id, count(*) into learner, rounds from learning.results r group by r.learner_id order by count(*) desc limit 1;
  select p.id, p.user_id into who, account from learner_accounts.players p where p.learner_id = learner;
  if who is null then select p.id, p.user_id, p.learner_id into who, account, learner from learner_accounts.players p where p.learner_id is not null limit 1; end if;
  select a.id into attempt from learning.attempts a where a.learner_id = learner order by a.started_at desc limit 1;
  players_ms := pg_temp.best(format('select * from learner_accounts.players where user_id = %L', account));
  list_ms := pg_temp.best('select * from question_catalog.admin_learners()');
  detail_ms := pg_temp.best(format('select question_catalog.admin_learner(%L)', who));
  -- As the signed-in player, with the read rules the game's server works under.
  perform set_config('kazu.learner', learner::text, true);
  set local role kazu_member_play;
  map_ms := pg_temp.best(format($q$select r.stage_id, max(r.correct * 10 / r.total)::int,
      bool_or(r.correct = r.total and not exists (select 1 from learning.attempt_answers a where a.attempt_id = r.attempt_id and a.used_hint)), max(r.confirmed_at)
    from learning.results r where r.learner_id = %L group by r.stage_id$q$, learner));
  today_ms := pg_temp.best(format($q$select count(*) from learning.attempts where learner_id = %L and started_at > now() - interval '24 hours'$q$, learner));
  open_ms := pg_temp.best(format($q$select a.id, i.seq, v.payload_text, r.is_correct from learning.attempts a
    join learning.attempt_items i on i.attempt_id = a.id join question_catalog.versions v on v.version_id = i.version_id
    left join learning.attempt_answers r on r.attempt_id = a.id and r.seq = i.seq
    where a.learner_id = %L and a.status = 'in_progress' order by i.seq$q$, learner));
  answer_ms := case when attempt is null then null else pg_temp.best(format($q$select a.stage_id, v.payload_text, r.input, r.is_correct from learning.attempts a
    join learning.attempt_items i on i.attempt_id = a.id join question_catalog.versions v on v.version_id = i.version_id
    left join learning.attempt_answers r on r.attempt_id = a.id and r.seq = i.seq
    where a.id = %L and a.learner_id = %L and i.seq = 0$q$, attempt, learner)) end;
  reset role;
  return json_build_object(
    'db_mb', round(pg_database_size(current_database()) / 1048576.0, 1),
    'tables', (select json_agg(json_build_object('t', c.relname, 'rows', (xpath('/row/n/text()', query_to_xml(format('select count(*) n from learning.%I', c.relname), false, true, '')))[1]::text::bigint,
        'mb', round(pg_total_relation_size(c.oid) / 1048576.0, 2), 'index_mb', round(pg_indexes_size(c.oid) / 1048576.0, 2)) order by pg_total_relation_size(c.oid) desc)
      from pg_class c where c.relnamespace = 'learning'::regnamespace and c.relkind = 'r' and c.relname like any(array['attempt%', 'results', 'learners'])),
    'heaviest_rounds', rounds,
    'ms', json_build_object('player_select', players_ms, 'map_progress', map_ms, 'start_today_count', today_ms, 'start_open_round', open_ms,
      'answer_read', answer_ms, 'admin_list', list_ms, 'admin_detail', detail_ms));
end $$;
select pg_temp.measure() as result;
