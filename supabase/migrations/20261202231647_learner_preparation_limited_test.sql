-- Limited test accounts only; ordinary free accounts retain the ready-only policies.
create policy learner_preparation_test_questions on question_catalog.questions for select to kazu_learner_api
using (
 active and status in ('unreviewed','verified')
 and stage_id in ('preschool.n01','e1.n04','e2.n01','e3.n01','e4.n01','e5.n01','e6.n01','j1.n01','j2.n01','j3.n01','h1.n01','h2.n01','h3.n01')
 and exists(select 1 from learner_accounts.accounts a where a.user_id::text=current_setting('kazu.learner_user_id',true) and a.membership='test')
);
create policy learner_preparation_test_versions on question_catalog.versions for select to kazu_learner_api
using (
 exists(select 1 from learner_accounts.accounts a where a.user_id::text=current_setting('kazu.learner_user_id',true) and a.membership='test')
 and exists(select 1 from question_catalog.questions q where q.fingerprint=versions.fingerprint and q.active and q.status in ('unreviewed','verified') and q.stage_id in ('preschool.n01','e1.n04','e2.n01','e3.n01','e4.n01','e5.n01','e6.n01','j1.n01','j2.n01','j3.n01','h1.n01','h2.n01','h3.n01'))
);
