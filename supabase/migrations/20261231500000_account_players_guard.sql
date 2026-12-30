-- Guards added after the stage 2 review. Nothing is removed or rewritten.
alter table learner_accounts.players
  add constraint players_unanswered_held_check check (relation is not null or state = 'held'),
  add constraint players_record_check check (relation is null or learner_id is not null);

-- A player keeps its learning record: swapping it would leave one nothing removes.
create function learner_accounts.keep_player_record() returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'A player keeps its learning record';
end $$;
revoke all on function learner_accounts.keep_player_record() from public, anon, authenticated, service_role;
create trigger players_keep_record before update of learner_id on learner_accounts.players
  for each row when (old.learner_id is not null and new.learner_id is distinct from old.learner_id)
  execute function learner_accounts.keep_player_record();

revoke all on learner_accounts.consent_events, learner_accounts.reauth_proofs from service_role;
revoke all on function learner_accounts.new_learner(), learner_accounts.drop_player_record() from service_role;
