-- Administrator's per-question check results (C37). Written only by the question-admin function.
create table question_catalog.question_checks (
  question_id text primary key check (length(question_id) between 1 and 200),
  stage_id text not null check (length(stage_id) between 1 and 80),
  fingerprint text not null check (length(fingerprint) between 1 and 80),
  result text not null check (result in ('ok','fix')),
  comment text not null default '' check (length(comment) <= 2000),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

alter table question_catalog.question_checks enable row level security;
revoke all on question_catalog.question_checks from public, anon, authenticated, service_role;

grant select, insert, update on question_catalog.question_checks to kazu_catalog_review;
create policy review_read_checks on question_catalog.question_checks for select to kazu_catalog_review using (true);
create policy review_insert_checks on question_catalog.question_checks for insert to kazu_catalog_review with check (true);
create policy review_update_checks on question_catalog.question_checks for update to kazu_catalog_review
  using (true) with check (true);
