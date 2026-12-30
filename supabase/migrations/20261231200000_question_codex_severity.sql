-- Codex is asked to find serious defects only (owner's decision 2026-12-30): a Codex content
-- review that fails a question counts as a fail unless its points were judged not serious.
-- The review itself is never rewritten; the judgement is kept beside it, newest first.
create table question_catalog.review_severity (
  id bigint generated always as identity primary key,
  question_id text not null,
  review_mark text not null,
  severe boolean not null,
  note text not null default '',
  judged_by text not null check (judged_by <> ''),
  judged_at timestamptz not null default now()
);
create index review_severity_version on question_catalog.review_severity (question_id, review_mark, judged_at desc);
alter table question_catalog.review_severity enable row level security;
revoke all on question_catalog.review_severity from public, anon, authenticated, service_role;

-- The reviews as they count. Until a Codex fail has been judged, it stays a fail.
create view question_catalog.judged_reviews as
  select r.id, r.question_id, r.review_mark, r.ai, r.company, r.role, r.kind, r.round, r.reviewed_at, r.meta,
      case when r.kind = 'content' and r.ai ilike 'codex%' and r.result = 'fail' and s.severe = false
        then 'pass' else r.result end as result
    from question_catalog.reviews r
    left join lateral (select severe from question_catalog.review_severity j
       where j.question_id = r.question_id and j.review_mark = r.review_mark
       order by j.judged_at desc, j.id desc limit 1) s on true;
revoke all on question_catalog.judged_reviews from public, anon, authenticated, service_role;
grant select on question_catalog.judged_reviews to kazu_catalog_review;

-- As before, reading the reviews as they count.
create or replace function question_catalog.content_passed(target_question text, target_mark text)
returns boolean language sql stable set search_path = ''
as $$
  with latest as (
    select distinct on (review_mark, ai) review_mark, ai, company, role, result, meta ->> 'codexChecked' as checked
      from question_catalog.judged_reviews
     where question_id = target_question and kind = 'content'
     order by review_mark, ai, round desc, reviewed_at desc, id desc),
  current_version as (select * from latest where review_mark = target_mark),
  codex_before as (select * from latest where review_mark <> target_mark and ai ilike 'codex%')
  select not exists (select 1 from current_version where result = 'fail') and (
    (select count(distinct company) from current_version where role = 'independent' and result = 'pass') >= 2
    or (exists (select 1 from codex_before) and exists (
      select 1 from current_version a
        join current_version o on o.role = 'independent' and o.result = 'pass' and o.company <> a.company
          and o.ai not ilike 'codex%'
       where a.role = 'author' and a.result = 'pass' and not exists (
         select 1 from codex_before e where e.result = 'fail'
            and (a.checked is distinct from e.review_mark or o.checked is distinct from e.review_mark)))))
$$;
