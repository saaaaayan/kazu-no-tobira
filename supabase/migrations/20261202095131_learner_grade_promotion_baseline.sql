alter table learner_accounts.players add column grade_updated_at timestamptz;
grant update(grade_updated_at) on learner_accounts.players to kazu_learner_api;
