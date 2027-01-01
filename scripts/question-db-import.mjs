// Writes SQL that loads the curriculum and the drafts into the question database of one environment
// and publishes the drafts there. Running it again changes nothing that is unchanged.
//   node scripts/question-db-import.mjs <output folder> [commit] [test|prod]
//   supabase db query --remote=<ref> --file <output folder>/NNN.sql   (in order)
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { carrySql } from './question-db-carry.mjs';

process.env.EXPO_PUBLIC_KAZU_DEV_DRAFTS = '1'; // grade-one and grade-two titles
const { worldIslands } = await import('../src/domain/worldCatalog.ts');
const { gradeCurricula } = await import('../src/domain/curriculumStages.ts');
const { checkpointsFor } = await import('../src/domain/stageStructure.ts');
const { writeDevDrafts } = await import('./dev-draft-banks.mjs');
const { preschoolBanks } = await import('./preschool-banks.mjs');

const out = process.argv[2];
const commit = process.argv[3] ?? '';
const site = { test: { id: 'test', name: 'テスト' }, prod: { id: 'prod', name: '本番' } }[process.argv[4]] ?? { id: 'dev', name: '開発' };
if (!out) throw new Error('Give an output folder.');
mkdirSync(out, { recursive: true });
const temp = mkdtempSync(join(tmpdir(), 'question-db-'));
writeDevDrafts(resolve('content/drafts'), temp);
const banks = new Map(readdirSync(join(temp, 'dev-drafts'))
  .filter(name => /^[a-z]\d\.[nts]\d\d\.json$/.test(name))
  .map(name => JSON.parse(readFileSync(join(temp, 'dev-drafts', name), 'utf8')))
  .map(bank => [bank.stageId, bank]));
for (const bank of preschoolBanks()) banks.set(bank.stageId, bank);

const road = { normal: 'n', extra: 't', secret: 's' };
const curriculumId = 'jp-2026';
const islands = [], stages = [], units = [], ranges = [];
// The thirteen school islands. The three advanced islands have no curriculum yet.
const school = worldIslands.filter(island => !['sage', 'champion', 'cosmos'].includes(island.id));
for (const [position, grade] of school.entries()) {
  islands.push({ id: grade.id, title: grade.title, name: grade.island, position: position + 1 });
  const first = { normal: 0 };
  first.extra = grade.stages.filter(stage => stage.kind === 'normal').length;
  first.secret = first.extra + grade.stages.filter(stage => stage.kind === 'extra').length;
  const rows = gradeCurricula[grade.id];
  const unitIds = new Map();
  const unitId = name => {
    if (!name) return null;
    if (!unitIds.has(name)) {
      unitIds.set(name, grade.id + '.u' + String(unitIds.size + 1).padStart(2, '0'));
      units.push({ id: unitIds.get(name), grade: grade.id, name, position: unitIds.size });
    }
    return unitIds.get(name);
  };
  const tocId = (letter, number) => 'toc.' + grade.id + '.' + letter + String(number).padStart(2, '0');
  const normalIds = [];
  for (const stage of grade.stages) {
    const number = stage.order - first[stage.kind] + 1;
    const id = tocId(road[stage.kind], number);
    const row = rows?.[stage.kind === 'normal' ? 'normal' : stage.kind === 'extra' ? 'trial' : 'legend'][number - 1];
    const size = stage.kind === 'secret' ? 1 : stage.kind === 'extra' || grade.id === 'preschool' ? 5 : 10;
    const unit = row?.[0] ?? banks.get(id)?.unit ?? grade.units[stage.unitIndex]?.title ?? '';
    if (stage.kind === 'normal') normalIds.push(id);
    stages.push({ id, island: grade.id, title: stage.title, position: stage.order, unit, unit_id: unitId(unit),
      skill: row?.[2] ?? '', kind: stage.kind, number, size, beta: stage.kind === 'secret' ? 1 : size * 2 });
  }
  // Tests draw from the adventure road: every five stages, the first half, and all of it.
  const test = (letter, kind, number, title, sources) => {
    const id = tocId(letter, number);
    stages.push({ id, island: grade.id, title, position: number - 1, unit: '', unit_id: null, skill: '', kind,
      number, size: null, beta: null });
    for (const source of sources) ranges.push({ test: id, source });
  };
  for (const item of checkpointsFor(grade)) {
    test('c', 'check', item.number, 'かくにんテスト ' + item.number,
      normalIds.slice((item.number - 1) * 5, item.number * 5));
  }
  test('m', 'midterm', 1, 'ちゅうかんテスト', normalIds.slice(0, Math.floor(normalIds.length / 2)));
  test('f', 'final', 1, 'がくねんまつテスト', normalIds);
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
      exact: String(question.question) + '\n' + String(question.answer),
      whole: question.type === 'number' && Number.isInteger(Number(question.answer)) && Number(question.answer) >= 0 });
  });
}

