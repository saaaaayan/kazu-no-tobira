// A registered player's round and record (DD_ACCOUNT_IMPL 5 and 6). The round itself is the
// same as a guest's (play.mjs); what differs is who may reach the learning record.
import { createHash } from 'node:crypto';
import { checkpointGrades } from './learner-road.mjs';

// The stages the server serves rounds for: preschool, and grade one and two (n01–n50 and the
// first ten trial roads). Their results are the server's own; a screen cannot report them.
export const servedStage = id => /^(e[12]\.(n(0[1-9]|[1-4]\d|50)|x(0[1-9]|10)|forest|bridge|tower)|preschool\.(n(0[1-9]|[1-4]\d|50)|x(0[1-9]|10)|s0[1-5]))$/.test(id);

// A question stage (toc.e1.n01) is the n-th place on the road; the map has its own ids.
export function mapStageId(bankId, stageIds) {
  const [, grade, road] = bankId.split('.');
  // The map holds fifty normal stages, then ten trial roads, then five legends (preschool only so far).
  const [first, count] = { n: [0, 50], t: [50, 10], ...(grade === 'preschool' && { s: [60, 5] }) }[road?.[0]] ?? [];
  const number = Number(road?.slice(1));
  if (!(number >= 1 && number <= count)) return;
  return stageIds(grade)[first + number - 1];
}

// The record of one registered learner, read from what the server judged. A round of five
// counts on the same scale of ten as the map uses.
export async function serverResults(client, learner) {
  const { rows } = await client.query(`select r.stage_id,
      max(r.correct * 10 / r.total)::int as best_correct,
      bool_or(r.correct = r.total and not exists (select 1 from learning.attempt_answers a
        where a.attempt_id = r.attempt_id and a.used_hint)) as perfect,
      max(r.confirmed_at) as updated_at
    from learning.results r where r.learner_id = $1 group by r.stage_id`, [learner]);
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
  const [grade] = stageId.split('.');
  const start = gradeOrder.indexOf(startGrade), target = gradeOrder.indexOf(grade);
  if (start < 0 || target < 0) return false;
  const scores = new Map(rows.map(row => [row.stage_id, row]));
  const cleared = id => (scores.get(id)?.best_correct ?? 0) >= 8;
  const checksPassed = (id, order) => guest || !checkpointGrades.includes(id) || Array.from({ length: Math.min(10, Math.floor(order / 5)) },
    (_, i) => id + '.checkpoint' + (i + 1)).every(cleared);
  if (target > start && !gradeOrder.slice(start, target)
    .filter(id => !guest || id !== 'preschool')
    .every(id => stageIds(id).slice(0, 50).every(cleared) && checksPassed(id, 50))) return false;
  const route = stageIds(grade), index = route.indexOf(stageId);
  // Preschool legends (from the 61st place) open together once the road before them is cleared.
  return index >= 0 && (index < 60 || grade === 'preschool') &&
    route.slice(0, Math.min(index, 60)).every(cleared) && checksPassed(grade, Math.min(index, 60));
}

// From here the transaction reaches only the records of this account's players.
export async function asMember(client, learner) {
  await client.query('set local role kazu_member_play');
  await client.query("select set_config('kazu.learner', $1, true)", [learner]);
}

export const guestKeyHash = secret => typeof secret === 'string' && /^[A-Za-z0-9_-]{43}$/.test(secret)
  ? createHash('sha256').update(secret).digest('hex') : undefined;
