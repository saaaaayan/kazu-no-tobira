// The published questions of one stage, for the game (C47). Only what has been published
// and not suspended is used, and only under the read-only role. The game receives a
// question without its answer; the answer is judged on the server (play.mjs).
import { isEqualLineSums, judgedByLines } from '../src/domain/lineSums.ts';
import { checkMathAnswer, isValidMathAnswer } from '../src/domain/mathAnswer.ts';
import { isMatchstickSolution } from '../src/domain/matchstick.ts';

const stagePattern = /^toc\.[a-z0-9]+\.[ntscmf]\d{2,3}$/;
// A suspension of one version leaves a newer published version in play.
const notSuspended = `not exists (select 1 from question_catalog.suspensions s
  where s.lifted_at is null and (s.fingerprint is null or s.fingerprint = v.fingerprint)
    and (s.question_id = p.question_id or s.stage_id = p.stage_id or s.island_id = t.island_id))`;
const published = `select v.payload_text from question_catalog.publications p
  join question_catalog.versions v on v.version_id = p.version_id
  join question_catalog.stages t on t.id = p.stage_id`;

async function read(pool, sql, values, shape = row => JSON.parse(row.payload_text)) {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query('begin read only');
    await client.query('set local role kazu_question_serve');
    await client.query("set local statement_timeout = '5s'");
    const { rows } = await client.query(sql, values);
    await client.query('commit');
    return rows.map(shape);
  } catch (error) {
    try { await client.query('rollback'); } catch { broken = true; }
    throw error;
  } finally { client.release(broken); }
}

// What a player may see before answering. Fields are chosen one by one, so that a field
// added to a question later is not sent until someone decides it may be.
const visible = ['id', 'skillId', 'type', 'format', 'difficulty', 'prompt', 'question', 'hint', 'hints', 'guidedHints',
  'diagram', 'figure', 'choices', 'role', 'pattern', 'topic', 'screenVersion', 'reviewVersion',
  // What the preschool screens draw: the numeral, the line to trace, the things to connect or fill.
  'preschoolTrace', 'preschoolNumberActivity', 'preschoolNumeral', 'preschoolNumberMatch', 'preschoolTwoRules',
  'preschoolSequenceFill'];
export function presentation(question) {
  const shown = Object.fromEntries(visible.filter(name => question[name] !== undefined)
    .map(name => [name, question[name]]));
  const { answer, clock } = question;
  return { ...shown, answer: '', explanation: '', steps: [], mistakes: [], serverGraded: true,
    // The handwriting pad is offered only for whole numbers from zero up.
    wholeAnswer: question.type === 'number' && Number.isInteger(Number(answer)) && Number(answer) >= 0,
    ...(clock && { clock: { start: clock.start, read: clock.read } }) };
}

// An administrator checking questions receives them whole.
export async function publishedBank(pool, stageId, { whole = false } = {}) {
  if (!stagePattern.test(stageId)) return [400, { error: '地点の指定を確認してください。' }];
  const questions = await read(pool, `${published}
    where p.stage_id = $1 and ${notSuspended} order by p.question_id limit 200`, [stageId]);
  if (!questions.length) return [404, { error: '問題を準備中です。' }];
  return [200, { stageId, questions: whole ? questions : questions.map(presentation) }];
}

// Many stages at once for the check screen, so a list is one request instead of one for each stage.
export async function publishedBanks(pool, stageIds) {
  if (!stageIds.length || stageIds.length > 80 || !stageIds.every(id => stagePattern.test(id))) return [400, { error: '地点の指定を確認してください。' }];
  const rows = await read(pool, `select v.payload_text, p.stage_id from question_catalog.publications p
    join question_catalog.versions v on v.version_id = p.version_id
    join question_catalog.stages t on t.id = p.stage_id
    where p.stage_id = any($1) and ${notSuspended} order by p.stage_id, p.question_id`, [stageIds], row => row);
  const banks = {};
  for (const row of rows) (banks[row.stage_id] ??= []).push(JSON.parse(row.payload_text));
  return [200, { banks }];
}

// The published questions of a stage with the version each one is, for fixing a round.
export async function publishedQuestions(pool, stageId) {
  const rows = await read(pool, `select v.payload_text, v.version_id from question_catalog.publications p
    join question_catalog.versions v on v.version_id = p.version_id
    join question_catalog.stages t on t.id = p.stage_id
    where p.stage_id = $1 and ${notSuspended} order by p.question_id limit 200`, [stageId], row => row);
  return rows.map(row => ({ question: JSON.parse(row.payload_text), versionId: row.version_id }));
}

// The questions a midterm or final may be made of, without their text: one query however
// many stages, and only the chosen ones are read afterwards. Tracing is left out, as a test
// shows nothing until it is handed in.
export async function examCandidates(pool, stageIds) {
  return read(pool, `select v.question_id as id, p.stage_id as stage, v.difficulty, v.version_id
    from question_catalog.publications p
    join question_catalog.versions v on v.version_id = p.version_id
    join question_catalog.stages t on t.id = p.stage_id
    where p.stage_id = any($1) and v.difficulty between 2 and 4
      and not (v.payload_text::jsonb ? 'preschoolTrace') and ${notSuspended}`, [stageIds], row => row);
}
// The questions a departure may ask, likewise without their text: one query for every stage of
// every grade that can be reached, instead of reading stage after stage (C66).
export async function departureCandidates(pool, stageIds) {
  return read(pool, `select v.question_id as id, p.stage_id as stage, v.difficulty, v.version_id
    from unnest($1::text[]) wanted (stage)
    join question_catalog.publications p on p.stage_id = wanted.stage
    join question_catalog.versions v on v.version_id = p.version_id
    join question_catalog.stages t on t.id = p.stage_id
    where not (v.payload_text::jsonb ? 'preschoolTrace') and ${notSuspended}`,
    [stageIds], row => row);
}
// Every published question of these road stages with its unit, without text: for putting
// together today's study.
export async function roadCandidates(pool, stageIds) {
  return read(pool, `select v.question_id as id, p.stage_id as stage, t.unit_id as unit, v.difficulty, v.version_id
    from unnest($1::text[]) wanted (stage)
    join question_catalog.publications p on p.stage_id = wanted.stage
    join question_catalog.versions v on v.version_id = p.version_id
    join question_catalog.stages t on t.id = p.stage_id
    where ${notSuspended} order by p.stage_id, v.question_id`, [stageIds], row => row);
}
export async function versionQuestions(pool, versionIds) {
  return read(pool, `select v.payload_text, v.version_id from question_catalog.versions v
    where v.version_id = any($1::bigint[])`, [versionIds],
    row => ({ question: JSON.parse(row.payload_text), versionId: row.version_id }));
}

// Judges one answer; nothing comes back for an answer that cannot be read.
export function judge(question, answer) {
  const sticks = question.diagram?.kind === 'matchstick' ? question.diagram : undefined;
  const placing = judgedByLines(question.diagram);
  if (!sticks && !placing && !isValidMathAnswer(question, answer)) return;
  return {
    correct: sticks ? isMatchstickSolution(sticks, answer) : placing ? isEqualLineSums(placing, answer) : checkMathAnswer(question, answer),
    answer: question.answer, explanation: question.explanation, steps: question.steps, mistakes: question.mistakes,
    solutionFigure: question.solutionFigure, clock: question.clock,
  };
}
