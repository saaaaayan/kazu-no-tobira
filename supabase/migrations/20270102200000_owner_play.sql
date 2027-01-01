-- A question the owner answered in play counts as checked by the owner, for that version and that
-- device size (DECISIONS 「開発で遊んで進んだ問題は本人確認OK」, extended to every environment).
-- Two ways only: a guest on a browser the administrator switched on, or a player the administrator marked for
-- checking questions. Kept apart from question_approvals, where one OK can approve a whole kind.
-- Only new tables and functions: no existing row, column or grant is changed.
-- A guest's browser the administrator switched on (or off) as the owner's own, chosen from the play
-- records by a short number the game shows. Switched on while removed_at is empty.
create table question_catalog.owner_devices (
  id uuid primary key default gen_random_uuid(),
  -- The hash of the guest key of that browser, as in learning.learners. The key is never stored.
  secret_hash text not null unique check (secret_hash ~ '^[a-f0-9]{64}$'),
  name text check (length(name) between 1 and 40),
  -- What it last played as, and what the administrator says it is when that is wrong.
  kind text check (kind in ('phone', 'pc')),
  fixed_kind text check (fixed_kind in ('phone', 'pc')),
  browser text check (length(browser) between 1 and 20),
  registered_by text not null,
  registered_at timestamptz not null default now(),
  last_used_at timestamptz,
  removed_at timestamptz
);
-- What kind of screen and browser each guest last answered on, to tell browsers apart. Nothing
-- finer than that is kept: no address, no browser version, no screen size.
create table question_catalog.guest_screens (
  learner_id uuid primary key references learning.learners on delete cascade,
  kind text not null check (kind in ('phone', 'pc')),
  browser text not null check (length(browser) between 1 and 20),
  seen_at timestamptz not null default now()
);
create index guest_screens_seen on question_catalog.guest_screens (seen_at);
create table question_catalog.owner_plays (
  question_id text not null check (length(question_id) <= 120),
  fingerprint text not null,
  review_mark text not null,
  screen_mark text not null,
  device text not null check (device in ('phone', 'pc')),
  -- Empty for a player marked for checking questions.
  owner_device uuid references question_catalog.owner_devices (id),
  -- The marked player, so that a player marked by mistake can be taken back with its plays.
  player uuid,
  played_at timestamptz not null default now(),
  primary key (question_id, review_mark, screen_mark, device)
);
create index owner_plays_by_device on question_catalog.owner_plays (owner_device);
create index owner_plays_by_player on question_catalog.owner_plays (player);
create table learner_accounts.question_check_players (
  player_id uuid primary key references learner_accounts.players(id) on delete cascade,
  set_by text not null,
  set_at timestamptz not null default now()
);
alter table question_catalog.owner_devices enable row level security;
alter table question_catalog.guest_screens enable row level security;
alter table question_catalog.owner_plays enable row level security;
alter table learner_accounts.question_check_players enable row level security;
revoke all on question_catalog.owner_devices, question_catalog.guest_screens, question_catalog.owner_plays,
  learner_accounts.question_check_players from public, anon, authenticated, service_role;
-- The administrator's function reads plays and which browsers they came from; it changes the switches
-- only through the functions below.
grant select on question_catalog.owner_devices, question_catalog.owner_plays to kazu_catalog_review;
create policy review_read_owner_devices on question_catalog.owner_devices for select to kazu_catalog_review using (true);
create policy review_read_owner_plays on question_catalog.owner_plays for select to kazu_catalog_review using (true);

-- The one place a play is written. Only the two functions below call it; they have already
-- checked whose round it is. The question and its version come from the answered places themselves.
create function question_catalog.keep_owner_plays(target_attempt uuid, seqs integer[], device_kind text, owner uuid, who uuid)
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  kept integer;
begin
  insert into question_catalog.owner_plays (question_id, fingerprint, review_mark, screen_mark, device, owner_device, player)
    select distinct on (i.question_id, v.review_mark, v.screen_mark)
        i.question_id, v.fingerprint, v.review_mark, v.screen_mark, device_kind, owner, who
      from learning.attempt_items i
      join question_catalog.versions v on v.version_id = i.version_id and v.question_id = i.question_id
      join learning.attempt_answers r on r.attempt_id = i.attempt_id and r.seq = i.seq
      -- A place left unanswered in a test is recorded as an empty answer, and is not a play.
      where i.attempt_id = target_attempt and i.seq = any(seqs) and r.input <> ''
        and v.review_mark is not null and v.screen_mark is not null
    on conflict (question_id, review_mark, screen_mark, device)
    do update set played_at = now(), owner_device = excluded.owner_device,
      player = excluded.player, fingerprint = excluded.fingerprint;
  get diagnostics kept = row_count;
  return kept;
