-- Reconstructed on 2026-12-27 from the definitions read from production and staging (identical).
-- The version and name match the production migration history.
-- The review pool enters this role with SET LOCAL ROLE inside each transaction.
grant kazu_catalog_review to postgres;

create table question_catalog.stage_production (
  id text primary key,
  island_id text not null references question_catalog.islands(id),
  is_checkpoint boolean not null default false,
  status text not null default 'not_started' constraint stage_production_status_check check (status in
    ('not_started','ten_created','creator_reviewed','hundred_created','final_creator_reviewed','child_tested')),
  authored_count integer not null default 0 constraint stage_production_authored_count_check check (authored_count >= 0 and authored_count <= 10000),
  reviewed_count integer not null default 0,
  child_test_count integer not null default 0 constraint stage_production_child_test_count_check check (child_test_count >= 0),
  version integer not null default 0 constraint stage_production_version_check check (version >= 0),
  note text not null default '' constraint stage_production_note_check check (char_length(note) <= 2000),
  updated_at timestamptz not null default now(),
  updated_by text not null default 'system',
  constraint stage_production_check check (reviewed_count >= 0 and reviewed_count <= authored_count)
);

create table question_catalog.stage_production_history (
  id bigint generated always as identity primary key,
  stage_id text not null references question_catalog.stage_production(id),
  actor text not null,
  previous_status text,
  status text not null,
  previous_count integer,
  authored_count integer not null,
  note text not null default '',
  updated_at timestamptz not null default now()
);

alter table question_catalog.stage_production enable row level security;
alter table question_catalog.stage_production_history enable row level security;
revoke all on question_catalog.stage_production, question_catalog.stage_production_history
  from public, anon, authenticated, service_role;

grant select, update on question_catalog.stage_production to kazu_catalog_review;
grant select, insert on question_catalog.stage_production_history to kazu_catalog_review;
grant select, usage on sequence question_catalog.stage_production_history_id_seq to kazu_catalog_review;
create policy stage_production_review_select on question_catalog.stage_production
  for select to kazu_catalog_review using (true);
create policy stage_production_review_update on question_catalog.stage_production
  for update to kazu_catalog_review using (true) with check (true);
create policy stage_production_history_review_select on question_catalog.stage_production_history
  for select to kazu_catalog_review using (true);
create policy stage_production_history_review_insert on question_catalog.stage_production_history
  for insert to kazu_catalog_review with check (actor <> '');
