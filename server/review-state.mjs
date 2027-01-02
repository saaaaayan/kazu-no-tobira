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
        -- The owner's exceptions: 892 versions of 2027-01-01 and 14 named questions, 133 rewritten ones, 22 more, 43 more, 14 more, 13 more and 2 more of 2027-01-02 (see content_passed).
        coalesce(bool_or(kind = 'content' and role = 'independent' and result = 'pass' and company = 'Anthropic'
          and (exception = '892-20270101' or (exception = '3-20270102'
            and question_id in ('draft:toc.e1.n20:008', 'draft:toc.e1.t06:001', 'draft:toc.e1.t06:002', 'draft:toc.e1.t06:003', 'draft:toc.e1.t06:004', 'draft:toc.e1.t06:005', 'draft:toc.e1.t06:006', 'draft:toc.e1.t06:007', 'draft:toc.e1.t06:008', 'draft:toc.e1.t06:009', 'draft:toc.e1.t06:010', 'draft:toc.e1.t10:003', 'draft:toc.e1.t10:006', 'draft:toc.e2.n43:014'))
          or (exception = '133-20270102' and question_id in ('draft:toc.e1.n02:008', 'draft:toc.e1.n11:002', 'draft:toc.e1.n11:003', 'draft:toc.e1.n11:004', 'draft:toc.e1.n11:009', 'draft:toc.e1.n11:010', 'draft:toc.e1.n11:011', 'draft:toc.e1.n13:001', 'draft:toc.e1.n13:011', 'draft:toc.e1.n14:001', 'draft:toc.e1.n14:002', 'draft:toc.e1.n14:011', 'draft:toc.e1.n14:012', 'draft:toc.e1.n14:015', 'draft:toc.e1.n15:010', 'draft:toc.e1.n15:011', 'draft:toc.e1.n15:013', 'draft:toc.e1.n16:004', 'draft:toc.e1.n16:011', 'draft:toc.e1.n16:012', 'draft:toc.e1.n17:011', 'draft:toc.e1.n17:014', 'draft:toc.e1.n19:012', 'draft:toc.e1.n20:011', 'draft:toc.e1.n20:012', 'draft:toc.e1.n21:003', 'draft:toc.e1.n21:004', 'draft:toc.e1.n21:013', 'draft:toc.e1.n21:014', 'draft:toc.e1.n22:003', 'draft:toc.e1.n22:013', 'draft:toc.e1.n23:013', 'draft:toc.e1.n24:001', 'draft:toc.e1.n24:002', 'draft:toc.e1.n24:003', 'draft:toc.e1.n24:004', 'draft:toc.e1.n24:006', 'draft:toc.e1.n24:007', 'draft:toc.e1.n24:008', 'draft:toc.e1.n24:009', 'draft:toc.e1.n24:010', 'draft:toc.e1.n24:011', 'draft:toc.e1.n24:012', 'draft:toc.e1.n24:013', 'draft:toc.e1.n24:014', 'draft:toc.e1.n24:016', 'draft:toc.e1.n24:017', 'draft:toc.e1.n24:018', 'draft:toc.e1.n24:019', 'draft:toc.e1.n24:020', 'draft:toc.e1.n24:021', 'draft:toc.e1.n24:022', 'draft:toc.e1.n24:027', 'draft:toc.e1.n24:028', 'draft:toc.e1.n24:029', 'draft:toc.e1.n24:030', 'draft:toc.e1.n26:001', 'draft:toc.e1.n26:007', 'draft:toc.e1.n26:011', 'draft:toc.e1.n28:001', 'draft:toc.e1.n28:011', 'draft:toc.e1.n28:013', 'draft:toc.e1.n31:003', 'draft:toc.e1.n31:006', 'draft:toc.e1.n31:008', 'draft:toc.e1.n31:009', 'draft:toc.e1.n31:010', 'draft:toc.e1.n31:013', 'draft:toc.e1.n31:016', 'draft:toc.e1.n32:001', 'draft:toc.e1.n32:002', 'draft:toc.e1.n32:003', 'draft:toc.e1.n32:005', 'draft:toc.e1.n32:009', 'draft:toc.e1.n32:011', 'draft:toc.e1.n32:012', 'draft:toc.e1.n32:013', 'draft:toc.e1.n32:015', 'draft:toc.e1.n33:001', 'draft:toc.e1.n33:002', 'draft:toc.e1.n33:005', 'draft:toc.e1.n33:006', 'draft:toc.e1.n33:011', 'draft:toc.e1.n33:012', 'draft:toc.e1.n33:014', 'draft:toc.e1.n33:015', 'draft:toc.e1.n33:016', 'draft:toc.e1.n35:002', 'draft:toc.e1.n35:003', 'draft:toc.e1.n35:012', 'draft:toc.e1.n35:013', 'draft:toc.e1.n35:015', 'draft:toc.e1.n42:004', 'draft:toc.e1.n42:005', 'draft:toc.e1.n43:004', 'draft:toc.e1.n43:005', 'draft:toc.e1.n50:011', 'draft:toc.e1.t02:001', 'draft:toc.e1.t05:003', 'draft:toc.e1.t05:005', 'draft:toc.e1.t05:007', 'draft:toc.e1.t05:009', 'draft:toc.e1.t07:008', 'draft:toc.e1.t07:009', 'draft:toc.e1.t10:005', 'draft:toc.e1.t10:008', 'draft:toc.e1.t10:010', 'draft:toc.e1.t13:007', 'draft:toc.e1.t19:006', 'draft:toc.e2.n04:009', 'draft:toc.e2.n07:001', 'draft:toc.e2.n16:014', 'draft:toc.e2.n25:003', 'draft:toc.e2.n46:015', 'draft:toc.e2.n48:016', 'draft:toc.e2.n49:018', 'draft:toc.e2.t03:002', 'draft:toc.e2.t03:004', 'draft:toc.e2.t07:001', 'draft:toc.e2.t07:004', 'draft:toc.e2.t07:005', 'draft:toc.e2.t07:008', 'draft:toc.e2.t09:006', 'draft:toc.e2.t10:002', 'draft:toc.e2.t10:003', 'draft:toc.e2.t10:004', 'draft:toc.e2.t10:009', 'draft:toc.e2.t17:002', 'draft:toc.e2.t17:005', 'draft:toc.e2.t17:006', 'draft:toc.e2.t17:007', 'draft:toc.e2.t17:008', 'draft:toc.e2.t17:010'))
          or (exception = 't03010-20270102' and question_id in ('draft:toc.e1.t03:010'))
          or (exception = 'n41020-20270102' and question_id in ('draft:toc.e2.n41:020'))
          or (exception = 'textfix13-20270102' and question_id in ('draft:toc.e1.t05:001', 'draft:toc.e1.t05:004', 'draft:toc.e1.t05:005', 'draft:toc.e1.t05:006', 'draft:toc.e1.t05:010', 'draft:toc.e1.t08:009', 'draft:toc.e1.t15:005', 'draft:toc.e1.t16:007', 'draft:toc.e2.n05:002', 'draft:toc.e2.n05:014', 'draft:toc.e2.n41:020', 'draft:toc.e2.n49:011', 'draft:toc.e2.t03:009'))
          or (exception = 'textfix14-20270102' and question_id in ('draft:toc.e1.n18:023', 'draft:toc.e1.t05:002', 'draft:toc.e1.t05:003', 'draft:toc.e1.t05:009', 'draft:toc.e1.t06:002', 'draft:toc.e1.t06:008', 'draft:toc.e2.n01:002', 'draft:toc.e2.n01:012', 'draft:toc.e2.n02:012', 'draft:toc.e2.n04:003', 'draft:toc.e2.n04:010', 'draft:toc.e2.n48:013', 'draft:toc.e2.t18:001', 'draft:toc.e2.t18:002'))
          or (exception = '43-20270102' and question_id in ('draft:toc.e1.n24:022', 'draft:toc.e1.n28:012', 'draft:toc.e1.n28:013', 'draft:toc.e1.n28:014', 'draft:toc.e1.n28:016', 'draft:toc.e1.n28:017', 'draft:toc.e1.n29:034', 'draft:toc.e1.n39:011', 'draft:toc.e1.n39:018', 'draft:toc.e1.n45:009', 'draft:toc.e1.n45:019', 'draft:toc.e1.t02:001', 'draft:toc.e1.t02:004', 'draft:toc.e1.t02:005', 'draft:toc.e1.t02:009', 'draft:toc.e1.t02:010', 'draft:toc.e1.t07:001', 'draft:toc.e1.t09:004', 'draft:toc.e1.t12:004', 'draft:toc.e2.n01:016', 'draft:toc.e2.n01:019', 'draft:toc.e2.n02:009', 'draft:toc.e2.n03:010', 'draft:toc.e2.n03:019', 'draft:toc.e2.n04:009', 'draft:toc.e2.n04:016', 'draft:toc.e2.n04:017', 'draft:toc.e2.n17:005', 'draft:toc.e2.n43:010', 'draft:toc.e2.n43:017', 'draft:toc.e2.n43:020', 'draft:toc.e2.n46:004', 'draft:toc.e2.n46:005', 'draft:toc.e2.n47:015', 'draft:toc.e2.n47:017', 'draft:toc.e2.n49:018', 'draft:toc.e2.t08:008', 'draft:toc.e2.t11:001', 'draft:toc.e2.t18:007', 'draft:toc.e2.t18:008', 'draft:toc.e2.t20:002', 'draft:toc.e2.t20:005', 'draft:toc.e2.t20:009'))
          or (exception = '22-20270102' and question_id in ('draft:toc.e1.n11:002', 'draft:toc.e1.n11:003', 'draft:toc.e1.n11:004', 'draft:toc.e1.n11:009', 'draft:toc.e1.n11:010', 'draft:toc.e1.n11:011', 'draft:toc.e1.n11:012', 'draft:toc.e1.n14:001', 'draft:toc.e1.n14:002', 'draft:toc.e1.n14:011', 'draft:toc.e1.n14:012', 'draft:toc.e1.n14:015', 'draft:toc.e1.n15:010', 'draft:toc.e1.n15:011', 'draft:toc.e1.n15:013', 'draft:toc.e1.n16:003', 'draft:toc.e1.n16:004', 'draft:toc.e1.n35:002', 'draft:toc.e1.n35:003', 'draft:toc.e1.n35:012', 'draft:toc.e1.n35:013', 'draft:toc.e1.n35:015')))), false) as owner_pass,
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