const block = (data, body) => {
  const json = JSON.stringify(data);
  if (json.includes('$qdb$') || json.includes('$imp$') || body.includes('$imp$')) throw new Error('Unsafe text for SQL.');
  return 'do $imp$\ndeclare d jsonb := $qdb$' + json + '$qdb$;\nbegin\n' + body + '\nend $imp$;\n';
};
const files = [];
const write = sql => {
  const name = String(files.length).padStart(3, '0') + '.sql';
  writeFileSync(join(out, name), sql);
  files.push(name);
};

write(block({ islands, stages, units, ranges }, `
insert into question_catalog.curricula (id, guideline) values ('${curriculumId}', '2026-12-30 承認のカリキュラム')
  on conflict (id) do nothing;
insert into question_catalog.islands (id, title, name, position, grade_id, curriculum_id)
  select id, title, name, position, id, '${curriculumId}' from jsonb_to_recordset(d->'islands') as t(id text, title text, name text, position integer)
  on conflict (id) do update set title = excluded.title, name = excluded.name, position = excluded.position,
    curriculum_id = excluded.curriculum_id;
insert into question_catalog.units (id, curriculum_id, grade_id, name, position)
  select id, '${curriculumId}', grade, name, position
    from jsonb_to_recordset(d->'units') as t(id text, grade text, name text, position integer)
  on conflict (id) do update set name = excluded.name, position = excluded.position;
insert into question_catalog.stages (id, island_id, grade_id, curriculum_id, title, child_title, position, unit, skill, kind,
    number, round_size, beta_target, unit_id)
  select id, island, island, '${curriculumId}', title, title, position, unit, skill, kind, number, size, beta, unit_id
    from jsonb_to_recordset(d->'stages') as t(id text, island text, title text, position integer, unit text, skill text,
      kind text, number integer, size integer, beta integer, unit_id text)
  on conflict (id) do update set title = excluded.title, child_title = excluded.child_title, unit = excluded.unit,
    skill = excluded.skill, round_size = excluded.round_size, beta_target = excluded.beta_target,
    unit_id = excluded.unit_id, position = excluded.position;
insert into question_catalog.test_ranges (test_stage_id, version, source_stage_id)
  select test, 1, source from jsonb_to_recordset(d->'ranges') as t(test text, source text) on conflict do nothing;`));

