-- Owner, 2027-01-02 (DECISIONS: 「3問の内容検証（2027-01-02）」, the 12 shelf questions added): they are
-- treated like the others, so a marked Claude review of the rewritten version passes them. The mark
-- is put only on those versions. As before, except for the list of questions.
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
    or exists (select 1 from current_version
       where exception = '3-20270102' and company = 'Anthropic' and role = 'independent' and result = 'pass'
         and target_question in ('draft:toc.e1.n20:008', 'draft:toc.e1.t06:001', 'draft:toc.e1.t06:002', 'draft:toc.e1.t06:003', 'draft:toc.e1.t06:004', 'draft:toc.e1.t06:005', 'draft:toc.e1.t06:006', 'draft:toc.e1.t06:007', 'draft:toc.e1.t06:008', 'draft:toc.e1.t06:009', 'draft:toc.e1.t06:010', 'draft:toc.e1.t10:003', 'draft:toc.e1.t10:006', 'draft:toc.e2.n43:014'))
    or (exists (select 1 from codex_before) and exists (
      select 1 from current_version a
        join current_version o on o.role = 'independent' and o.result = 'pass' and o.company <> a.company
          and o.ai not ilike 'codex%'
       where a.role = 'author' and a.result = 'pass' and not exists (
         select 1 from codex_before e where e.result = 'fail'
            and (a.checked is distinct from e.review_mark or o.checked is distinct from e.review_mark)))))
$$;
