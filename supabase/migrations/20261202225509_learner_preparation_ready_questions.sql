grant usage on schema question_catalog to kazu_learner_api;
grant select(id,stage_id,active,status,fingerprint,exact) on question_catalog.questions to kazu_learner_api;
grant select(fingerprint,payload) on question_catalog.versions to kazu_learner_api;
create policy learner_preparation_ready_questions on question_catalog.questions for select to kazu_learner_api
  using (active and status='ready' and stage_id in ('preschool.n01','e1.n04','e2.n01','e3.n01','e4.n01','e5.n01','e6.n01','j1.n01','j2.n01','j3.n01','h1.n01','h2.n01','h3.n01'));
create policy learner_preparation_ready_versions on question_catalog.versions for select to kazu_learner_api
  using (exists (select 1 from question_catalog.questions q where q.fingerprint=versions.fingerprint and q.active and q.status='ready' and q.stage_id in ('preschool.n01','e1.n04','e2.n01','e3.n01','e4.n01','e5.n01','e6.n01','j1.n01','j2.n01','j3.n01','h1.n01','h2.n01','h3.n01')));
