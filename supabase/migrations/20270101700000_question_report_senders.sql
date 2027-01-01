-- Reports from rounds the server does not record, and blocking a sender (DD_QUESTION_REPORT 1, 1.1).
-- sender is a code made from the guest's key or the account, never the key, the account or a name;
-- it only tells which reports came from the same place. No row and no column is removed.
alter table question_catalog.reports alter column question_id drop not null;
alter table question_catalog.reports add column sender text check (sender ~ '^[a-f0-9]{16}$');
-- What the device says it showed. The server cannot check it, so it is kept apart and bounded.
alter table question_catalog.reports add column content text check (length(content) <= 4000);
alter table question_catalog.reports add constraint reports_name_the_question
  check (question_id is not null or (source = 'user' and content is not null));

create table question_catalog.report_blocks (
  sender text primary key check (sender ~ '^[a-f0-9]{16}$'),
  blocked_at timestamptz not null default now()
);
alter table question_catalog.report_blocks enable row level security;
revoke all on question_catalog.report_blocks from public, anon, authenticated, service_role;
grant select, insert, delete on question_catalog.report_blocks to kazu_catalog_review;
create policy review_blocks on question_catalog.report_blocks for all to kazu_catalog_review using (true) with check (true);

-- The one place a player's report is written. Only the two functions below call it.
create function question_catalog.keep_report(of_question text, of_fingerprint text, shown text, reason text, note text, device_kind text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  from_sender text;
  today timestamptz := date_trunc('day', now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo';
begin
  if reason is null or reason not in ('answer', 'text', 'figure', 'other') or note is null or length(note) > 200
    or device_kind is null or device_kind !~ '^(ios|android|windows|mac|other)/(app|web)( (safari|chrome|edge|firefox|samsung|other)[0-9]{0,4} ([0-9]{2,5}x[0-9]{2,5}|-) ([0-9]{1,3}[.][0-9]{1,3}[.][0-9]{1,4}|-))?$' then
    return 'invalid';
  end if;
  -- The same proof the row policies ask for: the guest's own key, or the account's own player.
  select left(encode(sha256(convert_to('report:' || coalesce(l.secret_hash, nullif(current_setting('kazu.learner_user_id', true), '')), 'UTF8')), 'hex'), 16)
    into from_sender from learning.learners l
    where l.id::text = current_setting('kazu.learner', true)
      and ((l.secret_hash is not null and l.secret_hash = current_setting('kazu.secret', true))
        or (l.secret_hash is null and learning.own_learner(l.id)));
  if from_sender is null then return 'unknown'; end if;
  -- A blocked sender is answered as usual and nothing is kept.
  if exists (select 1 from question_catalog.report_blocks b where b.sender = from_sender) then return 'saved'; end if;
  -- Anyone may play, so the number of reports kept in a day is bounded.
  perform pg_advisory_xact_lock(75419824);
  if (select count(*) from question_catalog.reports r where r.source = 'user' and r.reported_at = today) >= 500 then
    return 'full';
  end if;
  insert into question_catalog.reports (question_id, fingerprint, content, source, category, body, device, sender, reported_at)
    values (of_question, of_fingerprint, shown, 'user', reason, note, device_kind, from_sender, today);
  return 'saved';
end $$;
revoke all on function question_catalog.keep_report(text, text, text, text, text, text) from public, anon, authenticated, service_role;

create or replace function question_catalog.add_report(target_attempt uuid, target_seq integer, reason text, note text, device_kind text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  item record;
begin
  -- Only a question already shown in a round of the player named for this transaction.
  select i.question_id, v.fingerprint into item
    from learning.attempts a
    join learning.attempt_items i on i.attempt_id = a.id
    join question_catalog.versions v on v.version_id = i.version_id
    where a.id = target_attempt and a.learner_id::text = current_setting('kazu.learner', true)
      and i.seq = target_seq
      -- Checked first, so that nothing is told about another player's round.
      and exists (select 1 from learning.learners l where l.id = a.learner_id
        and ((l.secret_hash is not null and l.secret_hash = current_setting('kazu.secret', true))
          or (l.secret_hash is null and learning.own_learner(l.id))))
      and i.seq <= (select count(*) from learning.attempt_answers r where r.attempt_id = a.id);
  if not found then return 'unknown'; end if;
  return question_catalog.keep_report(item.question_id, item.fingerprint, null, reason, note, device_kind);
end $$;

create function question_catalog.add_device_report(shown text, reason text, note text, device_kind text)
returns text language plpgsql security definer set search_path = ''
as $$
begin
  if shown is null or length(shown) < 2 or length(shown) > 4000 then return 'invalid'; end if;
  return question_catalog.keep_report(null, null, shown, reason, note, device_kind);
end $$;
revoke all on function question_catalog.add_device_report(text, text, text, text) from public, anon, authenticated, service_role;
grant execute on function question_catalog.add_device_report(text, text, text, text) to kazu_play, kazu_member_play;
