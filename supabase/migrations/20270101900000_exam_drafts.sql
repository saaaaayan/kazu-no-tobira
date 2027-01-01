-- Midterm and final tests (C64, DD_SAVE): answers are kept while the test is being taken and
-- can be changed until it is handed in. Nothing is judged before that.
-- Additive only: one new table and one new column with a default. Nothing existing is changed.
create table learning.attempt_drafts (
  attempt_id uuid not null,
  seq integer not null,
  -- Null means the player skipped the question.
  input text check (length(input) <= 200),
  -- The screen's own count of changes: an older save that arrives late changes nothing.
  rev bigint not null check (rev > 0),
  primary key (attempt_id, seq),
  foreign key (attempt_id, seq) references learning.attempt_items on delete cascade
);
-- Where the player was, to go on from there; the count keeps a late save from moving it back.
alter table learning.attempts add column position integer not null default 0 check (position >= 0);
alter table learning.attempts add column position_rev bigint not null default 0;

grant select, insert on learning.attempt_drafts to kazu_play, kazu_member_play;
grant update (input, rev) on learning.attempt_drafts to kazu_play, kazu_member_play;
grant update (position, position_rev) on learning.attempts to kazu_play, kazu_member_play;

alter table learning.attempt_drafts enable row level security;
-- The attempts' own policies decide whose attempt it is. A finished attempt's drafts can be
-- read (the result can be shown again) but not written.
create policy own_read on learning.attempt_drafts for select to kazu_play, kazu_member_play
  using (exists (select 1 from learning.attempts a where a.id = attempt_id));
create policy own_keep on learning.attempt_drafts for insert to kazu_play, kazu_member_play
  with check (exists (select 1 from learning.attempts a where a.id = attempt_id and a.status = 'in_progress'));
create policy own_change on learning.attempt_drafts for update to kazu_play, kazu_member_play
  using (exists (select 1 from learning.attempts a where a.id = attempt_id and a.status = 'in_progress'))
  with check (exists (select 1 from learning.attempts a where a.id = attempt_id and a.status = 'in_progress'));
