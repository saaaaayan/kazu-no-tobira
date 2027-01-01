// What the reviews say about the shown version of every active question, worked out in one pass.
// The same rules as question_catalog.content_passed, which asks one question at a time and is
// too heavy for a whole list on a small database. A change to those rules has to be made here too.
const ns = 'question_catalog';

export const reviewState = (which = 'q.active') => `with shown as (
    select q.id, v.review_mark from ${ns}.questions q
      join ${ns}.versions v on v.fingerprint = q.fingerprint where ${which}),
  latest as materialized (
    select distinct on (r.question_id, r.review_mark, r.kind, r.ai)
        r.question_id, r.review_mark, r.kind, r.ai, r.company, r.role, r.result, r.meta ->> 'codexChecked' as checked, r.meta ->> 'ownerException' as exception,
        r.review_mark = s.review_mark as here
      from ${ns}.judged_reviews r join shown s on s.id = r.question_id
     order by r.question_id, r.review_mark, r.kind, r.ai, r.round desc, r.reviewed_at desc, r.id desc),
  -- One walk over the reviews with no further joins: the planner guesses a few rows for joins of
  -- these lists and then compares every row with every other, which does not finish.
  flagged as (
    select latest.*,
        bool_or(not here and kind = 'content' and ai ilike 'codex%') over w as had_codex,
        min(review_mark) filter (where not here and kind = 'content' and ai ilike 'codex%' and result = 'fail') over w as fail_low,
        max(review_mark) filter (where not here and kind = 'content' and ai ilike 'codex%' and result = 'fail') over w as fail_high
      from latest window w as (partition by question_id)),
  -- "usable": a pass of the shown version that also read whatever Codex failed before.
  marked as (
    select flagged.*, kind = 'content' and result = 'pass'
        and (role = 'author' or (role = 'independent' and ai not ilike 'codex%'))
        and coalesce(fail_low is null or (fail_low = fail_high and checked = fail_low), false) as usable
      from flagged where here),
  tally as (
    select question_id,
        count(*) filter (where kind = 'content')::int as content_count,
        coalesce(bool_or(kind = 'content' and result = 'fail'), false) as content_fail,
        coalesce(bool_or(kind = 'screen' and result = 'pass'), false) as screen_pass,
        coalesce(bool_or(kind = 'screen' and result = 'fail'), false) as screen_fail,
        count(distinct company) filter (where kind = 'content' and role = 'independent' and result = 'pass') as companies,
        -- The owner's exceptions: 892 versions of 2027-01-01 and 14 named questions of 2027-01-02 (see content_passed).
        coalesce(bool_or(kind = 'content' and role = 'independent' and result = 'pass' and company = 'Anthropic'
          and (exception = '892-20270101' or (exception = '3-20270102'
            and question_id in ('draft:toc.e1.n20:008', 'draft:toc.e1.t06:001', 'draft:toc.e1.t06:002', 'draft:toc.e1.t06:003', 'draft:toc.e1.t06:004', 'draft:toc.e1.t06:005', 'draft:toc.e1.t06:006', 'draft:toc.e1.t06:007', 'draft:toc.e1.t06:008', 'draft:toc.e1.t06:009', 'draft:toc.e1.t06:010', 'draft:toc.e1.t10:003', 'draft:toc.e1.t10:006', 'draft:toc.e2.n43:014')))), false) as owner_pass,
        -- An author and another company's reader among the usable passes.
        coalesce(bool_or(had_codex), false)
          and count(*) filter (where usable and role = 'author') > 0
          and count(*) filter (where usable and role = 'independent') > 0
          and count(distinct company) filter (where usable) >= 2 as checked_pair
      from marked group by question_id),
  state as (
    select s.id as question_id, coalesce(t.content_count, 0) as content_count,
        coalesce(t.content_fail, false) as content_fail, coalesce(t.screen_pass, false) as screen_pass,
        coalesce(t.screen_fail, false) as screen_fail,
        not coalesce(t.content_fail, false)
          and (coalesce(t.companies, 0) >= 2 or coalesce(t.checked_pair, false) or coalesce(t.owner_pass, false)) as content_passed
      from shown s
      left join tally t on t.question_id = s.id)`;
