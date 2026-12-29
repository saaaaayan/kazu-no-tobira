-- Question database, design v0.3 (approved 2026-12-30), chapter 12.

-- Units, test stages and their ranges, free/premium history.
create table question_catalog.units (
  id text primary key,
  curriculum_id text not null references question_catalog.curricula,
  grade_id text not null,
  name text not null,
  position integer not null check (position >= 0)
);
alter table question_catalog.islands
  add column curriculum_id text references question_catalog.curricula,
  add column state text not null default 'published' check (state in ('hidden','published','suspended')),
  add column retired_at timestamptz;
alter table question_catalog.stages add column unit_id text references question_catalog.units;

-- Positions are unique within one curriculum, among rows still in use.
alter table question_catalog.islands drop constraint if exists islands_position_key;
create unique index islands_position_in_curriculum on question_catalog.islands (curriculum_id, position)
  where retired_at is null;
alter table question_catalog.stages drop constraint if exists stages_island_id_position_key;
alter table question_catalog.stages drop constraint if exists stages_kind_check;
alter table question_catalog.stages
  add constraint stages_kind_check check (kind in ('normal','extra','secret','check','midterm','final'));
create unique index stages_position_in_curriculum on question_catalog.stages (curriculum_id, island_id, kind, position)
  where retired_at is null;

create table question_catalog.test_ranges (
  test_stage_id text not null references question_catalog.stages,
  version integer not null check (version > 0),
  source_stage_id text not null references question_catalog.stages,
  primary key (test_stage_id, version, source_stage_id)
);
create table question_catalog.stage_access (
  id bigint generated always as identity primary key,
  stage_id text not null references question_catalog.stages,
  access text not null check (access in ('free','premium')),
  since timestamptz not null default now(),
  until timestamptz
);

-- Versions: their own id, and what grading and drawing a round need.
alter table question_catalog.versions
  add column version_id bigint generated always as identity,
  add column whole_number boolean not null default false,
  add column worded boolean,
  add column keep_choice_order boolean not null default false,
  add column field text,
  add column printable boolean not null default false,
  add column rights_checked_at timestamptz,
  add column exposed text not null default 'unknown' check (exposed in ('no','yes','unknown'));
alter table question_catalog.versions add constraint versions_version_id_key unique (version_id);
alter table question_catalog.versions add constraint versions_number_key unique (question_id, number);
alter table question_catalog.versions add constraint versions_question_version_key unique (question_id, version_id);
alter table question_catalog.versions
  add constraint versions_previous_fkey foreign key (previous) references question_catalog.versions;
alter table question_catalog.questions
  add constraint questions_replaced_by_fkey foreign key (replaced_by) references question_catalog.questions;
alter table question_catalog.suspensions
  add column kind text not null default 'temporary' check (kind in ('temporary','confirmed_error')),
  add constraint suspensions_fingerprint_fkey foreign key (fingerprint) references question_catalog.versions;
alter table question_catalog.reports
  add column category text not null default '',
  add column device text not null default '',
  add column fixed_fingerprint text references question_catalog.versions,
  add column suspension_id bigint references question_catalog.suspensions,
  add constraint reports_fingerprint_fkey foreign key (fingerprint) references question_catalog.versions;

-- Approval by question and version, reviewers, and review rows that cannot double.
create table question_catalog.approval_items (
  approval_id uuid not null references question_catalog.question_approvals,
  question_id text not null,
  version_id bigint not null,
  primary key (approval_id, question_id),
  foreign key (question_id, version_id) references question_catalog.versions (question_id, version_id)
);
create table question_catalog.reviewers (
  ai text not null,
  model text not null default '',
  company text not null,
  qualification text not null default '',
  primary key (ai, model)
);
alter table question_catalog.reviews
  add column fingerprint text references question_catalog.versions,
  add column criteria_version integer not null default 1;
alter table question_catalog.review_criteria add column version integer not null default 1;
alter table question_catalog.review_responses add column checked_by text not null default '';
alter table question_catalog.review_points add constraint review_points_once unique (review_id, item, kind, note);

-- Publications: one row for each stage a question is played in.
-- The old read policy on versions looks at the old table, so it goes first.
drop policy serve_read_versions on question_catalog.versions;
drop table question_catalog.publications;
drop table question_catalog.release_items;
alter table question_catalog.releases add column unreviewed_decision text not null default '';
create table question_catalog.release_items (
  release_id text not null references question_catalog.releases,
  stage_id text not null references question_catalog.stages,
  question_id text not null,
  version_id bigint not null,
  primary key (release_id, stage_id, question_id),
  foreign key (question_id, version_id) references question_catalog.versions (question_id, version_id)
);
create table question_catalog.publications (
  stage_id text not null references question_catalog.stages,
  question_id text not null,
  version_id bigint not null,
  release_id text not null references question_catalog.releases,
  published_at timestamptz not null default now(),
  primary key (stage_id, question_id),
  foreign key (question_id, version_id) references question_catalog.versions (question_id, version_id)
);
create table question_catalog.publication_states (
  stage_id text primary key references question_catalog.stages,
  state text not null default 'hidden' check (state in ('hidden','published','suspended')),
  changed_at timestamptz not null default now()
);