end $$;
revoke all on function question_catalog.keep_owner_plays(uuid, integer[], text, uuid, uuid) from public, anon, authenticated, service_role;

-- A guest's answers. Says how the browser stands, so that it keeps the right key: 'current' the key it
-- plays with is switched on, 'kept' the one it kept is, 'off' the one it kept no longer is.
create function question_catalog.record_owner_play(target_attempt uuid, seqs integer[], key_hash text, device_kind text, browser_name text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  guest uuid;
  own_hash text;
  owner uuid;
  owner_hash text;
  counted text;
begin
  if device_kind is null or device_kind not in ('phone', 'pc') or browser_name is null
    or length(browser_name) not between 1 and 20 then return null; end if;
  -- A guest's own round only, proved with the guest's key.
  select l.id, l.secret_hash into guest, own_hash from learning.attempts a join learning.learners l on l.id = a.learner_id
    where a.id = target_attempt and a.learner_id::text = current_setting('kazu.learner', true)
      and l.secret_hash is not null and l.secret_hash = current_setting('kazu.secret', true);
  if guest is null then return null; end if;
  -- The key this browser plays with now, or the one it kept when it was switched on.
  select d.id, d.secret_hash, coalesce(d.fixed_kind, device_kind) into owner, owner_hash, counted from question_catalog.owner_devices d
    where d.removed_at is null and d.secret_hash in (own_hash, key_hash)
    order by (d.secret_hash = own_hash) desc limit 1;
  if owner is null then
    -- Written only when something differs or some minutes have passed: this runs with every answer.
    insert into question_catalog.guest_screens as s (learner_id, kind, browser) values (guest, device_kind, browser_name)
      on conflict (learner_id) do update set kind = excluded.kind, browser = excluded.browser, seen_at = now()
      where s.seen_at < now() - interval '5 minutes' or s.kind <> excluded.kind or s.browser <> excluded.browser;
    return case when key_hash is null then null else 'off' end;
  end if;
  update question_catalog.owner_devices set last_used_at = now(), kind = device_kind, browser = browser_name where id = owner;
  perform question_catalog.keep_owner_plays(target_attempt, seqs, counted, owner, null);
  return case when owner_hash = own_hash then 'current' else 'kept' end;
end $$;
revoke all on function question_catalog.record_owner_play(uuid, integer[], text, text, text) from public, anon, authenticated, service_role;
grant execute on function question_catalog.record_owner_play(uuid, integer[], text, text, text) to kazu_play;

-- A signed-in player the administrator marked.
create function question_catalog.record_member_check_play(target_attempt uuid, seqs integer[], device_kind text)
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  who uuid;
begin
  if device_kind is null or device_kind not in ('phone', 'pc') then return 0; end if;
  select p.id into who from learning.attempts a
    join learner_accounts.players p on p.learner_id = a.learner_id
    join learner_accounts.question_check_players c on c.player_id = p.id
    where a.id = target_attempt and a.learner_id::text = current_setting('kazu.learner', true)
      and learning.own_learner(a.learner_id);
  if who is null then return 0; end if;
  return question_catalog.keep_owner_plays(target_attempt, seqs, device_kind, null, who);
end $$;
revoke all on function question_catalog.record_member_check_play(uuid, integer[], text) from public, anon, authenticated, service_role;
grant execute on function question_catalog.record_member_check_play(uuid, integer[], text) to kazu_member_play;

-- The browsers switched on or off, and the guests who answered lately and have no switch.
create function question_catalog.admin_owner_guests() returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  -- The kind of screen and browser is only for telling a browser apart, so it is not kept long.
  delete from question_catalog.guest_screens where seen_at < now() - interval '7 days';
  return jsonb_build_object(
    'devices', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'number', upper(left(d.secret_hash, 6)),
        'name', d.name, 'on', d.removed_at is null, 'kind', coalesce(d.fixed_kind, d.kind), 'browser', d.browser,
        'registeredAt', d.registered_at, 'lastUsedAt', d.last_used_at) order by d.registered_at)
      from question_catalog.owner_devices d), '[]'),
    'guests', coalesce((select jsonb_agg(jsonb_build_object('learner', g.id, 'number', upper(left(g.secret_hash, 6)),
        'kind', g.kind, 'browser', g.browser, 'lastPlayedAt', g.seen_at,
        'answered', (select count(*) from learning.attempts a join learning.attempt_answers r on r.attempt_id = a.id
          where a.learner_id = g.id),
        'stages', (select coalesce(jsonb_agg(t.stage_id), '[]') from (select a.stage_id from learning.attempts a
          where a.learner_id = g.id group by a.stage_id order by max(a.started_at) desc limit 5) t))
        order by g.seen_at desc)
      from (select l.id, l.secret_hash, s.kind, s.browser, s.seen_at from question_catalog.guest_screens s
        join learning.learners l on l.id = s.learner_id
        where l.secret_hash is not null
          and not exists (select 1 from question_catalog.owner_devices d where d.secret_hash = l.secret_hash)
        order by s.seen_at desc limit 30) g), '[]'));
