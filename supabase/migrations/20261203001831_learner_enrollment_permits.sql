create table learner_accounts.enrollment_permits (
 user_id uuid primary key references learner_accounts.accounts(user_id) on delete cascade,
 session_id uuid not null,
 token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
 mode text not null check (mode in ('first-player','add-player')),
 expires_at timestamptz not null,
 consumed_player_id uuid
);
alter table learner_accounts.enrollment_permits enable row level security;
revoke all on learner_accounts.enrollment_permits from public, anon, authenticated;
grant select,insert,update,delete on learner_accounts.enrollment_permits to kazu_learner_api;
create policy learner_enrollment_owner on learner_accounts.enrollment_permits for all to kazu_learner_api
 using (user_id::text=current_setting('kazu.learner_user_id',true))
 with check (user_id::text=current_setting('kazu.learner_user_id',true));
