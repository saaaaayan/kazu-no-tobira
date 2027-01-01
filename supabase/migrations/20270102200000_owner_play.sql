-- A question the owner answered in play counts as checked by the owner, for that version and that
-- device size (DECISIONS 「開発で遊んで進んだ問題は本人確認OK」, extended to every environment).
-- Two ways only: a guest on a browser the owner registered, or a player the administrator marked for
-- checking questions. Kept apart from question_approvals, where one OK can approve a whole kind.
-- Only new tables and functions: no existing row, column or grant is changed.
create table question_catalog.owner_devices (
  id uuid primary key default gen_random_uuid(),
  -- The SHA-256 of the key the device keeps. The key itself is never stored.
  secret_hash text not null unique check (secret_hash ~ '^[a-f0-9]{64}$'),
  name text not null check (length(name) between 1 and 40),
  kind text not null check (kind in ('phone', 'pc')),
  registered_by text not null,
  registered_at timestamptz not null default now(),
  last_used_at timestamptz,
  removed_at timestamptz,
  -- Set when a browser is removed as not the owner's own: its plays stop counting.
  plays_void boolean not null default false
);
-- A code the administrator makes to add another browser without logging in there. One use, ten minutes.
create table question_catalog.owner_invites (
  code_hash text primary key check (code_hash ~ '^[a-f0-9]{64}$'),
  name text check (length(name) between 1 and 40),
  created_by text not null,
  expires_at timestamptz not null,
  -- Wrong codes tried while this one was open; it is dropped at twenty.
  failures integer not null default 0
);
create table question_catalog.owner_plays (
  question_id text not null check (length(question_id) <= 120),
  fingerprint text not null,
  review_mark text not null,
  screen_mark text not null,
  device text not null check (device in ('phone', 'pc')),
  -- Empty for a player marked for checking questions.
  owner_device uuid references question_catalog.owner_devices (id),
  played_at timestamptz not null default now(),
  primary key (question_id, review_mark, screen_mark, device)
);
create table learner_accounts.question_check_players (
  player_id uuid primary key references learner_accounts.players(id) on delete cascade,
  set_by text not null,
  set_at timestamptz not null default now()
);
alter table question_catalog.owner_devices enable row level security;
alter table question_catalog.owner_invites enable row level security;
alter table question_catalog.owner_plays enable row level security;
alter table learner_accounts.question_check_players enable row level security;
revoke all on question_catalog.owner_devices, question_catalog.owner_invites, question_catalog.owner_plays,
  learner_accounts.question_check_players from public, anon, authenticated, service_role;
grant select, insert on question_catalog.owner_devices to kazu_catalog_review;
grant update (name, kind, removed_at, plays_void) on question_catalog.owner_devices to kazu_catalog_review;
grant select, insert, delete on question_catalog.owner_invites to kazu_catalog_review;
grant select on question_catalog.owner_plays to kazu_catalog_review;
create policy review_read_owner_devices on question_catalog.owner_devices for select to kazu_catalog_review using (true);
create policy review_add_owner_devices on question_catalog.owner_devices for insert to kazu_catalog_review with check (true);
create policy review_change_owner_devices on question_catalog.owner_devices for update to kazu_catalog_review using (true) with check (true);
create policy review_owner_invites on question_catalog.owner_invites for all to kazu_catalog_review using (true) with check (true);
create policy review_read_owner_plays on question_catalog.owner_plays for select to kazu_catalog_review using (true);

-- The one place a play is written. Only the two functions below call it; they have already
-- checked whose round it is. The question and its version come from the answered places themselves.
create function question_catalog.keep_owner_plays(target_attempt uuid, seqs integer[], device_kind text, owner uuid)
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  kept integer;
begin
  insert into question_catalog.owner_plays (question_id, fingerprint, review_mark, screen_mark, device, owner_device)
    select distinct on (i.question_id, v.review_mark, v.screen_mark)
        i.question_id, v.fingerprint, v.review_mark, v.screen_mark, device_kind, owner
      from learning.attempt_items i
      join question_catalog.versions v on v.version_id = i.version_id and v.question_id = i.question_id
      join learning.attempt_answers r on r.attempt_id = i.attempt_id and r.seq = i.seq
      -- A place left unanswered in a test is recorded as an empty answer, and is not a play.
      where i.attempt_id = target_attempt and i.seq = any(seqs) and r.input <> ''
        and v.review_mark is not null and v.screen_mark is not null
    on conflict (question_id, review_mark, screen_mark, device)
    do update set played_at = now(), owner_device = excluded.owner_device, fingerprint = excluded.fingerprint;
  get diagnostics kept = row_count;
  return kept;
