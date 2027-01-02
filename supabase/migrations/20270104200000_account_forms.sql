-- The account forms (C79, DD_ACCOUNT_IMPL 13.1 and 13.1.1). Every account is either
-- one person ('individual') or a family, chosen at registration. No row is removed.
-- Older code keeps working: the new column has a value of its own.

-- To undo: put the former code back, then run
--   update learner_accounts.accounts a set kind=b.kind from learner_accounts.kind_before_c79 b where a.user_id=b.user_id;
--   revoke insert(kind), update(kind_pending) on learner_accounts.accounts from kazu_learner_api;
--   alter table learner_accounts.accounts drop column kind_pending;
--   drop table learner_accounts.kind_before_c79;
-- registrations.adult_confirmed_at stays nullable: rows made since have no date, and none is made up.
create table learner_accounts.kind_before_c79 (user_id uuid primary key, kind text not null);
alter table learner_accounts.kind_before_c79 enable row level security;
revoke all on learner_accounts.kind_before_c79 from public, anon, authenticated, service_role, kazu_learner_api;
insert into learner_accounts.kind_before_c79(user_id, kind) select user_id, kind from learner_accounts.accounts;

-- Still to be chosen on the screen: only accounts from before this change that cannot be told.
alter table learner_accounts.accounts add column kind_pending boolean not null default false;

-- A child player, a deleted one included, means a family.
update learner_accounts.accounts a set kind = 'family'
  where a.kind <> 'family' and exists (select 1 from learner_accounts.players p where p.user_id = a.user_id and p.relation = 'child');
-- No player yet, or players nobody has answered for: the person says which at the next sign-in.
update learner_accounts.accounts a set kind_pending = true
  where a.kind <> 'family' and (
    not exists (select 1 from learner_accounts.players p where p.user_id = a.user_id and p.delete_requested_at is null)
    or exists (select 1 from learner_accounts.players p where p.user_id = a.user_id and p.relation is null and p.delete_requested_at is null));

grant insert(kind) on learner_accounts.accounts to kazu_learner_api;
grant update(kind_pending) on learner_accounts.accounts to kazu_learner_api;

-- A new registration declares no age, so this is no longer filled in.
alter table learner_accounts.registrations alter column adult_confirmed_at drop not null;
alter table learner_accounts.registrations alter column adult_confirmed_at drop default;
