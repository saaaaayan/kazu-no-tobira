-- The player's relation to the guardian, a child's consent and the password
-- re-check for sensitive operations (stage 2 of the approved implementation
-- design, 2026-12-31). No row is removed and no column is dropped.

-- Slot 0 is the guardian playing; slots 1 to 3 are children. A player from
-- before this change has no relation yet and stays held until the guardian
-- says who it is, so the state starts as held.
alter table learner_accounts.players drop constraint players_slot_check;
alter table learner_accounts.players
  add column relation text check (relation in ('self','child')),
  add column birth_date date,
  add column state text not null default 'held' check (state in ('active','held')),
  add constraint players_slot_check check (case when relation = 'self' then slot = 0 else slot between 1 and 3 end),
  add constraint players_birth_date_check check ((relation is not distinct from 'child') = (birth_date is not null));
grant insert(relation,birth_date,state,learner_id), update(slot,relation,birth_date,state,learner_id)
  on learner_accounts.players to kazu_learner_api;
grant update(kind) on learner_accounts.accounts to kazu_learner_api;

-- Sessions that began before this time are refused, whatever Auth still allows.
alter table learner_accounts.accounts add column sessions_not_before timestamptz;
grant update(sessions_not_before) on learner_accounts.accounts to kazu_learner_api;

-- Append only, and deliberately without a link to the player or the account:
-- the record of a consent outlives both.
create table learner_accounts.consent_events (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  player_id uuid not null,
  purpose text not null check (purpose in ('learning')),
  version text not null check (length(version) between 1 and 40),
  actor_role text not null check (actor_role in ('guardian')),
  action text not null check (action in ('consent','withdraw')),
  previous_id bigint references learner_accounts.consent_events(id),
  created_at timestamptz not null default now()
);
-- One event follows another; two requests cannot both follow the same one.
create unique index consent_events_chain on learner_accounts.consent_events (player_id, purpose, coalesce(previous_id, 0));

-- One password re-check allows one operation with one content, once.
create table learner_accounts.reauth_proofs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references learner_accounts.accounts(user_id) on delete cascade,
  session_id uuid not null,
  session_generation bigint not null,
  auth_generation bigint not null,
  operation text not null check (length(operation) between 1 and 40),
  target text not null check (length(target) <= 40),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  operation_id uuid not null,
  expires_at timestamptz not null,
  used_at timestamptz
);
create index reauth_proofs_by_user on learner_accounts.reauth_proofs (user_id);

alter table learner_accounts.consent_events enable row level security;
alter table learner_accounts.reauth_proofs enable row level security;
revoke all on learner_accounts.consent_events, learner_accounts.reauth_proofs from public, anon, authenticated;

grant select, insert on learner_accounts.consent_events to kazu_learner_api;
create policy own_read on learner_accounts.consent_events for select to kazu_learner_api
  using (user_id::text = current_setting('kazu.learner_user_id', true));
create policy own_add on learner_accounts.consent_events for insert to kazu_learner_api
  with check (user_id::text = current_setting('kazu.learner_user_id', true));

grant select, insert, update, delete on learner_accounts.reauth_proofs to kazu_learner_api;
create policy own on learner_accounts.reauth_proofs for all to kazu_learner_api
  using (user_id::text = current_setting('kazu.learner_user_id', true))
  with check (user_id::text = current_setting('kazu.learner_user_id', true));

-- A registered player's learning record. The learner role gets no access to the
-- learning schema itself: it can only ask for an empty record.
create function learner_accounts.new_learner() returns uuid language sql security definer set search_path = ''
as $$ insert into learning.learners (id, secret_hash) values (gen_random_uuid(), null) returning id $$;
revoke all on function learner_accounts.new_learner() from public, anon, authenticated;
grant execute on function learner_accounts.new_learner() to kazu_learner_api;

-- Whatever removes a player (the guardian, or the account being removed) removes
-- that record too. Without this it would stay for ever: it has no device secret,
-- so the 90-day cleanup never takes it.
create function learner_accounts.drop_player_record() returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  delete from learning.learners where id = old.learner_id and secret_hash is null;
  return null;
end $$;
revoke all on function learner_accounts.drop_player_record() from public, anon, authenticated;
create trigger players_drop_record after delete on learner_accounts.players
  for each row when (old.learner_id is not null) execute function learner_accounts.drop_player_record();
