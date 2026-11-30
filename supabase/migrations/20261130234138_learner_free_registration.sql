-- Public enrollment is limited to the authenticated user's own free account.
-- Existing test members are unaffected; the API cannot create test memberships.
grant insert(membership) on learner_accounts.accounts to kazu_learner_api;
alter policy learner_account_create on learner_accounts.accounts
  with check (user_id::text=current_setting('kazu.learner_user_id',true) and membership='free');