end $$;

-- Switches a browser on or off: by a guest who has no switch yet, or by the switch itself.
create function question_catalog.admin_set_owner_guest(target_learner uuid, target_device uuid, wanted boolean,
  forget boolean, label text, actor text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if target_device is not null then
    update question_catalog.owner_devices set removed_at = case when wanted then null else now() end,
      name = coalesce(label, name)
      where id = target_device;
    if not found then return false; end if;
    if not wanted and forget then delete from question_catalog.owner_plays where owner_device = target_device; end if;
    return true;
  end if;
  if not wanted then return false; end if;
  insert into question_catalog.owner_devices (secret_hash, name, kind, browser, registered_by)
    select l.secret_hash, label, s.kind, s.browser, actor from learning.learners l
      left join question_catalog.guest_screens s on s.learner_id = l.id
      where l.id = target_learner and l.secret_hash is not null
    on conflict (secret_hash) do update set removed_at = null;
  return found;
end $$;
revoke all on function question_catalog.admin_owner_guests() from public, anon, authenticated, service_role;
revoke all on function question_catalog.admin_set_owner_guest(uuid, uuid, boolean, boolean, text, text) from public, anon, authenticated, service_role;
grant execute on function question_catalog.admin_owner_guests() to kazu_catalog_review;
grant execute on function question_catalog.admin_set_owner_guest(uuid, uuid, boolean, boolean, text, text) to kazu_catalog_review;

-- Says what a switched browser counts as (a tablet, or a phone showing the PC site).
create function question_catalog.admin_set_owner_kind(target_device uuid, wanted text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if wanted is null or wanted not in ('phone', 'pc') then return false; end if;
  update question_catalog.owner_devices set fixed_kind = wanted where id = target_device;
  return found;
end $$;
revoke all on function question_catalog.admin_set_owner_kind(uuid, text) from public, anon, authenticated, service_role;
grant execute on function question_catalog.admin_set_owner_kind(uuid, text) to kazu_catalog_review;

-- The administrator marks a player for checking questions, and reads who is marked.
create function question_catalog.admin_set_question_check(target uuid, wanted boolean, forget boolean, actor text)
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
    if forget then delete from question_catalog.owner_plays where player = target; end if;
  end if;
  return wanted;
end $$;
create function question_catalog.admin_question_check_players() returns setof uuid
language sql stable security definer set search_path = ''
as $$ select player_id from learner_accounts.question_check_players $$;
revoke all on function question_catalog.admin_set_question_check(uuid, boolean, boolean, text) from public, anon, authenticated, service_role;
revoke all on function question_catalog.admin_question_check_players() from public, anon, authenticated, service_role;
grant execute on function question_catalog.admin_set_question_check(uuid, boolean, boolean, text) to kazu_catalog_review;
grant execute on function question_catalog.admin_question_check_players() to kazu_catalog_review;
