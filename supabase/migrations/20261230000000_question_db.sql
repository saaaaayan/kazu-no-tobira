-- Question database (C47, ops design/detail-design/DD_QUESTION_DB_V0_1.md).
-- Additive only. Every table lives in question_catalog; nothing here is reachable
-- through the public API. The game reads publications through a function.

-- Curriculum: islands, stages, skills.
create table question_catalog.curricula (
  id text primary key,
  version integer not null default 1 check (version > 0),
  guideline text not null default '',
  starts_on date,
  ends_on date,
  state text not null default 'current',
  meta jsonb not null default '{}'
);
alter table question_catalog.islands add column grade_id text;
alter table question_catalog.stages
  alter column access set default 'pending',
  alter column difficulty set default 1,
  add column curriculum_id text references question_catalog.curricula,
  add column grade_id text,
  add column number integer,
  add column child_title text not null default '',
  add column section text not null default '',
  add column answer_formats text[] not null default '{}',
  add column round_size integer,
  add column beta_target integer,
  add column release_target integer,
  add column retired_at timestamptz,
  add column meta jsonb not null default '{}';

create table question_catalog.skills (
  id text primary key,
  name text not null default '',
  meta jsonb not null default '{}'
);
create table question_catalog.skill_prerequisites (
  skill_id text not null references question_catalog.skills,
  needs_id text not null references question_catalog.skills,
  primary key (skill_id, needs_id)
);
create table question_catalog.stage_skills (
  stage_id text not null references question_catalog.stages,
  skill_id text not null references question_catalog.skills,
  primary key (stage_id, skill_id)
);

-- Questions and their versions.
alter table question_catalog.questions drop constraint questions_difficulty_check;
alter table question_catalog.questions
  add constraint questions_difficulty_check check (difficulty between 1 and 6),
  add column source text not null default '',
  add column rights_checked_at timestamptz,
  add column exposed text not null default 'unknown' check (exposed in ('no','yes','unknown')),
  add column replaced_by text,
  add column retired_at timestamptz,
  add column meta jsonb not null default '{}';

create table question_catalog.stage_questions (
  question_id text not null references question_catalog.questions,
  stage_id text not null references question_catalog.stages,
  usage text not null default 'play' check (usage in ('play','example','similar')),
  since timestamptz not null default now(),
  until timestamptz,
  primary key (question_id, stage_id, usage)
);
create index stage_questions_by_stage on question_catalog.stage_questions (stage_id) where until is null;

-- A version is one immutable payload; these columns describe it.
alter table question_catalog.versions
  add column question_id text,
  add column number integer,
  add column previous text,
  add column change_reason text not null default '',
  add column answer_format text,
  add column grading jsonb not null default '{}',
  add column difficulty smallint check (difficulty between 1 and 6),
  add column pattern text,
  add column skill_id text,
  add column role text,
  add column estimated_seconds integer,
  add column citation text,
  add column assets jsonb not null default '[]',
  add column review_mark text,
  add column screen_mark text,
  add column author_ai text,
  add column author_model text,
  add column author_company text,
  add column task_id text,
  add column created_at timestamptz not null default now(),
  add column meta jsonb not null default '{}';
create index versions_by_question on question_catalog.versions (question_id, number);

-- Checks and reviews.
create table question_catalog.review_criteria (
  number integer primary key,
  name text not null
);
insert into question_catalog.review_criteria (number, name) values
  (1,'正確性'),(2,'明確性'),(3,'課程'),(4,'難度'),(5,'選択肢'),(6,'ヒント'),(7,'解説'),(8,'別解'),
  (9,'図'),(10,'類似'),(11,'採点'),(12,'年齢・安全'),(13,'診断'),(14,'操作'),(15,'権利'),(16,'解く価値');

