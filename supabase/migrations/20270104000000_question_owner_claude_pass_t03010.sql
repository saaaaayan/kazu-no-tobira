-- Owner, 2027-01-02 (DECISIONS: 「e1.t03:010 の内容の合格は Claude だけでよい」): this one question pass on a Claude review alone, for the
-- versions another Claude read (only those rows carry the mark). Everything else is unchanged.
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
    or exists (select 1 from current_version
       where exception = '133-20270102' and company = 'Anthropic' and role = 'independent' and result = 'pass'
         and target_question in ('draft:toc.e1.n02:008', 'draft:toc.e1.n11:002', 'draft:toc.e1.n11:003', 'draft:toc.e1.n11:004', 'draft:toc.e1.n11:009', 'draft:toc.e1.n11:010', 'draft:toc.e1.n11:011', 'draft:toc.e1.n13:001', 'draft:toc.e1.n13:011', 'draft:toc.e1.n14:001', 'draft:toc.e1.n14:002', 'draft:toc.e1.n14:011', 'draft:toc.e1.n14:012', 'draft:toc.e1.n14:015', 'draft:toc.e1.n15:010', 'draft:toc.e1.n15:011', 'draft:toc.e1.n15:013', 'draft:toc.e1.n16:004', 'draft:toc.e1.n16:011', 'draft:toc.e1.n16:012', 'draft:toc.e1.n17:011', 'draft:toc.e1.n17:014', 'draft:toc.e1.n19:012', 'draft:toc.e1.n20:011', 'draft:toc.e1.n20:012', 'draft:toc.e1.n21:003', 'draft:toc.e1.n21:004', 'draft:toc.e1.n21:013', 'draft:toc.e1.n21:014', 'draft:toc.e1.n22:003', 'draft:toc.e1.n22:013', 'draft:toc.e1.n23:013', 'draft:toc.e1.n24:001', 'draft:toc.e1.n24:002', 'draft:toc.e1.n24:003', 'draft:toc.e1.n24:004', 'draft:toc.e1.n24:006', 'draft:toc.e1.n24:007', 'draft:toc.e1.n24:008', 'draft:toc.e1.n24:009', 'draft:toc.e1.n24:010', 'draft:toc.e1.n24:011', 'draft:toc.e1.n24:012', 'draft:toc.e1.n24:013', 'draft:toc.e1.n24:014', 'draft:toc.e1.n24:016', 'draft:toc.e1.n24:017', 'draft:toc.e1.n24:018', 'draft:toc.e1.n24:019', 'draft:toc.e1.n24:020', 'draft:toc.e1.n24:021', 'draft:toc.e1.n24:022', 'draft:toc.e1.n24:027', 'draft:toc.e1.n24:028', 'draft:toc.e1.n24:029', 'draft:toc.e1.n24:030', 'draft:toc.e1.n26:001', 'draft:toc.e1.n26:007', 'draft:toc.e1.n26:011', 'draft:toc.e1.n28:001', 'draft:toc.e1.n28:011', 'draft:toc.e1.n28:013', 'draft:toc.e1.n31:003', 'draft:toc.e1.n31:006', 'draft:toc.e1.n31:008', 'draft:toc.e1.n31:009', 'draft:toc.e1.n31:010', 'draft:toc.e1.n31:013', 'draft:toc.e1.n31:016', 'draft:toc.e1.n32:001', 'draft:toc.e1.n32:002', 'draft:toc.e1.n32:003', 'draft:toc.e1.n32:005', 'draft:toc.e1.n32:009', 'draft:toc.e1.n32:011', 'draft:toc.e1.n32:012', 'draft:toc.e1.n32:013', 'draft:toc.e1.n32:015', 'draft:toc.e1.n33:001', 'draft:toc.e1.n33:002', 'draft:toc.e1.n33:005', 'draft:toc.e1.n33:006', 'draft:toc.e1.n33:011', 'draft:toc.e1.n33:012', 'draft:toc.e1.n33:014', 'draft:toc.e1.n33:015', 'draft:toc.e1.n33:016', 'draft:toc.e1.n35:002', 'draft:toc.e1.n35:003', 'draft:toc.e1.n35:012', 'draft:toc.e1.n35:013', 'draft:toc.e1.n35:015', 'draft:toc.e1.n42:004', 'draft:toc.e1.n42:005', 'draft:toc.e1.n43:004', 'draft:toc.e1.n43:005', 'draft:toc.e1.n50:011', 'draft:toc.e1.t02:001', 'draft:toc.e1.t05:003', 'draft:toc.e1.t05:005', 'draft:toc.e1.t05:007', 'draft:toc.e1.t05:009', 'draft:toc.e1.t07:008', 'draft:toc.e1.t07:009', 'draft:toc.e1.t10:005', 'draft:toc.e1.t10:008', 'draft:toc.e1.t10:010', 'draft:toc.e1.t13:007', 'draft:toc.e1.t19:006', 'draft:toc.e2.n04:009', 'draft:toc.e2.n07:001', 'draft:toc.e2.n16:014', 'draft:toc.e2.n25:003', 'draft:toc.e2.n46:015', 'draft:toc.e2.n48:016', 'draft:toc.e2.n49:018', 'draft:toc.e2.t03:002', 'draft:toc.e2.t03:004', 'draft:toc.e2.t07:001', 'draft:toc.e2.t07:004', 'draft:toc.e2.t07:005', 'draft:toc.e2.t07:008', 'draft:toc.e2.t09:006', 'draft:toc.e2.t10:002', 'draft:toc.e2.t10:003', 'draft:toc.e2.t10:004', 'draft:toc.e2.t10:009', 'draft:toc.e2.t17:002', 'draft:toc.e2.t17:005', 'draft:toc.e2.t17:006', 'draft:toc.e2.t17:007', 'draft:toc.e2.t17:008', 'draft:toc.e2.t17:010'))
    or exists (select 1 from current_version
       where exception = '22-20270102' and company = 'Anthropic' and role = 'independent' and result = 'pass'
         and target_question in ('draft:toc.e1.n11:002', 'draft:toc.e1.n11:003', 'draft:toc.e1.n11:004', 'draft:toc.e1.n11:009', 'draft:toc.e1.n11:010', 'draft:toc.e1.n11:011', 'draft:toc.e1.n11:012', 'draft:toc.e1.n14:001', 'draft:toc.e1.n14:002', 'draft:toc.e1.n14:011', 'draft:toc.e1.n14:012', 'draft:toc.e1.n14:015', 'draft:toc.e1.n15:010', 'draft:toc.e1.n15:011', 'draft:toc.e1.n15:013', 'draft:toc.e1.n16:003', 'draft:toc.e1.n16:004', 'draft:toc.e1.n35:002', 'draft:toc.e1.n35:003', 'draft:toc.e1.n35:012', 'draft:toc.e1.n35:013', 'draft:toc.e1.n35:015'))
    or exists (select 1 from current_version
       where exception = '43-20270102' and company = 'Anthropic' and role = 'independent' and result = 'pass'
         and target_question in ('draft:toc.e1.n24:022', 'draft:toc.e1.n28:012', 'draft:toc.e1.n28:013', 'draft:toc.e1.n28:014', 'draft:toc.e1.n28:016', 'draft:toc.e1.n28:017', 'draft:toc.e1.n29:034', 'draft:toc.e1.n39:011', 'draft:toc.e1.n39:018', 'draft:toc.e1.n45:009', 'draft:toc.e1.n45:019', 'draft:toc.e1.t02:001', 'draft:toc.e1.t02:004', 'draft:toc.e1.t02:005', 'draft:toc.e1.t02:009', 'draft:toc.e1.t02:010', 'draft:toc.e1.t07:001', 'draft:toc.e1.t09:004', 'draft:toc.e1.t12:004', 'draft:toc.e2.n01:016', 'draft:toc.e2.n01:019', 'draft:toc.e2.n02:009', 'draft:toc.e2.n03:010', 'draft:toc.e2.n03:019', 'draft:toc.e2.n04:009', 'draft:toc.e2.n04:016', 'draft:toc.e2.n04:017', 'draft:toc.e2.n17:005', 'draft:toc.e2.n43:010', 'draft:toc.e2.n43:017', 'draft:toc.e2.n43:020', 'draft:toc.e2.n46:004', 'draft:toc.e2.n46:005', 'draft:toc.e2.n47:015', 'draft:toc.e2.n47:017', 'draft:toc.e2.n49:018', 'draft:toc.e2.t08:008', 'draft:toc.e2.t11:001', 'draft:toc.e2.t18:007', 'draft:toc.e2.t18:008', 'draft:toc.e2.t20:002', 'draft:toc.e2.t20:005', 'draft:toc.e2.t20:009'))
    or exists (select 1 from current_version
       where exception = 'textfix14-20270102' and company = 'Anthropic' and role = 'independent' and result = 'pass'
         and target_question in ('draft:toc.e1.n18:023', 'draft:toc.e1.t05:002', 'draft:toc.e1.t05:003', 'draft:toc.e1.t05:009', 'draft:toc.e1.t06:002', 'draft:toc.e1.t06:008', 'draft:toc.e2.n01:002', 'draft:toc.e2.n01:012', 'draft:toc.e2.n02:012', 'draft:toc.e2.n04:003', 'draft:toc.e2.n04:010', 'draft:toc.e2.n48:013', 'draft:toc.e2.t18:001', 'draft:toc.e2.t18:002'))
    or exists (select 1 from current_version
       where exception = 'textfix13-20270102' and company = 'Anthropic' and role = 'independent' and result = 'pass'
         and target_question in ('draft:toc.e1.t05:001', 'draft:toc.e1.t05:004', 'draft:toc.e1.t05:005', 'draft:toc.e1.t05:006', 'draft:toc.e1.t05:010', 'draft:toc.e1.t08:009', 'draft:toc.e1.t15:005', 'draft:toc.e1.t16:007', 'draft:toc.e2.n05:002', 'draft:toc.e2.n05:014', 'draft:toc.e2.n41:020', 'draft:toc.e2.n49:011', 'draft:toc.e2.t03:009'))
    or exists (select 1 from current_version
       where exception = 'n41020-20270102' and company = 'Anthropic' and role = 'independent' and result = 'pass'
         and target_question in ('draft:toc.e2.n41:020'))
    or exists (select 1 from current_version
       where exception = 't03010-20270102' and company = 'Anthropic' and role = 'independent' and result = 'pass'
         and target_question in ('draft:toc.e1.t03:010'))
    or (exists (select 1 from codex_before) and exists (
      select 1 from current_version a
        join current_version o on o.role = 'independent' and o.result = 'pass' and o.company <> a.company
          and o.ai not ilike 'codex%'
       where a.role = 'author' and a.result = 'pass' and not exists (
         select 1 from codex_before e where e.result = 'fail'
            and (a.checked is distinct from e.review_mark or o.checked is distinct from e.review_mark)))))
$$;
