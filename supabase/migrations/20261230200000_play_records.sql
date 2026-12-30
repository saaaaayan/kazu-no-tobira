-- What a player was asked and answered, recorded by the server (DD_SAVE, plan B of DD_QUESTION_DB).
-- A player is known only by a random key: no name, address or other personal detail.
create schema learning;
revoke all on schema learning from public, anon, authenticated, service_role;

create table learning.learners (
  id uuid primary key,
  secret_hash text not null unique check (secret_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  last_used_at timestamptz not null default now()
);
create table learning.attempts (
  id uuid primary key,
  learner_id uuid not null references learning.learners on delete cascade,
  stage_id text not null references question_catalog.stages,
  status text not null default 'in_progress' check (status in ('in_progress','confirmed','abandoned')),
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index attempts_one_in_progress on learning.attempts (learner_id) where status = 'in_progress';
create table learning.attempt_items (
  attempt_id uuid not null references learning.attempts on delete cascade,
  seq integer not null check (seq >= 0),
  question_id text not null,
  version_id bigint not null,
  primary key (attempt_id, seq),
  unique (attempt_id, question_id),
  foreign key (question_id, version_id) references question_catalog.versions (question_id, version_id)
);
create table learning.attempt_answers (
  attempt_id uuid not null,
  seq integer not null,
  input text not null check (length(input) <= 200),
  is_correct boolean not null,
  answered_at timestamptz not null default now(),
  primary key (attempt_id, seq),
  foreign key (attempt_id, seq) references learning.attempt_items on delete cascade
);
create table learning.results (
  attempt_id uuid primary key references learning.attempts on delete cascade,
  learner_id uuid not null references learning.learners on delete cascade,
  stage_id text not null,
  correct integer not null check (correct >= 0),
  total integer not null check (total > 0),
  confirmed_at timestamptz not null default now()
);

-- The server's role sees only the rows of the player named for the transaction.
create role kazu_play nologin noinherit;
grant kazu_play to postgres;
grant usage on schema learning, question_catalog to kazu_play;
grant select, insert, update, delete on learning.learners to kazu_play;
grant select, insert, update on learning.attempts to kazu_play;
grant select, insert on learning.attempt_items, learning.attempt_answers, learning.results to kazu_play;
grant select on question_catalog.versions, question_catalog.suspensions, question_catalog.stages to kazu_play;

alter table learning.learners enable row level security;
alter table learning.attempts enable row level security;
alter table learning.attempt_items enable row level security;
alter table learning.attempt_answers enable row level security;
alter table learning.results enable row level security;
create policy own on learning.learners for all to kazu_play
  using (id::text = current_setting('kazu.learner', true)
    or secret_hash = current_setting('kazu.secret', true) or last_used_at < now() - interval '90 days')
  with check (id::text = current_setting('kazu.learner', true));
create policy own on learning.attempts for all to kazu_play
  using (learner_id::text = current_setting('kazu.learner', true))
  with check (learner_id::text = current_setting('kazu.learner', true));
create policy own on learning.attempt_items for all to kazu_play
  using (exists (select 1 from learning.attempts a where a.id = attempt_id))
  with check (exists (select 1 from learning.attempts a where a.id = attempt_id));
create policy own on learning.attempt_answers for all to kazu_play
  using (exists (select 1 from learning.attempts a where a.id = attempt_id))
  with check (exists (select 1 from learning.attempts a where a.id = attempt_id));
create policy own on learning.results for all to kazu_play
  using (learner_id::text = current_setting('kazu.learner', true))
  with check (learner_id::text = current_setting('kazu.learner', true));
-- A version fixed in an attempt stays readable after a newer one is published.
create policy play_read_versions on question_catalog.versions for select to kazu_play
  using (exists (select 1 from learning.attempt_items i where i.version_id = versions.version_id));
create policy play_read_suspensions on question_catalog.suspensions for select to kazu_play using (true);
create policy play_read_stages on question_catalog.stages for select to kazu_play using (true);
