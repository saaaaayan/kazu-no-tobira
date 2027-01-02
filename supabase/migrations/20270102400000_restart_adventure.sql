-- The guardian's own player can begin the adventure again (owner, 2027-01-02): its
-- learning record is removed and the start is chosen once more. Applying this removes
-- nothing; rows go only when the function is called.

-- Counts the restarts of a player, so that a result kept on a device from before one
-- is not written into what came after it.
alter table learner_accounts.players add column record_epoch integer not null default 0;

-- What was removed and when, by id only, so that it can be removed again after a
-- restore from a backup (DD_SAVE 6.2).
create table learner_accounts.restarts (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  player_id uuid not null,
  epoch integer not null,
  restarted_at timestamptz not null default now()
);
alter table learner_accounts.restarts enable row level security;
revoke all on learner_accounts.restarts from public, anon, authenticated, service_role;

-- Only this account's own player ('self'), never a child's. Registration, consent,
-- grade and the player itself stay.
create function learner_accounts.restart_adventure(target uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  own learner_accounts.players%rowtype;
begin
  select * into own from learner_accounts.players p
    where p.id = target and p.user_id::text = current_setting('kazu.learner_user_id', true)
      and p.relation = 'self' and p.state = 'active' and p.delete_requested_at is null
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
  update learner_accounts.players set start_pending = true, record_epoch = record_epoch + 1 where id = own.id;
  -- A screen still showing this player has to choose it again.
  update learner_accounts.sessions set player_id = null where user_id = own.user_id and player_id = own.id;
  -- The count the player begins with: everything counted lower was removed.
  insert into learner_accounts.restarts(user_id, player_id, epoch) values (own.user_id, own.id, own.record_epoch + 1);
  return true;
end $$;
revoke all on function learner_accounts.restart_adventure(uuid) from public, anon, authenticated, service_role;
grant execute on function learner_accounts.restart_adventure(uuid) to kazu_learner_api;
