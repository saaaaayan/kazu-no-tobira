-- The owner looks at the study page of each stage and says OK or asks for a change (C63). Every
-- press is kept; the latest one of a page and a device counts. content_mark tells which text was seen,
-- so a page changed since then is looked at again. Only the administrator's function reads or adds.
create table question_catalog.lesson_reviews (
  id bigint generated always as identity primary key,
  lesson_id text not null check (lesson_id ~ '^[a-z0-9]{2,12}\.stage-[nts][0-9]{2}$'),
  content_mark text not null check (content_mark ~ '^[a-f0-9]{16}$'),
  device text not null check (device in ('phone', 'pc')),
  result text not null check (result in ('ok', 'fix', 'none')),
  -- The page of the lesson shown at the press, from 1.
  page integer not null check (page between 1 and 100),
  note text not null default '' check (length(note) <= 1000),
  actor uuid not null,
  recorded_at timestamptz not null default now()
);
create index lesson_reviews_latest on question_catalog.lesson_reviews (lesson_id, device, id desc);

alter table question_catalog.lesson_reviews enable row level security;
revoke all on question_catalog.lesson_reviews from public, anon, authenticated, service_role;
-- No update or delete: the history is only added to.
grant select, insert on question_catalog.lesson_reviews to kazu_catalog_review;
create policy review_read_lesson_reviews on question_catalog.lesson_reviews for select to kazu_catalog_review using (true);
create policy review_add_lesson_reviews on question_catalog.lesson_reviews for insert to kazu_catalog_review with check (true);
