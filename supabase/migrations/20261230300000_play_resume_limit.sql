-- A hint used before an answer is kept, so that a resumed round cannot claim a clean result.
alter table learning.attempt_answers add column used_hint boolean not null default false;

-- How many player keys were issued in each hour. No address or device is recorded.
create table learning.issue_counts (
  hour timestamptz primary key,
  count integer not null default 0 check (count >= 0)
);
alter table learning.issue_counts enable row level security;
grant select, insert, update, delete on learning.issue_counts to kazu_play;
create policy count_issues on learning.issue_counts for all to kazu_play using (true) with check (true);
