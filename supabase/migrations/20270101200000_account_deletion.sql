-- Deleting a child and closing an account are only booked at first (C60, approved
-- 2027-01-01): what was booked can be taken back for thirty days, and only then are
-- the rows removed. Applying this removes nothing.

alter table learner_accounts.players
  add column delete_requested_at timestamptz,
  add constraint players_delete_self_check check (delete_requested_at is null or relation is distinct from 'self');
alter table learner_accounts.accounts add column delete_requested_at timestamptz;
grant update(delete_requested_at) on learner_accounts.players to kazu_learner_api;
grant update(delete_requested_at) on learner_accounts.accounts to kazu_learner_api;
-- The app's role no longer removes a player itself: only purge_deletions does.
revoke delete on learner_accounts.players from kazu_learner_api;
create index players_delete_requested on learner_accounts.players (delete_requested_at) where delete_requested_at is not null;
create index accounts_delete_requested on learner_accounts.accounts (delete_requested_at) where delete_requested_at is not null;

-- What was removed and when, by id only, so that it can be removed again after a
-- restore from a backup. No name, date of birth or address is kept.
create table learner_accounts.deletions (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  player_id uuid,
  requested_at timestamptz not null,
  deleted_at timestamptz not null default now()
);
alter table learner_accounts.deletions enable row level security;
revoke all on learner_accounts.deletions from public, anon, authenticated, service_role;

-- Removes what was booked thirty days ago or more, a few at a time. The learning
-- record goes with the player (players_drop_record). An administrator's sign-in is
-- shared with the question screens, so only the learner account of one is removed.
create function learner_accounts.purge_deletions() returns integer language plpgsql security definer set search_path = ''
as $$
declare
  gone record;
  done integer := 0;
begin
  for gone in
    select id, user_id, delete_requested_at from learner_accounts.players
    where delete_requested_at <= now() - interval '30 days'
    order by delete_requested_at limit 10 for update skip locked
  loop
    -- One that cannot be removed must not hold back the others.
    begin
      insert into learner_accounts.deletions(user_id, player_id, requested_at) values (gone.user_id, gone.id, gone.delete_requested_at);
      delete from learner_accounts.players where id = gone.id;
      done := done + 1;
    exception when others then
      raise warning 'A booked player was not removed: %', sqlstate;
    end;
  end loop;
  for gone in
    select user_id, delete_requested_at from learner_accounts.accounts
    where delete_requested_at <= now() - interval '30 days'
    order by delete_requested_at limit 10 for update skip locked
  loop
    begin
      insert into learner_accounts.deletions(user_id, requested_at) values (gone.user_id, gone.delete_requested_at);
      if exists (select 1 from question_catalog.administrators a where a.user_id = gone.user_id) then
        delete from learner_accounts.registrations where user_id = gone.user_id;
        delete from learner_accounts.accounts where user_id = gone.user_id;
      else
        delete from auth.users where id = gone.user_id;
      end if;
      done := done + 1;
    exception when others then
      raise warning 'A closed account was not removed: %', sqlstate;
    end;
  end loop;
  return done;
end $$;
revoke all on function learner_accounts.purge_deletions() from public, anon, authenticated, service_role;
grant execute on function learner_accounts.purge_deletions() to kazu_learner_api;
