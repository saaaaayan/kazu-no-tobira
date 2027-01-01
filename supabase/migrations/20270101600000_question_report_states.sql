-- How far the owner has got with each report from players (DD_QUESTION_REPORT 1).
-- The state column is already there ('open'). No row and no column is removed.
alter table question_catalog.reports add constraint reports_player_state
  check (source <> 'user' or state in ('open', 'checking', 'fix', 'fixed', 'wontfix'));

-- The administrator's function may change the state of a player's report, and nothing else of it.
grant update (state, closed_at) on question_catalog.reports to kazu_catalog_review;
create policy review_set_report_state on question_catalog.reports for update to kazu_catalog_review
  using (source = 'user') with check (source = 'user');

-- The device kind may now carry where it was played, so that a report can be followed up:
-- the browser's name and major version, the screen size and the game's version. The browser's
-- long name for itself is still not kept. Only the format check changes; the grants stay.
create or replace function question_catalog.add_report(target_attempt uuid, target_seq integer, reason text, note text, device_kind text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  item record;
  today timestamptz := date_trunc('day', now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo';
begin
  if reason is null or reason not in ('answer', 'text', 'figure', 'other') or note is null or length(note) > 200
    or device_kind is null or device_kind !~ '^(ios|android|windows|mac|other)/(app|web)( (safari|chrome|edge|firefox|samsung|other)[0-9]{0,4} ([0-9]{2,5}x[0-9]{2,5}|-) ([0-9]{1,3}[.][0-9]{1,3}[.][0-9]{1,4}|-))?$' then
    return 'invalid';
  end if;
  -- Only a question already shown in a round of the player named for this transaction.
  select i.question_id, v.fingerprint into item
    from learning.attempts a
    join learning.attempt_items i on i.attempt_id = a.id
    join question_catalog.versions v on v.version_id = i.version_id
    where a.id = target_attempt and a.learner_id::text = current_setting('kazu.learner', true)
      and i.seq = target_seq
      -- The same proof the row policies ask for: the guest's own key, or the account's own player.
      and exists (select 1 from learning.learners l where l.id = a.learner_id
        and ((l.secret_hash is not null and l.secret_hash = current_setting('kazu.secret', true))
          or (l.secret_hash is null and learning.own_learner(l.id))))
      and i.seq <= (select count(*) from learning.attempt_answers r where r.attempt_id = a.id);
  if not found then return 'unknown'; end if;
  -- Anyone may play, so the number of reports kept in a day is bounded.
  perform pg_advisory_xact_lock(75419824);
  if (select count(*) from question_catalog.reports r where r.source = 'user' and r.reported_at = today) >= 500 then
    return 'full';
  end if;
  insert into question_catalog.reports (question_id, fingerprint, source, category, body, device, reported_at)
    values (item.question_id, item.fingerprint, 'user', reason, note, device_kind, today);
  return 'saved';
end $$;