create table question_catalog.machine_checks (
  id bigint generated always as identity primary key,
  fingerprint text not null references question_catalog.versions,
  name text not null,
  check_version text not null,
  passed boolean not null,
  detail jsonb not null default '{}',
  checked_at timestamptz not null default now()
);
create table question_catalog.reviews (
  id bigint generated always as identity primary key,
  question_id text not null references question_catalog.questions,
  review_mark text not null,
  ai text not null,
  model text not null default '',
  company text not null,
  role text not null check (role in ('author','independent')),
  round integer not null default 1,
  result text not null check (result in ('pass','fail')),
  task_id text not null default '',
  reviewed_at timestamptz not null,
  meta jsonb not null default '{}',
  unique (question_id, review_mark, ai, task_id, round)
);
create table question_catalog.review_points (
  review_id bigint not null references question_catalog.reviews on delete cascade,
  item integer not null references question_catalog.review_criteria,
  kind text not null default 'required' check (kind in ('required','suggestion')),
  note text not null
);
create table question_catalog.review_batches (
  task_id text not null,
  ai text not null,
  model text not null default '',
  company text not null default '',
  not_applicable jsonb not null default '[]',
  primary key (task_id, ai)
);
create table question_catalog.review_responses (
  id bigint generated always as identity primary key,
  question_id text not null references question_catalog.questions,
  review_mark text not null,
  action text not null,
  new_mark text,
  note text not null default '',
  responded_at timestamptz not null default now()
);

-- Publication and suspension.
create table question_catalog.releases (
  id text primary key,
  released_at timestamptz not null default now(),
  actor text not null,
  approval text not null default '',
  commit_sha text not null default '',
  question_count integer not null default 0,
  state text not null default 'done',
  meta jsonb not null default '{}'
);
create table question_catalog.release_items (
  release_id text not null references question_catalog.releases,
  question_id text not null references question_catalog.questions,
  fingerprint text not null references question_catalog.versions,
  stage_id text not null references question_catalog.stages,
  primary key (release_id, question_id)
);
create table question_catalog.publications (
  question_id text primary key references question_catalog.questions,
  fingerprint text not null references question_catalog.versions,
  stage_id text not null references question_catalog.stages,
  release_id text not null references question_catalog.releases,
  published_at timestamptz not null default now()
);
create index publications_by_stage on question_catalog.publications (stage_id);
create table question_catalog.suspensions (
  id bigint generated always as identity primary key,
  question_id text references question_catalog.questions,
  stage_id text references question_catalog.stages,
  island_id text references question_catalog.islands,
  fingerprint text,
  reason text not null,
  severity text not null default 'normal',
  suspended_at timestamptz not null default now(),
  suspended_by uuid,
  lifted_at timestamptz,
  check (num_nonnulls(question_id, stage_id, island_id) = 1)
);
-- Reports about a question. No personal information about the reporter.
create table question_catalog.reports (
  id bigint generated always as identity primary key,
  question_id text not null references question_catalog.questions,
  fingerprint text,
  source text not null check (source in ('owner','user','ai')),
  body text not null check (length(body) <= 2000),
  state text not null default 'open',
  response text not null default '',
  reported_at timestamptz not null default now(),
  closed_at timestamptz
);

do $$
declare name text;
begin
  foreach name in array array['curricula','skills','skill_prerequisites','stage_skills','stage_questions',
    'review_criteria','machine_checks','reviews','review_points','review_batches','review_responses',
    'releases','release_items','publications','suspensions','reports'] loop
    execute format('alter table question_catalog.%I enable row level security', name);
    execute format('revoke all on question_catalog.%I from public, anon, authenticated, service_role', name);
    execute format('grant select on question_catalog.%I to kazu_catalog_review', name);
    execute format('create policy review_read on question_catalog.%I for select to kazu_catalog_review using (true)', name);
  end loop;
end $$;

-- The game's function reads only what is published.
create role kazu_question_serve nologin noinherit;
grant kazu_question_serve to postgres;
grant usage on schema question_catalog to kazu_question_serve;
grant select on question_catalog.publications, question_catalog.suspensions, question_catalog.versions,
  question_catalog.stages to kazu_question_serve;
create policy serve_read_publications on question_catalog.publications for select to kazu_question_serve using (true);
create policy serve_read_suspensions on question_catalog.suspensions for select to kazu_question_serve using (true);
create policy serve_read_versions on question_catalog.versions for select to kazu_question_serve using (
  exists (select 1 from question_catalog.publications p where p.fingerprint = versions.fingerprint));
create policy serve_read_stages on question_catalog.stages for select to kazu_question_serve using (true);
