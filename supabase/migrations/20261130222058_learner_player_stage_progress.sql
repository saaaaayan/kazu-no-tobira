create table learner_accounts.stage_progress (
 user_id uuid not null,
 player_id uuid not null,
 stage_id text not null check (stage_id ~ '^(preschool|e[1-6]|j[1-3]|h[1-3]|sage|champion|cosmos)\.(n(0[1-9]|[1-4][0-9]|50)|x(0[1-9]|10)|s0[1-5]|checkpoint([1-9]|10))$' or stage_id in ('e1.forest','e1.bridge','e1.tower')),
 best_correct smallint not null check (best_correct between 0 and 10),
 perfect boolean not null default false check (not perfect or best_correct=10),
 updated_at timestamptz not null default now(),
 primary key (player_id,stage_id),
 foreign key (user_id,player_id) references learner_accounts.players(user_id,id) on delete cascade
);
alter table learner_accounts.stage_progress enable row level security;
revoke all on learner_accounts.stage_progress from public,anon,authenticated;
grant select on learner_accounts.stage_progress to kazu_learner_api;
grant insert(user_id,player_id,stage_id,best_correct,perfect), update(best_correct,perfect,updated_at) on learner_accounts.stage_progress to kazu_learner_api;
create policy learner_progress_read on learner_accounts.stage_progress for select to kazu_learner_api using (user_id::text=current_setting('kazu.learner_user_id',true));
create policy learner_progress_insert on learner_accounts.stage_progress for insert to kazu_learner_api with check (user_id::text=current_setting('kazu.learner_user_id',true));
create policy learner_progress_update on learner_accounts.stage_progress for update to kazu_learner_api using (user_id::text=current_setting('kazu.learner_user_id',true)) with check (user_id::text=current_setting('kazu.learner_user_id',true));
comment on table learner_accounts.stage_progress is 'Invite-only sample scores reported by client; not authoritative for paid entitlements or formal assessment.';