end $$;
revoke all on function question_catalog.keep_owner_plays(uuid, integer[], text, uuid) from public, anon, authenticated, service_role;

-- A guest on a registered browser.
create function question_catalog.record_owner_play(target_attempt uuid, seqs integer[], key_hash text, device_kind text)
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  owner uuid;
begin
  if device_kind is null or device_kind not in ('phone', 'pc') then return 0; end if;
  select d.id into owner from question_catalog.owner_devices d where d.secret_hash = key_hash and d.removed_at is null;
  if owner is null then return 0; end if;
  -- A guest's own round only, proved with the guest's key.
  if not exists (select 1 from learning.attempts a join learning.learners l on l.id = a.learner_id
    where a.id = target_attempt and a.learner_id::text = current_setting('kazu.learner', true)
      and l.secret_hash is not null and l.secret_hash = current_setting('kazu.secret', true)) then return 0; end if;
  update question_catalog.owner_devices set last_used_at = now() where id = owner;
  return question_catalog.keep_owner_plays(target_attempt, seqs, device_kind, owner);
end $$;
revoke all on function question_catalog.record_owner_play(uuid, integer[], text, text) from public, anon, authenticated, service_role;
grant execute on function question_catalog.record_owner_play(uuid, integer[], text, text) to kazu_play;

-- A signed-in player the administrator marked.
create function question_catalog.record_member_check_play(target_attempt uuid, seqs integer[], device_kind text)
returns integer language plpgsql security definer set search_path = ''
as $$
begin
  if device_kind is null or device_kind not in ('phone', 'pc') then return 0; end if;
  if not exists (select 1 from learning.attempts a
    join learner_accounts.players p on p.learner_id = a.learner_id
    join learner_accounts.question_check_players c on c.player_id = p.id
    where a.id = target_attempt and a.learner_id::text = current_setting('kazu.learner', true)
      and learning.own_learner(a.learner_id)) then return 0; end if;
  return question_catalog.keep_owner_plays(target_attempt, seqs, device_kind, null);
end $$;
revoke all on function question_catalog.record_member_check_play(uuid, integer[], text) from public, anon, authenticated, service_role;
grant execute on function question_catalog.record_member_check_play(uuid, integer[], text) to kazu_member_play;

-- Another browser registers itself with the code. Nothing is told apart from yes or no.
create function question_catalog.use_owner_invite(wanted_code text, key_hash text, default_name text, device_kind text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  invite record;
begin
  -- One at a time, so that tries cannot pass the limits together.
  perform pg_advisory_xact_lock(75419825);
  delete from question_catalog.owner_invites where expires_at < now();
  select * into invite from question_catalog.owner_invites where code_hash = wanted_code;
  if not found then
    update question_catalog.owner_invites set failures = failures + 1;
    delete from question_catalog.owner_invites where failures >= 20;
    return false;
  end if;
  if (select count(*) from question_catalog.owner_devices where removed_at is null) >= 10 then return false; end if;
  insert into question_catalog.owner_devices (secret_hash, name, kind, registered_by)
    values (key_hash, coalesce(invite.name, left(default_name, 40)), device_kind, invite.created_by)
    on conflict (secret_hash) do update set removed_at = null, plays_void = false;
  delete from question_catalog.owner_invites where code_hash = wanted_code;
  return true;
end $$;
revoke all on function question_catalog.use_owner_invite(text, text, text, text) from public, anon, authenticated, service_role;
grant execute on function question_catalog.use_owner_invite(text, text, text, text) to kazu_play;

-- The administrator marks a player for checking questions, and reads who is marked.
create function question_catalog.admin_set_question_check(target uuid, wanted boolean, actor text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from learner_accounts.players where id = target) then
    return null;
  end if;
  if wanted then
    insert into learner_accounts.question_check_players (player_id, set_by) values (target, actor)
    on conflict (player_id) do nothing;
  else
    delete from learner_accounts.question_check_players where player_id = target;
  end if;
  return wanted;
end $$;
create function question_catalog.admin_question_check_players() returns setof uuid
language sql stable security definer set search_path = ''
as $$ select player_id from learner_accounts.question_check_players $$;
revoke all on function question_catalog.admin_set_question_check(uuid, boolean, text) from public, anon, authenticated, service_role;
revoke all on function question_catalog.admin_question_check_players() from public, anon, authenticated, service_role;
grant execute on function question_catalog.admin_set_question_check(uuid, boolean, text) to kazu_catalog_review;
grant execute on function question_catalog.admin_question_check_players() to kazu_catalog_review;