for (let start = 0; start < questions.length; start += 200) {
  write(block(questions.slice(start, start + 200), `
create temporary table incoming on commit drop as
  select * from jsonb_to_recordset(d) as t(id text, stage text, "order" integer, payload text, fp text, stem text,
    format text, answer_format text, difficulty smallint, whole boolean, figure boolean, skill text, pattern text, role text,
    review text, screen text, search text, exact text);
insert into question_catalog.versions (fingerprint, payload_text, question_id, number, previous, answer_format,
    difficulty, pattern, skill_id, role, review_mark, screen_mark, whole_number, exposed)
  select i.fp, i.payload, i.id, coalesce((select max(v.number) from question_catalog.versions v where v.question_id = i.id), 0) + 1,
      (select q.fingerprint from question_catalog.questions q where q.id = i.id), i.answer_format, i.difficulty,
      i.pattern, i.skill, i.role, i.review, i.screen, i.whole, 'yes' from incoming i
  on conflict (fingerprint) do update set whole_number = excluded.whole_number, exposed = excluded.exposed;
-- The date of the last change to what a child reads. A number that gets a new question starts without one.
update question_catalog.questions q set meta = case when q.active then q.meta || jsonb_build_object('editedAt', now())
      else q.meta - 'editedAt' end
  from incoming i, question_catalog.versions v
  where q.id = i.id and v.fingerprint = q.fingerprint and q.fingerprint <> i.fp
    and (not q.active or jsonb_build_array(v.payload_text::jsonb->'question', v.payload_text::jsonb->'answer',
        v.payload_text::jsonb->'choices', v.payload_text::jsonb->'diagram', v.payload_text::jsonb->'hints',
        v.payload_text::jsonb->'explanation', v.payload_text::jsonb->'steps', v.payload_text::jsonb->'mistakes')
      is distinct from jsonb_build_array(i.payload::jsonb->'question', i.payload::jsonb->'answer', i.payload::jsonb->'choices',
        i.payload::jsonb->'diagram', i.payload::jsonb->'hints', i.payload::jsonb->'explanation', i.payload::jsonb->'steps',
        i.payload::jsonb->'mistakes'));
insert into question_catalog.questions (id, stage_id, stem, format, difficulty, has_figure, search, exact, active, status,
    fingerprint, created_at, updated_at, source, exposed)
  select id, stage, stem, format, difficulty, figure, search, exact, true, 'unreviewed', fp, now(), now(), 'draft', 'yes'
    from incoming
  on conflict (id) do update set stage_id = excluded.stage_id, stem = excluded.stem, format = excluded.format,
    difficulty = excluded.difficulty, has_figure = excluded.has_figure, search = excluded.search, exact = excluded.exact,
    fingerprint = excluded.fingerprint, status = 'unreviewed', reason = null, active = true,
    -- A number that was out of use gets a new question: it is registered now.
    created_at = case when question_catalog.questions.active then question_catalog.questions.created_at else now() end,
    version = question_catalog.questions.version + 1, updated_at = now()
    where question_catalog.questions.fingerprint <> excluded.fingerprint;
-- A question moved to another stage without being changed.
update question_catalog.questions q set stage_id = i.stage, updated_at = now()
  from incoming i where q.id = i.id and q.stage_id <> i.stage;
insert into question_catalog.skills (id) select distinct skill from incoming where skill <> '' on conflict do nothing;
insert into question_catalog.stage_skills (stage_id, skill_id)
  select distinct stage, skill from incoming where skill <> '' on conflict do nothing;
insert into question_catalog.stage_questions (question_id, stage_id) select id, stage from incoming on conflict do nothing;
drop table incoming;`));
}

const release = site.id + '-v03-' + sha(questions.map(q => q.fp).join()).slice(0, 12);
const items = questions.map(q => ({ stage_id: q.stage, question_id: q.id, fingerprint: q.fp }));
write(block(items, `
perform question_catalog.publish('${release}', 'K30', '${site.name}環境だけ', '${commit.replace(/[^0-9a-f]/g, '')}', d,
  '2026-12-30 本人の指示。試作版の間、未審査の下書きを${site.name}で出す');
-- A draft that moved or left the drafts is no longer shown at its old stage. Its records are kept.
delete from question_catalog.publications p
  where p.question_id like 'draft:toc.%' and p.stage_id in (select stage_id from jsonb_to_recordset(d) as i(stage_id text))
    and not exists (select 1 from jsonb_to_recordset(d) as i(stage_id text, question_id text)
      where i.stage_id = p.stage_id and i.question_id = p.question_id);
update question_catalog.questions q set active = false, updated_at = now()
  where q.active and q.id like 'draft:toc.%'
    and not exists (select 1 from jsonb_to_recordset(d) as i(question_id text) where i.question_id = q.id);`));

// A version that only looks different keeps the AI content pass it had.
write(carrySql());

console.log(JSON.stringify({ islands: islands.length, stages: stages.length, questions: questions.length, files: files.length, release }));
