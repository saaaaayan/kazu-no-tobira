-- A browser the guardian has marked: 'guardian' opens the parent menu without a password,
-- 'kid' shows neither the parent menu nor logout. The mark outlives a logout. Only a hash of
-- the browser's random value is kept, bound to the account, and it is of no use without
-- signing in to that account.
create table learner_accounts.device_marks (
  user_id uuid not null references learner_accounts.accounts(user_id) on delete cascade,
  mark_hash text not null check (mark_hash ~ '^[0-9a-f]{64}$'),
  mode text not null check (mode in ('guardian','kid')),
  created_at timestamptz not null default now(),
  primary key (user_id, mark_hash)
);
alter table learner_accounts.sessions drop constraint sessions_device_kind_check;
alter table learner_accounts.sessions add constraint sessions_device_kind_check check (device_kind in ('guardian','shared','kid'));
alter table learner_accounts.device_marks enable row level security;
revoke all on learner_accounts.device_marks from public, anon, authenticated;
grant select, insert, update, delete on learner_accounts.device_marks to kazu_learner_api;
create policy own on learner_accounts.device_marks for all to kazu_learner_api
  using (user_id::text = current_setting('kazu.learner_user_id', true))
  with check (user_id::text = current_setting('kazu.learner_user_id', true));
