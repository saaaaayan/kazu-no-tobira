-- DEVELOPMENT ONLY. 100 made-up accounts for looking at the administrator's list (user request, 2027-01-02).
-- No mail is sent and nobody can sign in: no password, no confirmed address, and banned.
-- Marked with raw_app_meta_data.kazu_test_seed; remove with dev-test-users-remove.sql.
--   supabase db query --remote=<development ref> --file scripts/dev-test-users.sql --yes
do $$
declare
  n integer; c integer; kids integer;
  uid uuid; pid uuid; lid uuid;
  made timestamptz; booked timestamptz;
  grades text[] := array['preschool','e1','e2','e3','e4','e5','e6','j1','j2','j3','h1','h2','h3','adult','other'];
  g text;
begin
  if exists (select 1 from auth.users where raw_app_meta_data->>'kazu_test_seed' = 'users-20270102') then
    raise exception 'The test accounts are already there';
  end if;
  for n in 1..100 loop
    uid := gen_random_uuid();
    made := now() - interval '25 days' - random() * interval '150 days';
    kids := case when n % 4 = 0 then 1 + (n % 8) / 4 else 0 end;
    booked := now() - random() * interval '20 days';
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, banned_until,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change)
      values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
        'kazu-test' || lpad(n::text, 3, '0') || '@example.com', '', '2999-01-01',
        '{"provider":"email","providers":["email"],"kazu_test_seed":"users-20270102"}', '{}', made, made,
        '', '', '', '');
    insert into learner_accounts.accounts (user_id, created_at, membership, kind, delete_requested_at)
      values (uid, made, 'free', case when kids > 0 then 'family' else 'individual' end,
        case when n in (17, 53, 89) then booked end);
    -- The guardian (slot 0) and, for some, one or two children.
    for c in 0..kids loop
      lid := gen_random_uuid();
      pid := gen_random_uuid();
      g := grades[1 + floor(random() * array_length(grades, 1))::integer];
      insert into learning.learners (id, secret_hash) values (lid, null);
      insert into learner_accounts.players (id, user_id, slot, nickname, grade, start_grade, relation, birth_date,
          state, learner_id, created_at, delete_requested_at)
        values (pid, uid, c, 'テスト' || lpad(n::text, 3, '0') || case when c > 0 then '子' || c else '' end,
          g, case when g in ('adult', 'other') then 'e1' else g end,
          case when c = 0 then 'self' else 'child' end,
          case when c > 0 then (current_date - (1800 + floor(random() * 3600))::integer) end,
          'active', lid, made, case when c = 1 and n in (8, 40, 72) then booked end);
      -- Most have played at some time after registering; some never did.
      if random() < 0.8 then
        insert into learner_accounts.stage_progress (user_id, player_id, stage_id, best_correct, updated_at)
          values (uid, pid, 'e1.n01', floor(random() * 10)::integer, made + random() * (now() - made));
      end if;
    end loop;
  end loop;
end $$;
