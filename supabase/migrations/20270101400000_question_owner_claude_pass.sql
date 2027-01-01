-- Owner, 2027-01-01 (DECISIONS: 「Claudeだけで合格」): for the 892 versions rewritten that day only, one
-- content review by a Claude that had no part in the rewrite passes. Only those versions carry the
-- mark 'ownerException'; the review importer cannot write it, and later versions do not get it (a
-- version that only looks different keeps it with the rest of the carried pass).
-- A failed review of the version still rejects it. server/review-state.mjs has the same rule.
create or replace function question_catalog.content_passed(target_question text, target_mark text)
returns boolean language sql stable set search_path = ''
as $$
  with latest as (
    select distinct on (review_mark, ai) review_mark, ai, company, role, result, meta ->> 'codexChecked' as checked,
      meta ->> 'ownerException' as exception
      from question_catalog.judged_reviews
     where question_id = target_question and kind = 'content'
     order by review_mark, ai, round desc, reviewed_at desc, id desc),
  current_version as (select * from latest where review_mark = target_mark),
  codex_before as (select * from latest where review_mark <> target_mark and ai ilike 'codex%')
  select not exists (select 1 from current_version where result = 'fail') and (
    (select count(distinct company) from current_version where role = 'independent' and result = 'pass') >= 2
    or exists (select 1 from current_version
       where exception = '892-20270101' and company = 'Anthropic' and role = 'independent' and result = 'pass')
    or (exists (select 1 from codex_before) and exists (
      select 1 from current_version a
        join current_version o on o.role = 'independent' and o.result = 'pass' and o.company <> a.company
          and o.ai not ilike 'codex%'
       where a.role = 'author' and a.result = 'pass' and not exists (
         select 1 from codex_before e where e.result = 'fail'
            and (a.checked is distinct from e.review_mark or o.checked is distinct from e.review_mark)))))
$$;
