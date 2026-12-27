-- The review pool enters this role with SET LOCAL ROLE inside each transaction.
grant kazu_catalog_review to postgres;

create table question_catalog.stage_production (
  id text primary key,
  island_id text not null references question_catalog.islands(id),
  is_checkpoint boolean not null default false,
  status text not null default 'not_started' check (status in
    ('not_started','ten_created','creator_reviewed','hundred_created','final_creator_reviewed','child_tested')),
  authored_count integer not null default 0 check (authored_count between 0 and 10000),
  reviewed_count integer not null default 0 check (reviewed_count between 0 and authored_count),
  child_test_count integer not null default 0 check (child_test_count between 0 and 10000),
  version integer not null default 0 check (version >= 0),
  note text not null default '' check (length(note) <= 2000),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create table question_catalog.stage_production_history (
  id bigint generated always as identity primary key,
  stage_id text not null references question_catalog.stage_production(id),
  actor uuid not null,
  previous_status text not null,
  status text not null,
  previous_count integer not null,
  authored_count integer not null,
  note text not null,
  created_at timestamptz not null default now()
);

alter table question_catalog.stage_production enable row level security;
alter table question_catalog.stage_production_history enable row level security;
revoke all on question_catalog.stage_production, question_catalog.stage_production_history
  from public, anon, authenticated, service_role;

grant select, update (status, authored_count, reviewed_count, child_test_count, version, note, updated_by, updated_at)
  on question_catalog.stage_production to kazu_catalog_review;
grant insert (stage_id, actor, previous_status, status, previous_count, authored_count, note)
  on question_catalog.stage_production_history to kazu_catalog_review;
create policy review_read_production on question_catalog.stage_production
  for select to kazu_catalog_review using (true);
create policy review_update_production on question_catalog.stage_production
  for update to kazu_catalog_review using (true) with check (updated_by is not null);
create policy review_append_production on question_catalog.stage_production_history
  for insert to kazu_catalog_review with check (actor is not null);
