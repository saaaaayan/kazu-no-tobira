-- DEVELOPMENT ONLY, read only: the input of dev-test-history.mjs.
select json_build_object(
  'players', (select json_agg(json_build_object('id', p.id, 'learner_id', p.learner_id,
      'deleted_at', least(p.delete_requested_at, a.delete_requested_at)) order by u.email, p.slot)
    from learner_accounts.players p join learner_accounts.accounts a on a.user_id = p.user_id join auth.users u on u.id = p.user_id
    where u.raw_app_meta_data->>'kazu_test_seed' = 'users-20270102'),
  'banks', (select json_agg(json_build_object('stage_id', stage_id, 'questions', n) order by stage_id)
    from (select stage_id, count(*) n from question_catalog.publications group by stage_id) t)) as result
