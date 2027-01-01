// Carries the AI content pass of an earlier version to a version that only looks different (owner,
// 2027-01-01: 「画面しか修正していない問題は内容検証いらない」). Only line breaks and spaces may differ:
// the words, numbers, signs, choices, answer, hints, explanation and figure must be the same, so one
// changed character means a new review. The screen review and the owner's check are not carried.
// The release runs it after loading the drafts; it can also be written to a file on its own:
//   node scripts/question-db-carry.mjs <out.sql> [--ids <ids.json>] [--dry-run]
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ns = 'question_catalog';
// Not read by anyone: the identifiers of the versions and the sorting of the question.
const NOT_CONTENT = ['id', 'difficulty', 'pattern', 'skillId', 'role', 'reviewVersion', 'screenVersion'];
const B = '\\';
// The content as text, with the line breaks written in strings turned into spaces.
const text = column => `replace(replace(replace(replace(replace((${column}::jsonb - array[${NOT_CONTENT.map(key => "'" + key + "'")}])::text,
        '${B}${B}', chr(1)), '${B}n', ' '), '${B}r', ' '), '${B}t', ' '), chr(1), '${B}${B}')`;
const same = column => `regexp_replace(${text(column)}, '[[:space:]　]', '', 'g')`;
// Spaces must not join or part numbers.
const numbers = column => `array(select m[1] from regexp_matches(${text(column)}, '[0-9０-９]+', 'g') m)`;

export function carrySql({ ids, dryRun = false } = {}) {
  if (ids?.some(id => !/^draft:toc\.[a-z0-9]+\.[a-z]\d\d:\d{3}$/.test(id))) throw new Error('Unexpected question id.');
  const only = ids ? ` and q.id = any(array[${ids.map(id => "'" + id + "'")}]::text[])` : '';
  return `do $carry$
declare total integer;
begin
create temporary table carried on commit drop as
  with shown as (
    select q.id, v.review_mark as mark, v.fingerprint, v.payload_text from ${ns}.questions q
      join ${ns}.versions v on v.fingerprint = q.fingerprint
     where q.active and q.id like 'draft:%'${only}
       and not exists (select 1 from ${ns}.reviews r where r.question_id = q.id and r.review_mark = v.review_mark
         and r.kind = 'content'))
  select s.id, s.mark, s.fingerprint, o.mark as old from shown s cross join lateral (
    select v.review_mark as mark from ${ns}.versions v
     where v.question_id = s.id and v.review_mark <> s.mark
       and ${same('v.payload_text')} = ${same('s.payload_text')}
       and ${numbers('v.payload_text')} = ${numbers('s.payload_text')}
       and ${ns}.content_passed(s.id, v.review_mark)
     order by v.number desc limit 1) o;
-- The passing reading of each reviewer of the earlier version, marked as carried.
insert into ${ns}.reviews (question_id, review_mark, fingerprint, ai, model, company, role, kind, round, result,
    task_id, reviewed_at, meta)
  select c.id, c.mark, c.fingerprint, r.ai, r.model, r.company, r.role, 'content', r.round, 'pass',
      'carry:' || c.old, r.reviewed_at,
      r.meta || jsonb_build_object('carriedFrom', c.old, 'originalResult', r.result, 'originalTask', r.task_id)
    from carried c cross join lateral (
      select distinct on (x.ai) x.*, j.result as judged from ${ns}.reviews x
        join ${ns}.judged_reviews j on j.id = x.id
       where x.question_id = c.id and x.review_mark = c.old and x.kind = 'content'
       order by x.ai, x.round desc, x.reviewed_at desc, x.id desc) r
   where r.judged = 'pass'
  on conflict do nothing;
delete from ${ns}.reviews r using carried c
  where r.question_id = c.id and r.review_mark = c.mark and r.task_id like 'carry:%'
    and not ${ns}.content_passed(c.id, c.mark);
select count(*) into total from carried c where ${ns}.content_passed(c.id, c.mark);
${dryRun ? "raise exception 'DRY RUN OK: % carried, nothing written', total;" : "raise notice 'content passes carried: %', total;"}
end $carry$;
`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [out, ...rest] = process.argv.slice(2);
  if (!out) throw new Error('Give an output file.');
  const at = rest.indexOf('--ids');
  const ids = at < 0 ? undefined : JSON.parse(readFileSync(rest[at + 1], 'utf8'));
  writeFileSync(out, carrySql({ ids, dryRun: rest.includes('--dry-run') }));
}
