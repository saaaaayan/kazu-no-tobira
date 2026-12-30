// Writes SQL that records whether Codex's points on a question are serious.
//   node scripts/question-severity-import.mjs <out.sql> <judgement.json>... [--dry-run]
//   supabase db query --remote=<ref> --file <out.sql> --yes
// A judgement file: {"judgedBy":"K40","judgedAt"?,"items":[{"id","version","severe":true|false,"note"?}]}
// "version" is the review mark Codex reviewed. --dry-run runs everything and then raises.
import { readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export function severityRows(file, now) {
  if (!file.judgedBy || !Array.isArray(file.items) || !file.items.length) throw new Error('A judgement needs judgedBy and items.');
  return file.items.map(item => {
    if (!item.id || !/^[0-9a-f]{64}$/.test(item.version ?? '') || typeof item.severe !== 'boolean') {
      throw new Error('Cannot read the judgement of ' + (item.id ?? '?'));
    }
    return { id: item.id, mark: item.version, severe: item.severe, note: String(item.note ?? ''),
      by: file.judgedBy, at: file.judgedAt ?? now };
  });
}

export function severitySql(rows, { dryRun = false } = {}) {
  const tag = '$s' + randomBytes(6).toString('hex') + '$';
  const text = JSON.stringify(rows);
  if (text.includes(tag)) throw new Error('Unsafe text for SQL.');
  return `do $do$
declare d jsonb := ${tag}${text}${tag}::jsonb;
declare missing text;
declare total integer;
begin
select string_agg(i.id, ', ') into missing
  from jsonb_to_recordset(d) as i(id text, mark text)
 where not exists (select 1 from question_catalog.reviews r
   where r.question_id = i.id and r.review_mark = i.mark and r.ai ilike 'codex%');
if missing is not null then raise exception 'No Codex review of this version: %', left(missing, 500); end if;
insert into question_catalog.review_severity (question_id, review_mark, severe, note, judged_by, judged_at)
  select i.id, i.mark, i.severe, i.note, i.by, i.at
    from jsonb_to_recordset(d) as i(id text, mark text, severe boolean, note text, by text, at timestamptz)
   where not exists (select 1 from question_catalog.review_severity j
     where j.question_id = i.id and j.review_mark = i.mark and j.severe = i.severe and j.note = i.note and j.judged_by = i.by);
get diagnostics total = row_count;
${dryRun ? "raise exception 'DRY RUN OK: % new judgements, nothing written', total;" : "raise notice '% new judgements', total;"}
end $do$;
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [out, ...args] = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const now = new Date().toISOString();
  const rows = args.filter(a => a !== '--dry-run').flatMap(path => severityRows(JSON.parse(readFileSync(path, 'utf8')), now));
  if (!out || !rows.length) throw new Error('Usage: question-severity-import.mjs <out.sql> <judgement.json>... [--dry-run]');
  writeFileSync(out, severitySql(rows, { dryRun }));
  console.log(JSON.stringify({ judgements: rows.length, serious: rows.filter(r => r.severe).length, out }));
}
