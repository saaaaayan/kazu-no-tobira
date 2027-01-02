-- DEVELOPMENT ONLY. Removes the made-up accounts of dev-test-users.sql and everything under them.
--   supabase db query --remote=<development ref> --file scripts/dev-test-users-remove.sql --yes
delete from auth.users
where raw_app_meta_data->>'kazu_test_seed' = 'users-20270102' and email like 'kazu-test%@example.com';
