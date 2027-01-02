// The growth path (C72, DD_GROWTH). It is asked only by a signed-in player: the caller's
// `within` has already checked the account, the player and that the start is chosen.
// Nothing sent from here names an island's or a stage's number (DD_GROWTH 2, 10).
import { randomUUID } from 'node:crypto';
import { presentation, publishedQuestions, versionQuestions } from './published-bank.mjs';
import { makeRoom, openRound } from './play.mjs';
import { devDraftOrder } from '../src/domain/roundPick.ts';

// Ten questions to a round, five on the preschool island (DD_GROWTH 2), of which at most
// seven are the missed questions themselves (5.2).
export const growthRoundSize = grade => grade === 'preschool' ? 5 : 10;
const originals = 7;

const unitPattern = /^[a-z0-9]+\.u\d{1,3}$/;
const grades = ['preschool', 'e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'j1', 'j2', 'j3', 'h1', 'h2', 'h3', 'sage'];

const weakList = async client => (await client.query('select * from learning.growth_weak()')).rows;

export function weakUnits(rows) {
  const units = new Map();
  for (const row of rows) {
    const unit = units.get(row.unit_id)
      ?? { unit: row.unit_id, name: row.unit_name, grade: row.grade_id, position: row.unit_position, count: 0 };
    unit.count += 1;
    units.set(row.unit_id, unit);
  }
  return [...units.values()]
    .sort((a, b) => grades.indexOf(a.grade) - grades.indexOf(b.grade) || a.position - b.position)
    .map(({ position, ...unit }) => unit);
}

const shuffled = list => list.map(item => [Math.random(), item]).sort((a, b) => a[0] - b[0]).map(pair => pair[1]);

// Other questions of the same kind from the same place on the adventure road (5.2). A trial
// or legend question is only ever asked again as itself.
export function similarQuestions(missed, banks, wanted) {
  const taken = new Set(missed.map(item => item.row.question_id));
  const pools = missed.map(item => shuffled((banks.get(item.row.stage_id) ?? []).filter(other =>
    item.question.pattern && other.question.pattern === item.question.pattern))
    .map(other => ({ ...other, stage: item.row.stage_id, weak: item.row.question_id })));
  const picked = [];
  // One for each missed question in turn, until there are enough or none are left.
  for (let added = true; added && picked.length < wanted;) {
    added = false;
    for (const pool of pools) {
      const next = pool.find(other => !taken.has(other.question.id));
      if (!next || picked.length >= wanted) continue;
      taken.add(next.question.id);
      picked.push(next);
      added = true;
    }
  }
  return picked;
}

const reply = (attempt, unit, questions, results, usedHint) =>
  [200, { attempt, grade: unit.grade, unitName: unit.name, questions, results, usedHint }];

// An unfinished round of the growth path, shown again as it was fixed.
const resume = (open, unit) => reply(open.attempt, unit, open.rows.map(row => presentation(JSON.parse(row.payload_text))),
  open.answered.map(row => row.is_correct), open.answered.some(row => row.used_hint));

const onRoad = stage => stage.split('.')[2]?.[0] === 'n';

// The published banks of the road stages some of these questions were missed in.
async function roadBanks(pool, items) {
  const banks = new Map();
  for (const stage of new Set(items.map(item => item.row.stage_id).filter(onRoad))) {
    banks.set(stage, await publishedQuestions(pool, stage));
  }
  return banks;
}

// The questions as the adventure road orders them, fixed as a new round of this kind.
async function begin(client, learner, open, discardAttempt, { mode, target, unit, picked }) {
  const refusal = await makeRoom(client, learner, open, discardAttempt);
  if (refusal) return refusal;
  const attempt = randomUUID();
  await client.query('insert into learning.attempts (id, learner_id, mode, target) values ($1, $2, $3, $4)',
    [attempt, learner, mode, JSON.stringify(target)]);
  const ordered = devDraftOrder(picked.map(item => item.question)).map(question => picked.find(item => item.question === question));
  for (const [seq, item] of ordered.entries()) {
    await client.query(`insert into learning.attempt_items
      (attempt_id, seq, question_id, version_id, source_stage_id, purpose, weak_question_id)
      values ($1, $2, $3, $4, $5, $6, $7)`,
      [attempt, seq, item.question.id, item.versionId, item.stage, item.purpose, item.weak]);
  }
  return reply(attempt, unit, ordered.map(item => presentation(item.question)), [], false);
}

async function startWeak(pool, within, { unit: unitId, discardAttempt }) {
  if (!unitPattern.test(unitId ?? '')) return [400, { error: 'もういちど おしてね。' }];
  const nothing = [404, { error: 'ときなおす もんだいは ないよ。' }];
  const same = open => open && !open.broken && open.mode === 'weak' && open.target?.unit === unitId;
  let rows, unit;
  const early = await within(async (client, learner) => {
    rows = (await weakList(client)).filter(row => row.unit_id === unitId);
    const open = await openRound(client, learner);
    // The same unit goes on where it stopped, even when its list has changed since.
    if (same(open)) return resume(open, { grade: open.target.grade, name: open.target.name });
  });
  if (early) return early;
  if (!rows?.length) return nothing;
  unit = { grade: rows[0].grade_id, name: rows[0].unit_name };
  const size = growthRoundSize(unit.grade);
  const first = rows.slice(0, Math.min(originals, size));
  const read = new Map((await versionQuestions(pool, first.map(row => row.version_id))).map(item => [String(item.versionId), item.question]));
  const missed = first.map(row => ({ row, question: read.get(String(row.version_id)) })).filter(item => item.question);
  if (!missed.length) return nothing;
  const banks = await roadBanks(pool, missed);
  const picked = [
    ...missed.map(item => ({ question: item.question, versionId: item.row.version_id, stage: item.row.stage_id,
      weak: item.row.question_id, purpose: 'weak' })),
    ...similarQuestions(missed, banks, size - missed.length).map(item => ({ ...item, purpose: 'similar' })),
  ];
  return within(async (client, learner) => {
    const open = await openRound(client, learner);
    if (same(open)) return resume(open, unit);
    return begin(client, learner, open, discardAttempt,
      { mode: 'weak', target: { unit: unitId, grade: unit.grade, name: unit.name }, unit, picked });
  });
}

const checkList = async client => (await client.query('select * from learning.growth_checks()')).rows;

// How many are due today or before, and the next day that has some (DD_GROWTH 12).
export function checkSchedule(rows) {
  const due = rows.filter(row => row.days_left <= 0).length;
  const days = Math.min(...rows.filter(row => row.days_left > 0).map(row => row.days_left));
  return { due, next: Number.isFinite(days) ? { days, count: rows.filter(row => row.days_left === days).length } : null };
}

// Each due question is checked with another of its kind that the player has not been given,
// else with the question itself (DD_GROWTH 6.2).
export function checkQuestions(due, banks, asked) {
  const taken = new Set([...asked, ...due.map(item => item.row.question_id)]);
  return due.map(item => {
    const other = shuffled((banks.get(item.row.stage_id) ?? []).filter(candidate =>
      item.question.pattern && candidate.question.pattern === item.question.pattern && !taken.has(candidate.question.id)))[0];
    if (other) taken.add(other.question.id);
    return { ...(other ?? { question: item.question, versionId: item.row.version_id }), stage: item.row.stage_id,
      weak: item.row.question_id, purpose: 'retention' };
  });
}

async function startCheck(pool, within, { discardAttempt }) {
  const name = '定着確認';
  const same = open => open && !open.broken && open.mode === 'retention';
  let rows;
  const early = await within(async (client, learner) => {
    rows = (await checkList(client)).filter(row => row.days_left <= 0);
    const open = await openRound(client, learner);
    if (same(open)) return resume(open, { grade: open.target.grade, name });
  });
  if (early) return early;
  const nothing = [404, { error: 'いまは たしかめる もんだいは ないよ。' }];
  if (!rows?.length) return nothing;
  // Due questions come from several units; five only when all of them are preschool ones.
  const grade = rows.find(row => row.grade_id !== 'preschool')?.grade_id ?? 'preschool';
  const first = rows.slice(0, growthRoundSize(grade));
  const read = new Map((await versionQuestions(pool, first.map(row => row.version_id))).map(item => [String(item.versionId), item.question]));
  const due = first.map(row => ({ row, question: read.get(String(row.version_id)) })).filter(item => item.question);
  if (!due.length) return nothing;
  const banks = await roadBanks(pool, due);
  return within(async (client, learner) => {
    const open = await openRound(client, learner);
    if (same(open)) return resume(open, { grade: open.target.grade, name });
    const candidates = [...banks.values()].flat().map(item => item.question.id);
    const asked = (await client.query('select learning.growth_asked($1) as id', [candidates])).rows.map(row => row.id);
    return begin(client, learner, open, discardAttempt,
      { mode: 'retention', target: { grade, name }, unit: { grade, name }, picked: checkQuestions(due, banks, asked) });
  });
}

export async function growth(pool, within, body) {
  if (body.op === 'home') return within(async client =>
    [200, { weak: weakUnits(await weakList(client)), checks: checkSchedule(await checkList(client)) }]);
  if (body.op === 'check') return startCheck(pool, within, body);
  if (body.op === 'start') return startWeak(pool, within, body);
  return [404, { error: 'Not found' }];
}
