-- A child's player begins again the same way as the guardian's (owner, 2027-01-02), and the
-- start is chosen as at registration: the departure door, or the island of the present
-- grade. Applying this removes no row; rows go only when the function is called.
drop function learner_accounts.restart_adventure(uuid);

-- `island` is the present grade's, chosen at once; null leaves the start to the door.
create function learner_accounts.restart_adventure(target uuid, island text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  own learner_accounts.players%rowtype;
begin
  if island is not null and island !~ '^(preschool|e[1-6]|j[1-3]|h[1-3])$' then
    return false;
  end if;
  select * into own from learner_accounts.players p
    where p.id = target and p.user_id::text = current_setting('kazu.learner_user_id', true)
      and p.relation in ('self', 'child') and p.state = 'active' and p.delete_requested_at is null
    for update;
  if not found or exists (select 1 from learner_accounts.accounts a where a.user_id = own.user_id and a.delete_requested_at is not null) then
    return false;
  end if;
  -- Choosing the start again needs a learning record to hold it.
  if own.learner_id is null then
    update learner_accounts.players set learner_id = learner_accounts.new_learner() where id = own.id returning learner_id into own.learner_id;
  end if;
  perform 1 from learning.learners l where l.id = own.learner_id for update;
  -- The questions, answers, drafts and results of an attempt go with it.
  delete from learning.attempts where learner_id = own.learner_id;
  delete from learning.departures where learner_id = own.learner_id;
  update learning.learners set start_grade = null where id = own.learner_id;
  delete from learner_accounts.stage_progress where user_id = own.user_id and player_id = own.id;
  update learner_accounts.players set start_grade = coalesce(island, start_grade), start_pending = (island is null),
    record_epoch = record_epoch + 1 where id = own.id;
  -- A screen still showing this player has to choose it again.
  update learner_accounts.sessions set player_id = null where user_id = own.user_id and player_id = own.id;
  -- The count the player begins with: everything counted lower was removed.
  insert into learner_accounts.restarts(user_id, player_id, epoch) values (own.user_id, own.id, own.record_epoch + 1);
  return true;
end $$;
revoke all on function learner_accounts.restart_adventure(uuid, text) from public, anon, authenticated, service_role;
grant execute on function learner_accounts.restart_adventure(uuid, text) to kazu_learner_api;
