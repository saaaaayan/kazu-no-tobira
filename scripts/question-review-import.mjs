// Writes SQL that records review results against question versions.
//   node scripts/question-review-import.mjs <out.sql> <result.json>... [--versions <versions.json>]...
//        [--author "ai|model|company"] [--dry-run]
//   supabase db query --remote=<ref> --file <out.sql> --yes
// A result file: {"ai","model","company"?,"taskId"?,"kind"?,"reviews":[{"id","version"?,"result",
//   "role"?,"round"?,"kind"?,"screen"?,"points":[{"item","note","kind"?}]}],"notApplicable"?:[]}
// --versions fills the version of an entry that has none, by question id.
// --author records who made the versions named by these results, where nobody is recorded yet.
// --dry-run runs every statement and then raises, so nothing is written.
import { readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const companies = [[/claude/i, 'Anthropic'], [/codex|chatgpt|gpt/i, 'OpenAI'], [/antigravity|gemini/i, 'Google']];

export function reviewRows(result, versions, taskId, reviewedAt) {
  const ai = result.ai;
  if (!ai || !Array.isArray(result.reviews) || !result.reviews.length) throw new Error('No reviews in ' + taskId);
  const company = result.company ?? companies.find(([name]) => name.test(ai))?.[1];
  if (!company) throw new Error('Give the company of ' + ai);
  return result.reviews.map(review => {
    const version = review.version ?? versions[review.id];
    const kind = review.kind ?? result.kind ?? 'content';
    // Antigravity makes the drafts and reviews its own; the others look at them from outside.
    const role = review.role ?? (company === 'Google' ? 'author' : 'independent');
    const points = (review.points ?? []).map(p => ({ item: p.item, note: String(p.note ?? ''), kind: p.kind ?? 'required' }));
    if (!review.id || !version || !['pass', 'fail'].includes(review.result) || !['content', 'screen'].includes(kind) ||
        !['author', 'independent'].includes(role) || points.some(p => !Number.isInteger(p.item) || p.item < 1 || p.item > 16 ||
        !['required', 'suggestion'].includes(p.kind)) || (review.result === 'fail' && !points.length)) {
      throw new Error('Cannot read the review of ' + (review.id ?? '?') + ' in ' + taskId);
    }
    return { id: review.id, mark: version, ai, model: result.model ?? '', company, role, kind,
      round: review.round ?? result.round ?? 1, result: review.result, task: result.taskId ?? taskId, at: result.reviewedAt ?? reviewedAt,
      // codexChecked: the version Codex reviewed, when this review checked that its points are fixed.
      meta: { ...(review.screen === undefined ? {} : { screen: review.screen }),
        ...(review.codexChecked ? { codexChecked: String(review.codexChecked) } : {}) }, points };
  });
}

export function importSql(rows, { notApplicable = [], author, dryRun = false } = {}) {
  const tag = '$r' + randomBytes(6).toString('hex') + '$';
  const json = value => {
    const text = JSON.stringify(value);
    if (text.includes(tag)) throw new Error('Unsafe text for SQL.');
    return tag + text + tag + '::jsonb';
  };
  return `do $do$
declare d jsonb := ${json(rows)};
declare batches jsonb := ${json(notApplicable)};
declare author jsonb := ${json(author ?? null)};
declare missing text;
declare total integer;
begin
create temporary table incoming on commit drop as
  select r.*, v.fingerprint from jsonb_to_recordset(d) as r(id text, mark text, ai text, model text, company text,
      role text, kind text, round integer, result text, task text, at timestamptz, meta jsonb, points jsonb)
    left join lateral (select fingerprint from question_catalog.versions
      where question_id = r.id and review_mark = r.mark order by number desc limit 1) v on true;
select string_agg(id, ', ') into missing from incoming where fingerprint is null;
if missing is not null then raise exception 'No such version: %', left(missing, 500); end if;
insert into question_catalog.reviewers (ai, model, company)
  select distinct ai, model, company from incoming on conflict (ai, model) do nothing;
insert into question_catalog.reviews (question_id, review_mark, fingerprint, ai, model, company, role, kind, round,
    result, task_id, reviewed_at, meta)
  select id, mark, fingerprint, ai, model, company, role, kind, round, result, task, at, meta from incoming
  on conflict (question_id, review_mark, ai, task_id, round, kind) do update set model = excluded.model,
    company = excluded.company, role = excluded.role, result = excluded.result, reviewed_at = excluded.reviewed_at,
    fingerprint = excluded.fingerprint, meta = excluded.meta;
delete from question_catalog.review_points p using question_catalog.reviews v, incoming i
  where p.review_id = v.id and v.question_id = i.id and v.review_mark = i.mark and v.ai = i.ai
    and v.task_id = i.task and v.round = i.round and v.kind = i.kind;
insert into question_catalog.review_points (review_id, item, kind, note)
  select v.id, p.item, p.kind, p.note from incoming i
    join question_catalog.reviews v on v.question_id = i.id and v.review_mark = i.mark and v.ai = i.ai
      and v.task_id = i.task and v.round = i.round and v.kind = i.kind
    cross join lateral jsonb_to_recordset(i.points) as p(item integer, kind text, note text)
  on conflict do nothing;
insert into question_catalog.review_batches (task_id, ai, model, company, not_applicable)
  select task, ai, model, company, "notApplicable" from jsonb_to_recordset(batches)
    as b(task text, ai text, model text, company text, "notApplicable" jsonb)
  on conflict (task_id, ai) do update set model = excluded.model, company = excluded.company,
    not_applicable = excluded.not_applicable;
if author is not null then
  update question_catalog.versions v set author_ai = author->>'ai', author_model = author->>'model',
      author_company = author->>'company'
    from incoming i where v.question_id = i.id and v.review_mark = i.mark and v.author_ai is null;
end if;
select count(*) into total from incoming;
drop table incoming;
${dryRun ? "raise exception 'DRY RUN OK: % reviews, nothing written', total;\n" : ''}end $do$;
`;
}

export function main(args, now = new Date().toISOString()) {
  const results = [], versions = {};
  let author, dryRun = false;
  const [out, ...rest] = args;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--versions') Object.assign(versions, JSON.parse(readFileSync(rest[++i], 'utf8')));
    else if (rest[i] === '--author') {
      const [ai, model = '', company = ''] = rest[++i].split('|');
      author = { ai, model, company };
    } else if (rest[i] === '--dry-run') dryRun = true;
    else results.push(rest[i]);
  }
  if (!out || !results.length) throw new Error('Give an output file and at least one result file.');
  const rows = [], notApplicable = [];
  for (const file of results) {
    const result = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    const added = reviewRows(result, versions, basename(file, '.json'), now);
    rows.push(...added);
    notApplicable.push({ task: added[0].task, ai: added[0].ai, model: added[0].model, company: added[0].company,
      notApplicable: result.notApplicable ?? [] });
  }
  writeFileSync(out, importSql(rows, { notApplicable, author, dryRun }));
  return { reviews: rows.length, files: results.length, out };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) console.log(JSON.stringify(main(process.argv.slice(2))));
