-- Every check result and comment is kept, with the site where it was written, so that the
-- records of the development, test and production sites can be merged later (C37).
-- question_checks stays the latest record of each question.
create table question_catalog.question_check_log (
  id uuid primary key default gen_random_uuid(),
  question_id text not null check (length(question_id) between 1 and 200),
  stage_id text not null check (length(stage_id) between 1 and 80),
  fingerprint text not null check (length(fingerprint) between 1 and 80),
  result text not null check (result in ('ok','fix')),
  comment text not null default '' check (length(comment) <= 2000),
  -- Empty for the records written before this table: their site is not known.
  environment text not null default '' check (environment in ('', 'dev', 'test', 'prod')),
  recorded_at timestamptz not null default now()
);
create index question_check_log_by_question on question_catalog.question_check_log (question_id, recorded_at desc);

insert into question_catalog.question_check_log (question_id, stage_id, fingerprint, result, comment, recorded_at)
  select question_id, stage_id, fingerprint, result, comment, updated_at from question_catalog.question_checks;

alter table question_catalog.question_check_log enable row level security;
revoke all on question_catalog.question_check_log from public, anon, authenticated, service_role;
-- No update or delete: the history is only added to.
grant select, insert on question_catalog.question_check_log to kazu_catalog_review;
create policy review_read_check_log on question_catalog.question_check_log for select to kazu_catalog_review using (true);
create policy review_add_check_log on question_catalog.question_check_log for insert to kazu_catalog_review with check (true);
