// Writes SQL that loads the curriculum and the drafts into the DEV question database
// and publishes the drafts there. Running it again changes nothing that is unchanged.
//   node scripts/question-db-import.mjs <output folder> [commit]
//   supabase db query --remote=<DEV ref> --file <output folder>/NNN.sql   (in order)
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

process.env.EXPO_PUBLIC_KAZU_DEV_DRAFTS = '1'; // grade-one and grade-two titles
const { worldGrades } = await import('../src/domain/worldCatalog.ts');
const { gradeCurricula } = await import('../src/domain/curriculumStages.ts');
const { writeDevDrafts } = await import('./dev-draft-banks.mjs');

const out = process.argv[2];
const commit = process.argv[3] ?? '';
if (!out) throw new Error('Give an output folder.');
mkdirSync(out, { recursive: true });
const temp = mkdtempSync(join(tmpdir(), 'question-db-'));
writeDevDrafts(resolve('content/drafts'), temp);
const banks = new Map(readdirSync(join(temp, 'dev-drafts'))
  .filter(name => /^[a-z]\d\.[nts]\d\d\.json$/.test(name))
  .map(name => JSON.parse(readFileSync(join(temp, 'dev-drafts', name), 'utf8')))
  .map(bank => [bank.stageId, bank]));

const road = { normal: 'n', extra: 't', secret: 's' };
const curriculumId = 'jp-2026';
const islands = [], stages = [];
for (const [position, grade] of worldGrades.filter(grade => grade.id !== 'preschool').entries()) {
  islands.push({ id: grade.id, title: grade.title, name: grade.island, position: position + 1 });
  const first = { normal: 0 };
  first.extra = grade.stages.filter(stage => stage.kind === 'normal').length;
  first.secret = first.extra + grade.stages.filter(stage => stage.kind === 'extra').length;
  const rows = gradeCurricula[grade.id];
  for (const stage of grade.stages) {
    const number = stage.order - first[stage.kind] + 1;
    const id = 'toc.' + grade.id + '.' + road[stage.kind] + String(number).padStart(2, '0');
    const row = rows?.[stage.kind === 'normal' ? 'normal' : stage.kind === 'extra' ? 'trial' : 'legend'][number - 1];
    const size = stage.kind === 'secret' ? 1 : stage.kind === 'extra' ? 5 : 10;
    stages.push({ id, island: grade.id, title: stage.title, position: stage.order, unit: row?.[0] ?? banks.get(id)?.unit ?? '',
      skill: row?.[2] ?? '', kind: stage.kind, number, size, beta: stage.kind === 'secret' ? 1 : size * 2 });
  }
}
const known = new Set(stages.map(stage => stage.id));

const sha = text => createHash('sha256').update(text).digest('hex');
const questions = [];
for (const bank of banks.values()) {
  if (!known.has(bank.stageId)) throw new Error('No curriculum stage for ' + bank.stageId);
  bank.questions.forEach((question, order) => {
    const payload = JSON.stringify(question);
    questions.push({ id: question.id, stage: bank.stageId, order, payload, fp: sha(payload),
      stem: question.question, format: question.format ?? question.type, answer_format: question.type,
      difficulty: question.difficulty, figure: Boolean(question.diagram), skill: question.skillId ?? '',
      pattern: question.pattern ?? null, role: question.role ?? null,
      review: question.reviewVersion, screen: question.screenVersion,
      search: [question.id, question.question].join(' ').normalize('NFKC').toLowerCase(),
      exact: String(question.question) + '\n' + String(question.answer) });
  });
}

const block = (data, body) => {
  const json = JSON.stringify(data);
  if (json.includes('$qdb$') || body.includes('$imp$')) throw new Error('Unsafe text for SQL.');
  return 'do $imp$\ndeclare d jsonb := $qdb$' + json + '$qdb$;\nbegin\n' + body + '\nend $imp$;\n';
};
const files = [];
const write = sql => {
  const name = String(files.length).padStart(3, '0') + '.sql';
  writeFileSync(join(out, name), sql);
  files.push(name);
};

