-- A player's "this question looks wrong" (DD_QUESTION_REPORT 1). One function is the only way
-- the game adds a report. No row and no column is removed.
-- question_catalog.reports keeps: the question, the version shown (fingerprint), the reason
-- (category), the optional note (body), the kind of device and the day. No player number.

create index reports_from_players_by_day on question_catalog.reports (reported_at) where source = 'user';

create function question_catalog.add_report(target_attempt uuid, target_seq integer, reason text, note text, device_kind text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  item record;
  today timestamptz := date_trunc('day', now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo';
begin
  if reason is null or reason not in ('answer', 'text', 'figure', 'other') or note is null or length(note) > 200
    or device_kind is null or device_kind !~ '^(ios|android|windows|mac|other)/(app|web)$' then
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
revoke all on function question_catalog.add_report(uuid, integer, text, text, text) from public, anon, authenticated, service_role;
grant execute on function question_catalog.add_report(uuid, integer, text, text, text) to kazu_play, kazu_member_play;
