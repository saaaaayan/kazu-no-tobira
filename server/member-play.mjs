// A registered player's round and record (DD_ACCOUNT_IMPL 5 and 6). The round itself is the
// same as a guest's (play.mjs); what differs is who may reach the learning record.
import { createHash } from 'node:crypto';
import { checkpointGrades, learnerStageIds } from './learner-road.mjs';
import { EXAM_GRADES, SERVER_GRADES, checkWaived, preparing, serverBank, testGates, trialCount } from '../src/domain/serverStages.ts';

// A question stage (toc.e1.n01) is the n-th place on the road; the map has its own ids.
export function mapStageId(bankId, stageIds) {
  const [, grade, road] = bankId.split('.');
  const letter = road?.[0], number = Number(road?.slice(1));
  if (!serverBank(grade, letter, number)) return;
  if (letter === 'c') return checkpointGrades.includes(grade) ? grade + '.checkpoint' + number : undefined;
  if (letter === 'm' || letter === 'f') return grade + (letter === 'm' ? '.midterm' : '.final');
  // The map holds fifty normal stages, then the trial roads, then five legends.
  const first = { n: 0, t: 50, s: 50 + trialCount(grade) }[letter];
  return stageIds(grade)[first + number - 1];
}

// The stages whose results are the server's own; a screen cannot report them.
let served;
export function servedStage(id) {
  // A place still being made has no round, and no reported score either.
  served ??= new Set(SERVER_GRADES.flatMap(grade => [
    ...learnerStageIds(grade),
    ...['n', 't', 's', 'c', 'm', 'f'].flatMap(road => Array.from({ length: 50 }, (_, i) =>
      mapStageId('toc.' + grade + '.' + road + String(i + 1).padStart(2, '0'), learnerStageIds))),
  ]).filter(Boolean));
  return served.has(id);
}

// The record of one registered learner, read from what the server judged. A round of five
// counts on the same scale of ten as the map uses.
export async function serverResults(client, learner) {
  const { rows } = await client.query(`select r.stage_id,
      max(r.correct * 10 / r.total)::int as best_correct,
      bool_or(r.correct = r.total and not exists (select 1 from learning.attempt_answers a
        where a.attempt_id = r.attempt_id and a.used_hint)) as perfect,
      max(r.confirmed_at) as updated_at
    from learning.results r where r.learner_id = $1 and r.stage_id is not null group by r.stage_id`, [learner]);
  return rows;
}

// Scores saved before stage 3 stay as they are; the better of the two is shown.
export function mergeProgress(stored, results, stageIds) {
  const merged = new Map(stored.map(row => [row.stage_id, { ...row }]));
  for (const row of results) {
    const id = mapStageId(row.stage_id, stageIds);
    if (!id) continue;
    const old = merged.get(id);
    merged.set(id, old ? { stage_id: id, best_correct: Math.max(old.best_correct, row.best_correct),
      perfect: old.perfect || row.perfect,
      updated_at: new Date(old.updated_at) > new Date(row.updated_at) ? old.updated_at : row.updated_at }
      : { ...row, stage_id: id });
  }
  return [...merged.values()].sort((a, b) => a.stage_id < b.stage_id ? -1 : 1);
}

// Whether this stage's road is open, by the same rule as the map (learnerStageAvailable).
// A guest's checkpoint tests (and preschool rounds played before C62) stay in the browser, so
// for a guest the server waits only for what it judged itself (`guest`).
export function roundAllowed(startGrade, stageId, rows, gradeOrder, stageIds, { guest = false } = {}) {
  const [grade, part] = stageId.split('.');
  const start = gradeOrder.indexOf(startGrade), target = gradeOrder.indexOf(grade);
  if (start < 0 || target < 0) return false;
  const scores = new Map(rows.map(row => [row.stage_id, row]));
  const cleared = id => (scores.get(id)?.best_correct ?? 0) >= 8;
  const checksPassed = (id, order) => guest || !checkpointGrades.includes(id) || Array.from({ length: Math.min(10, Math.floor(order / 5)) },
    (_, i) => i + 1).every(number => cleared(id + '.checkpoint' + number) ||
    checkWaived(id, number, stageIds(id).slice(0, 50), stageIds(id).slice(50), cleared, wentOn(id)));
  // Whether anything is cleared on a later island: such a player is past this island's tests.
  const wentOn = id => gradeOrder.slice(gradeOrder.indexOf(id) + 1).some(later => stageIds(later).some(cleared));
  const gatesOf = id => {
    const route = stageIds(id);
    return testGates(id, route.slice(0, 50), route.slice(50), cleared, wentOn(id));
  };
  // A guest's midterm and final stay in the browser too until the server has judged them.
  const examsPassed = id => {
    const gates = gatesOf(id);
    return guest || !gates.needsExams || (cleared(gates.midterm) && cleared(gates.final));
  };
  if (target > start && !gradeOrder.slice(start, target)
    .filter(id => !guest || id !== 'preschool')
    .every(id => stageIds(id).slice(0, 50).every(cleared) && checksPassed(id, 50) && examsPassed(id))) return false;
  const route = stageIds(grade);
  const check = /^checkpoint(\d+)$/.exec(part);
  const gates = gatesOf(grade);
  const midtermPassed = guest || !gates.needsMidterm || cleared(gates.midterm);
  if (check) {
    const end = Number(check[1]) * 5;
    return checkpointGrades.includes(grade) && route.slice(0, end).every(cleared) && checksPassed(grade, end - 1) &&
      (end <= 25 || midtermPassed);
  }
  if (part === 'midterm' || part === 'final') {
    const end = part === 'midterm' ? 25 : 50;
    return EXAM_GRADES.includes(grade) && route.slice(0, end).every(cleared) && checksPassed(grade, end) &&
      (part === 'midterm' || midtermPassed);
  }
  const index = route.indexOf(stageId);
  if (index < 0) return false;
  if (index >= 25 && !midtermPassed) return false;
  if (index >= 50 && !guest && gates.needsExams && !(cleared(gates.midterm) && cleared(gates.final))) return false;
  // The legends open together once the road before them is cleared. Places still in the
  // making hold nobody back.
  const legends = route.findIndex(id => id.includes('.s0'));
  const main = legends < 0 ? index : Math.min(index, legends);
  const waits = id => !(id.includes('.x') && preparing(grade, 't', Number(id.slice(-2))));
  return route.slice(0, main).filter(waits).every(cleared) && checksPassed(grade, main);
}

// From here the transaction reaches only the records of this account's players.
export async function asMember(client, learner) {
  await client.query('set local role kazu_member_play');
  await client.query("select set_config('kazu.learner', $1, true)", [learner]);
  // One write at a time for one player, as for a guest: a second send of a test waits.
  await client.query('select 1 from learning.learners where id = $1 for update', [learner]);
}

export const guestKeyHash = secret => typeof secret === 'string' && /^[A-Za-z0-9_-]{43}$/.test(secret)
  ? createHash('sha256').update(secret).digest('hex') : undefined;