write(block({ islands, stages }, `
insert into question_catalog.curricula (id, guideline) values ('${curriculumId}', '2026-12-30 承認のカリキュラム')
  on conflict (id) do nothing;
insert into question_catalog.islands (id, title, name, position, grade_id)
  select id, title, name, position, id from jsonb_to_recordset(d->'islands') as t(id text, title text, name text, position integer)
  on conflict (id) do update set title = excluded.title, name = excluded.name;
insert into question_catalog.stages (id, island_id, grade_id, curriculum_id, title, child_title, position, unit, skill, kind,
    number, round_size, beta_target)
  select id, island, island, '${curriculumId}', title, title, position, unit, skill, kind, number, size, beta
    from jsonb_to_recordset(d->'stages') as t(id text, island text, title text, position integer, unit text, skill text,
      kind text, number integer, size integer, beta integer)
  on conflict (id) do update set title = excluded.title, child_title = excluded.child_title, unit = excluded.unit,
    skill = excluded.skill, round_size = excluded.round_size, beta_target = excluded.beta_target;`));

for (let start = 0; start < questions.length; start += 200) {
  write(block(questions.slice(start, start + 200), `
create temporary table incoming on commit drop as
  select * from jsonb_to_recordset(d) as t(id text, stage text, "order" integer, payload text, fp text, stem text,
    format text, answer_format text, difficulty smallint, figure boolean, skill text, pattern text, role text,
    review text, screen text, search text, exact text);
insert into question_catalog.versions (fingerprint, payload_text, question_id, number, previous, answer_format,
    difficulty, pattern, skill_id, role, review_mark, screen_mark)
  select i.fp, i.payload, i.id, coalesce((select max(v.number) from question_catalog.versions v where v.question_id = i.id), 0) + 1,
      (select q.fingerprint from question_catalog.questions q where q.id = i.id), i.answer_format, i.difficulty,
      i.pattern, i.skill, i.role, i.review, i.screen from incoming i
  on conflict (fingerprint) do nothing;
insert into question_catalog.questions (id, stage_id, stem, format, difficulty, has_figure, search, exact, active, status,
    fingerprint, created_at, updated_at, source, exposed)
  select id, stage, stem, format, difficulty, figure, search, exact, true, 'unreviewed', fp, now(), now(), 'draft', 'yes'
    from incoming
  on conflict (id) do update set stage_id = excluded.stage_id, stem = excluded.stem, format = excluded.format,
    difficulty = excluded.difficulty, has_figure = excluded.has_figure, search = excluded.search, exact = excluded.exact,
    fingerprint = excluded.fingerprint, status = 'unreviewed', reason = null,
    version = question_catalog.questions.version + 1, updated_at = now()
    where question_catalog.questions.fingerprint <> excluded.fingerprint;
insert into question_catalog.skills (id) select distinct skill from incoming where skill <> '' on conflict do nothing;
insert into question_catalog.stage_skills (stage_id, skill_id)
  select distinct stage, skill from incoming where skill <> '' on conflict do nothing;
insert into question_catalog.stage_questions (question_id, stage_id) select id, stage from incoming on conflict do nothing;
drop table incoming;`));
}

const release = 'dev-' + sha(questions.map(q => q.fp).join()).slice(0, 12);
write(block(questions.map(({ id, fp, stage }) => ({ id, fp, stage })), `
insert into question_catalog.releases (id, actor, approval, commit_sha, question_count)
  values ('${release}', 'K30', '開発環境だけ。未審査の下書き（本人の指示 2026-12-30）', '${commit.replace(/[^0-9a-f]/g, '')}', ${questions.length})
  on conflict (id) do nothing;
insert into question_catalog.release_items (release_id, question_id, fingerprint, stage_id)
  select '${release}', id, fp, stage from jsonb_to_recordset(d) as t(id text, fp text, stage text) on conflict do nothing;
insert into question_catalog.publications (question_id, fingerprint, stage_id, release_id)
  select id, fp, stage, '${release}' from jsonb_to_recordset(d) as t(id text, fp text, stage text)
  on conflict (question_id) do update set fingerprint = excluded.fingerprint, stage_id = excluded.stage_id,
    release_id = excluded.release_id, published_at = now()
    where question_catalog.publications.fingerprint <> excluded.fingerprint;`));

console.log(JSON.stringify({ islands: islands.length, stages: stages.length, questions: questions.length, files: files.length, release }));
