grant delete on learner_accounts.players to kazu_learner_api;
create policy learner_player_delete on learner_accounts.players for delete to kazu_learner_api using (user_id::text = current_setting('kazu.learner_user_id',true));
