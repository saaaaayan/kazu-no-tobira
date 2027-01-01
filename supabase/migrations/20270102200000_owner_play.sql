-- A question the owner answered while playing on their own registered device counts as checked by
-- the owner, for that version and that device size (DECISIONS: 「開発で遊んで進んだ問題は本人確認OK」).
-- Kept apart from question_approvals, where one OK can approve a whole kind. Only new tables and one
-- function: no row, column or existing grant is changed. The server uses them on the development site only.
create table question_catalog.owner_devices (
  id uuid primary key default gen_random_uuid(),
  -- The SHA-256 of the key the device keeps. The key itself is never stored.
  secret_hash text not null unique check (secret_hash ~ '^[a-f0-9]{64}$'),
  registered_by uuid not null,
  registered_at timestamptz not null default now(),
  removed_at timestamptz
);
create table question_catalog.owner_plays (
  question_id text not null check (length(question_id) <= 120),
  fingerprint text not null,
  review_mark text not null,
  screen_mark text not null,
  device text not null check (device in ('phone', 'pc')),
  owner_device uuid not null references question_catalog.owner_devices (id),
  played_at timestamptz not null default now(),
  primary key (question_id, review_mark, screen_mark, device)
);
alter table question_catalog.owner_devices enable row level security;
alter table question_catalog.owner_plays enable row level security;
revoke all on question_catalog.owner_devices, question_catalog.owner_plays from public, anon, authenticated, service_role;
grant select, insert on question_catalog.owner_devices to kazu_catalog_review;
grant update (removed_at) on question_catalog.owner_devices to kazu_catalog_review;
grant select on question_catalog.owner_plays to kazu_catalog_review;
create policy review_read_owner_devices on question_catalog.owner_devices for select to kazu_catalog_review using (true);
create policy review_add_owner_devices on question_catalog.owner_devices for insert to kazu_catalog_review with check (true);
create policy review_remove_owner_devices on question_catalog.owner_devices for update to kazu_catalog_review using (true) with check (true);
create policy review_read_owner_plays on question_catalog.owner_plays for select to kazu_catalog_review using (true);

-- The only way a play is written. It takes nothing on trust but the screen size: the key must be a
-- registered one, and the question and its version come from the answered place of the caller's own round.
create function question_catalog.record_owner_play(target_attempt uuid, target_seq integer, key_hash text, device_kind text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  owner uuid;
  item record;
begin
  if device_kind is null or device_kind not in ('phone', 'pc') then return false; end if;
  select d.id into owner from question_catalog.owner_devices d where d.secret_hash = key_hash and d.removed_at is null;
  if owner is null then return false; end if;
  select i.question_id, v.fingerprint, v.review_mark, v.screen_mark into item
    from learning.attempts a
    join learning.attempt_items i on i.attempt_id = a.id
    join question_catalog.versions v on v.version_id = i.version_id
    where a.id = target_attempt and a.learner_id::text = current_setting('kazu.learner', true)
      and i.seq = target_seq
      -- A guest's own round only, proved with the guest's key.
      and exists (select 1 from learning.learners l where l.id = a.learner_id
        and l.secret_hash is not null and l.secret_hash = current_setting('kazu.secret', true))
      and exists (select 1 from learning.attempt_answers r where r.attempt_id = a.id and r.seq = i.seq);
  if not found or item.review_mark is null or item.screen_mark is null then return false; end if;
  insert into question_catalog.owner_plays (question_id, fingerprint, review_mark, screen_mark, device, owner_device)
    values (item.question_id, item.fingerprint, item.review_mark, item.screen_mark, device_kind, owner)
    on conflict (question_id, review_mark, screen_mark, device)
    do update set played_at = now(), owner_device = excluded.owner_device;
  return true;
end $$;
revoke all on function question_catalog.record_owner_play(uuid, integer, text, text) from public, anon, authenticated, service_role;
grant execute on function question_catalog.record_owner_play(uuid, integer, text, text) to kazu_play;
