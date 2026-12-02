grant update(nickname,grade,start_grade) on learner_accounts.players to kazu_learner_api;
create policy learner_player_update on learner_accounts.players for update to kazu_learner_api using (user_id::text = current_setting('kazu.learner_user_id',true)) with check (user_id::text = current_setting('kazu.learner_user_id',true));
