-- Registration with an age check and recorded agreements (stage 1 of the
-- approved implementation design, 2026-12-31). Additive: nothing is removed.

-- One row per sign-up made through the server. An Auth user without one cannot
-- create an account. The birth date is checked and never stored.
create table learner_accounts.registrations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  adult_confirmed_at timestamptz not null default now(),
  terms_version text not null check (length(terms_version) between 1 and 40),
  privacy_version text not null check (length(privacy_version) between 1 and 40),
  observation boolean not null default false,
  expires_at timestamptz not null
);

-- Append only: which document or optional item was accepted, and when.
create table learner_accounts.agreements (
  id bigint generated always as identity primary key,
  user_id uuid not null references learner_accounts.accounts(user_id) on delete cascade,
  item text not null check (item in ('terms','privacy','observation')),
  kind text not null check (kind in ('required','confirmed','optional')),
  version text not null check (length(version) between 1 and 40),
  agreed_at timestamptz not null default now(),
  unique (user_id, item, version)
);

-- What the server knows about one signed-in device. The id is the Auth session.
create table learner_accounts.sessions (
  session_id uuid primary key,
  user_id uuid not null references learner_accounts.accounts(user_id) on delete cascade,
  device_kind text check (device_kind in ('guardian','shared')),
  player_id uuid,
  generation bigint not null default 1,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index sessions_by_user on learner_accounts.sessions (user_id);

-- Attempts to sign up, counted by a keyed hash. No address or email is kept.
create table learner_accounts.rate_events (
  id bigint generated always as identity primary key,
  bucket text not null check (bucket ~ '^[a-z]+:[0-9a-f]{0,64}$'),
  at timestamptz not null default now()
);
create index rate_events_by_bucket on learner_accounts.rate_events (bucket, at);

alter table learner_accounts.accounts
  add column kind text not null default 'individual' check (kind in ('individual','family')),
  add column auth_generation bigint not null default 1;

-- A player's learning record lives in learning.learners (used from stage 2).
alter table learner_accounts.players
  add column learner_id uuid unique references learning.learners(id) on delete restrict;

alter table learner_accounts.registrations enable row level security;
alter table learner_accounts.agreements enable row level security;
alter table learner_accounts.sessions enable row level security;
alter table learner_accounts.rate_events enable row level security;
revoke all on learner_accounts.registrations, learner_accounts.agreements,
  learner_accounts.sessions, learner_accounts.rate_events from public, anon, authenticated;

grant select, insert, update, delete on learner_accounts.registrations to kazu_learner_api;
create policy own on learner_accounts.registrations for all to kazu_learner_api
  using (user_id::text = current_setting('kazu.learner_user_id', true))
  with check (user_id::text = current_setting('kazu.learner_user_id', true));

grant select, insert on learner_accounts.agreements to kazu_learner_api;
create policy own_read on learner_accounts.agreements for select to kazu_learner_api
  using (user_id::text = current_setting('kazu.learner_user_id', true));
create policy own_add on learner_accounts.agreements for insert to kazu_learner_api
  with check (user_id::text = current_setting('kazu.learner_user_id', true));

grant select, insert, update, delete on learner_accounts.sessions to kazu_learner_api;
create policy own on learner_accounts.sessions for all to kazu_learner_api
  using (user_id::text = current_setting('kazu.learner_user_id', true))
  with check (user_id::text = current_setting('kazu.learner_user_id', true));

grant update (auth_generation) on learner_accounts.accounts to kazu_learner_api;
create policy learner_account_generation on learner_accounts.accounts for update to kazu_learner_api
  using (user_id::text = current_setting('kazu.learner_user_id', true))
  with check (user_id::text = current_setting('kazu.learner_user_id', true));

-- Sign-up has no signed-in user yet, so these rows belong to nobody.
grant select, insert, delete on learner_accounts.rate_events to kazu_learner_api;
create policy counters on learner_accounts.rate_events for all to kazu_learner_api
  using (true) with check (true);

-- A registered person's learning record has no device secret and never expires.
-- Both changes go together: without the second, records would vanish in 90 days.
alter table learning.learners alter column secret_hash drop not null;

create or replace function learning.purge_expired() returns integer language sql security definer set search_path = ''
as $$
  with gone as (
    delete from learning.learners where id in (
      select l.id from learning.learners l
      where l.secret_hash is not null
        and l.last_used_at < now() - interval '90 days'
        and not exists (select 1 from learner_accounts.players p where p.learner_id = l.id)
      order by l.last_used_at limit 10 for update skip locked)
    returning 1)
  select count(*)::integer from gone
$$;
