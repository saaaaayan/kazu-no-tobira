-- The departure door (DD_QUIZ 6, DD_PROGRESS 4): a learner's placement and the questions fixed
-- for it, and a registered player whose start is still to be chosen. Only additions: no row,
-- column or rule that exists is removed or rewritten.

create table learning.departures (
  learner_id uuid primary key references learning.learners on delete cascade,
  -- The school grade it was first opened with; taking it again starts from the same one.
  grade text not null check (grade ~ '^(preschool|e[1-6]|j[1-3]|h[1-3]|general)$'),
  status text not null default 'open' check (status in ('open','recommended','abandoned')),
  -- Where the search stands and the answers of the finished blocks.
  state jsonb not null,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create table learning.departure_items (
  learner_id uuid not null references learning.departures on delete cascade,
  grade text not null,
  seq integer not null check (seq between 0 and 4),
  stage_id text not null references question_catalog.stages,
  question_id text not null,
  version_id bigint not null,
  primary key (learner_id, grade, seq),
  foreign key (question_id, version_id) references question_catalog.versions (question_id, version_id)
);
alter table learning.departures enable row level security;
alter table learning.departure_items enable row level security;
grant select, insert, update, delete on learning.departures to kazu_play, kazu_member_play;
grant select, insert, delete on learning.departure_items to kazu_play, kazu_member_play;

-- A guest's door is reached only while the record still belongs to the device's key.
create policy own on learning.departures for all to kazu_play
  using (learner_id::text = current_setting('kazu.learner', true)
    and exists (select 1 from learning.learners l where l.id = learner_id))
  with check (learner_id::text = current_setting('kazu.learner', true)
    and exists (select 1 from learning.learners l where l.id = learner_id));
create policy member on learning.departures for all to kazu_member_play
  using (learner_id::text = current_setting('kazu.learner', true) and learning.own_learner(learner_id))
  with check (learner_id::text = current_setting('kazu.learner', true) and learning.own_learner(learner_id));
create policy own on learning.departure_items for all to kazu_play, kazu_member_play
  using (exists (select 1 from learning.departures d where d.learner_id = departure_items.learner_id))
  with check (exists (select 1 from learning.departures d where d.learner_id = departure_items.learner_id));
-- A version fixed for a door stays readable after a newer one is published.
create policy departure_read_versions on question_catalog.versions for select to kazu_play, kazu_member_play
  using (exists (select 1 from learning.departure_items i where i.version_id = versions.version_id));

-- A registered player who chose the departure door chooses the start once, in the game.
alter table learner_accounts.players add column start_pending boolean not null default false;
grant insert (start_pending) on learner_accounts.players to kazu_learner_api;

-- The only way a start changes: this account's player now playing, and only while it is still pending.
create function learner_accounts.confirm_start(target uuid, island text) returns boolean
language sql security definer set search_path = ''
as $$
  with chosen as (
    update learner_accounts.players p set start_grade = island, start_pending = false
    where p.learner_id = target and p.start_pending
      and p.user_id::text = current_setting('kazu.learner_user_id', true)
      and p.learner_id::text = current_setting('kazu.learner', true)
      and p.state = 'active' and p.delete_requested_at is null
      and island ~ '^(preschool|e[1-6]|j[1-3]|h[1-3])$'
    returning 1
  )
  select exists (select 1 from chosen)
$$;
revoke all on function learner_accounts.confirm_start(uuid, text) from public, anon, authenticated, service_role;
grant usage on schema learner_accounts to kazu_member_play;
grant execute on function learner_accounts.confirm_start(uuid, text) to kazu_member_play;