do $$
declare name text;
begin
  foreach name in array array['units','test_ranges','stage_access','approval_items','reviewers',
    'release_items','publications','publication_states'] loop
    execute format('alter table question_catalog.%I enable row level security', name);
    execute format('revoke all on question_catalog.%I from public, anon, authenticated, service_role', name);
    execute format('grant select on question_catalog.%I to kazu_catalog_review', name);
    execute format('create policy review_read on question_catalog.%I for select to kazu_catalog_review using (true)', name);
  end loop;
end $$;

-- The only way to publish. The same function everywhere: a version needs an approval and
-- passing independent reviews from two companies, unless the owner's recorded decision
-- for the trial period comes with the release.
create role kazu_question_publish nologin noinherit;
grant kazu_question_publish to postgres;
grant usage on schema question_catalog to kazu_question_publish;

create function question_catalog.publish(release text, actor text, approval text, commit_sha text,
  items jsonb, unreviewed_decision text default '')
returns integer language plpgsql security definer set search_path = ''
as $$
declare total integer;
begin
  create temporary table incoming on commit drop as
    select i.stage_id, i.question_id, v.version_id
      from jsonb_to_recordset(items) as i(stage_id text, question_id text, fingerprint text)
      join question_catalog.versions v on v.fingerprint = i.fingerprint and v.question_id = i.question_id;
  select count(*) into total from incoming;
  if total <> jsonb_array_length(items) then
    raise exception 'A question or version to publish does not exist';
  end if;
  if coalesce(unreviewed_decision, '') = '' and exists (
    select 1 from incoming i
     where not exists (select 1 from question_catalog.approval_items a
             where a.question_id = i.question_id and a.version_id = i.version_id)
        or (select count(distinct r.company) from question_catalog.reviews r
              join question_catalog.versions v on v.fingerprint = r.fingerprint
             where v.version_id = i.version_id and r.role = 'independent' and r.result = 'pass') < 2
        or exists (select 1 from question_catalog.reviews r
              join question_catalog.versions v on v.fingerprint = r.fingerprint
             where v.version_id = i.version_id and r.result = 'fail')) then
    raise exception 'Only reviewed and approved versions can be published';
  end if;
  insert into question_catalog.publication_states (stage_id)
    select distinct stage_id from incoming on conflict do nothing;
  perform 1 from question_catalog.publication_states
    where stage_id in (select stage_id from incoming) order by stage_id for update;
  insert into question_catalog.releases (id, actor, approval, commit_sha, question_count, unreviewed_decision)
    values (release, actor, approval, commit_sha, total, coalesce(unreviewed_decision, ''))
    on conflict (id) do nothing;
  insert into question_catalog.release_items (release_id, stage_id, question_id, version_id)
    select release, stage_id, question_id, version_id from incoming on conflict do nothing;
  insert into question_catalog.publications (stage_id, question_id, version_id, release_id)
    select stage_id, question_id, version_id, release from incoming
    on conflict (stage_id, question_id) do update
      set version_id = excluded.version_id, release_id = excluded.release_id, published_at = now()
      where question_catalog.publications.version_id <> excluded.version_id;
  update question_catalog.publication_states set state = 'published', changed_at = now()
    where stage_id in (select stage_id from incoming) and state = 'hidden';
  drop table incoming;
  return total;
end $$;
revoke all on function question_catalog.publish(text,text,text,text,jsonb,text) from public;
grant execute on function question_catalog.publish(text,text,text,text,jsonb,text) to kazu_question_publish;

-- The game reads only what is published and not suspended, down to the rows themselves.
drop policy serve_read_stages on question_catalog.stages;
grant select on question_catalog.publications, question_catalog.publication_states, question_catalog.islands
  to kazu_question_serve;
create policy serve_read_states on question_catalog.publication_states for select to kazu_question_serve
  using (state = 'published');
create policy serve_read_islands on question_catalog.islands for select to kazu_question_serve
  using (state = 'published');
create policy serve_read_stages on question_catalog.stages for select to kazu_question_serve
  using (retired_at is null and exists (select 1 from question_catalog.islands i where i.id = stages.island_id));
create policy serve_read_publications on question_catalog.publications for select to kazu_question_serve
  using (exists (select 1 from question_catalog.publication_states s where s.stage_id = publications.stage_id)
    and exists (select 1 from question_catalog.stages t where t.id = publications.stage_id));
create policy serve_read_versions on question_catalog.versions for select to kazu_question_serve
  using (exists (select 1 from question_catalog.publications p where p.version_id = versions.version_id));
