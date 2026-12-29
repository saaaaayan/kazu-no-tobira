-- Bundled approvals by the administrator (C47). Insert only: a record is never rewritten.
-- Written only by the question-admin function. An approval does not publish anything.
create table question_catalog.question_approvals (
  id uuid primary key,
  trial boolean not null,
  grade_id text not null check (length(grade_id) between 1 and 40),
  label text not null check (length(label) between 1 and 100),
  items jsonb not null,
  excluded jsonb not null,
  sample jsonb not null,
  seconds integer not null check (seconds between 0 and 86400),
  approved_at timestamptz not null default now(),
  approved_by uuid
);

alter table question_catalog.question_approvals enable row level security;
revoke all on question_catalog.question_approvals from public, anon, authenticated, service_role;

grant select, insert on question_catalog.question_approvals to kazu_catalog_review;
create policy review_read_approvals on question_catalog.question_approvals for select to kazu_catalog_review using (true);
create policy review_insert_approvals on question_catalog.question_approvals for insert to kazu_catalog_review with check (true);
