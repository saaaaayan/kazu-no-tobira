// The growth path (C72, DD_GROWTH). It is asked only by a signed-in player: the caller's
// `within` has already checked the account, the player and that the start is chosen.
// Nothing sent from here names an island's or a stage's number (DD_GROWTH 2, 10).
import { randomUUID } from 'node:crypto';
import { presentation, publishedQuestions, roadCandidates, versionQuestions } from './published-bank.mjs';
import { learnerGradeOrder, learnerStageIds } from './learner-road.mjs';
import { mapStageId, mergeProgress, roundAllowed, serverResults } from './member-play.mjs';
import { SERVER_GRADES } from '../src/domain/serverStages.ts';
import { teacherOf } from '../src/domain/teachers.ts';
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

// ---- today's study (DD_GROWTH 4)

// A time to its number of questions, and the shares of one round of ten and of five.
export const dailyQuestions = { 5: 5, 15: 10, 30: 20, 60: 40 };
const shares = { 10: { weak: 4, retention: 2, strong: 2, new: 1, basic: 1 }, 5: { weak: 2, retention: 1, strong: 1, new: 1, basic: 0 } };
export const dailyKinds = ['weak', 'retention', 'strong', 'new', 'basic'];
// What a short kind gives up goes to these in turn; strong ones only when nothing else is left.
const filling = ['weak', 'retention', 'basic', 'new', 'strong'];
export const dailyRounds = (minutes, size) => Math.max(1, Math.round(dailyQuestions[minutes] / size));

// The road stages (question ids) the player may start now, in the map's order.
export function openRoadStages(startGrade, rows, allOpen) {
  return learnerGradeOrder.filter(grade => SERVER_GRADES.includes(grade)).flatMap(grade =>
    Array.from({ length: 50 }, (_, i) => 'toc.' + grade + '.n' + String(i + 1).padStart(2, '0'))
      .map(bank => [bank, mapStageId(bank, learnerStageIds)])
      .filter(([, place]) => place && (allOpen || roundAllowed(startGrade, place, rows, learnerGradeOrder, learnerStageIds)))
      .map(([bank]) => bank));
}

// A unit is a strong one when at least eight in ten of its last questions (five to ten of
// them, each by its latest result) were right (DD_GROWTH 8.1).
export function unitState(history) {
  const units = new Map();
  for (const row of history) {
    if (row.source_stage_id.split('.')[2]?.[0] !== 'n') continue;
    const unit = units.get(row.unit_id) ?? { results: [], latest: new Date(row.answered_at) };
    if (unit.results.length < 10) unit.results.push(row.right_last);
    units.set(row.unit_id, unit);
  }
  return new Map([...units].map(([id, unit]) => [id, { latest: unit.latest,
    strong: unit.results.length >= 5 && unit.results.filter(Boolean).length >= unit.results.length * 0.8 }]));
}

// Shares one round out. `pools` holds the candidates of each kind, best first; a question is
// never given twice.
export function shareOut(pools, size) {
  const taken = new Set(), picked = [];
  const take = (kind, wanted) => {
    for (const item of pools[kind]) {
      if (wanted <= 0 || picked.length >= size) break;
      if (taken.has(item.id)) continue;
      taken.add(item.id);
      picked.push({ ...item, purpose: item.purpose ?? kind });
      wanted -= 1;
    }
  };
  for (const kind of dailyKinds) take(kind, shares[size][kind]);
  for (const kind of filling) take(kind, size - picked.length);
  return picked;
}

// The kind a question is shown under: a similar question belongs to the missed ones.
export const dailyCounts = picked => Object.fromEntries(dailyKinds.map(kind =>
  [kind, picked.filter(item => (item.purpose === 'similar' ? 'weak' : item.purpose) === kind).length]));

const month = 30 * 24 * 60 * 60 * 1000;

// Chooses the questions of one round of today's study. Only ids and versions are handled;
// the text is read for the chosen ones.
async function dailyPick(pool, within, reach) {
  // `within` answers only with a refusal or a reply, so what is read is kept out here.
  let own;
  const refused = await within(async (client, learner, player, progress) => {
    const rows = mergeProgress(progress.stored, await serverResults(client, learner), learnerStageIds);
    const today = (await client.query('select * from learning.growth_today()')).rows;
    own = { stages: openRoadStages(player.start_grade, rows, progress.allOpen),
      weak: await weakList(client), checks: await checkList(client),
      history: (await client.query('select * from learning.growth_history()')).rows,
      today: new Set(today.map(row => row.question_id).filter(Boolean)), rounds: today[0]?.rounds ?? 0,
      minutes: (await client.query('select learning.growth_minutes() as minutes')).rows[0].minutes };
  }, reach);
  if (refused) return { refused };
  // Five on the preschool island, and five minutes is five questions for anyone (4.1).
  const size = Math.min(growthRoundSize(own.stages.at(-1)?.split('.')[1] ?? 'preschool'), dailyQuestions[own.minutes]);
  const candidates = own.stages.length ? await roadCandidates(pool, own.stages) : [];
  const fresh = list => list.filter(item => !own.today.has(item.id));
  const plain = item => ({ id: item.id, versionId: item.version_id, stage: item.stage, weak: null });

  // The missed questions, then others like them from the same places.
  const missedRows = own.weak.filter(row => !own.today.has(row.question_id)).slice(0, originals);
  const dueRows = own.checks.filter(row => row.days_left <= 0 && !own.today.has(row.question_id)).slice(0, size);
  const read = new Map((await versionQuestions(pool, [...missedRows, ...dueRows].map(row => row.version_id)))
    .map(item => [String(item.versionId), item.question]));
  const withText = list => list.map(row => ({ row, question: read.get(String(row.version_id)) })).filter(item => item.question);
  const missed = withText(missedRows), due = withText(dueRows);
  const banks = await roadBanks(pool, [...missed, ...due]);
  let asked;
  const stopped = await within(async client => {
    asked = new Set((await client.query('select learning.growth_asked($1) as id', [candidates.map(item => item.id)])).rows.map(row => row.id));
  });
  if (stopped) return { refused: stopped };
  const asPick = item => ({ id: item.question.id, versionId: item.versionId, stage: item.stage, weak: item.weak,
    question: item.question, purpose: item.purpose });

  const units = unitState(own.history);
  const strongUnits = new Set([...units].filter(([, unit]) => unit.strong).map(([id]) => id));
  const settled = new Set(own.history.filter(row => row.state === 'settled').map(row => row.question_id));
  const easy = fresh(candidates).filter(item => item.difficulty <= 3);
  const pools = {
    weak: [...missed.map(item => ({ id: item.question.id, versionId: item.row.version_id, stage: item.row.stage_id,
      weak: item.row.question_id, question: item.question, purpose: 'weak' })),
    ...similarQuestions(missed, banks, size).filter(item => !own.today.has(item.question.id))
      .map(item => asPick({ ...item, purpose: 'similar' }))],
    retention: checkQuestions(due, banks, [...asked, ...own.today]).map(asPick),
    strong: shuffled(fresh(candidates).filter(item => settled.has(item.id)
      || (strongUnits.has(item.unit) && item.difficulty <= 3))).map(plain),
    // The newest stages first: that is where the player is.
    new: [...own.stages].reverse().flatMap(stage =>
      shuffled(fresh(candidates).filter(item => item.stage === stage && !asked.has(item.id)))).map(plain),
    basic: shuffled(easy.filter(item => !strongUnits.has(item.unit)
      || Date.now() - units.get(item.unit).latest.getTime() > month)).map(plain),
  };
  // A missed question still on the list, or being checked, is only asked as itself or its check.
  const listed = new Set(own.history.filter(row => row.state === 'open' || row.state === 'checking').map(row => row.question_id));
  for (const kind of ['strong', 'new', 'basic']) pools[kind] = pools[kind].filter(item => !listed.has(item.id));
  return { minutes: own.minutes, rounds: own.rounds, size, picked: shareOut(pools, size) };
}

const dailyName = '今日の学習';
const sameDaily = open => open && !open.broken && open.mode === 'daily';
const dailyReply = picked => {
  const total = dailyRounds(picked.minutes, picked.size);
  return { minutes: picked.minutes, done: picked.rounds, rounds: total, size: picked.size,
    count: picked.picked.length, kinds: dailyCounts(picked.picked) };
};

// What the next round would hold. A chosen time is remembered here.
async function previewDaily(pool, within, { minutes }) {
  if (minutes !== undefined) {
    if (!Object.hasOwn(dailyQuestions, minutes)) return [400, { error: 'もういちど おしてね。' }];
    const refused = await within(async client => { await client.query('select learning.save_growth_minutes($1)', [minutes]); });
    if (refused) return refused;
  }
  const picked = await dailyPick(pool, within, { progress: true });
  if (picked.refused) return picked.refused;
  let unfinished = false;
  const stopped = await within(async (client, learner) => { unfinished = Boolean(sameDaily(await openRound(client, learner))); });
  return stopped ?? [200, { ...dailyReply(picked), unfinished }];
}

async function startDaily(pool, within, { discardAttempt }) {
  const goOn = async (client, learner) => {
    const open = await openRound(client, learner);
    if (sameDaily(open)) return resume(open, { grade: open.target.grade, name: dailyName });
  };
  const early = await within(goOn);
  if (early) return early;
  const picked = await dailyPick(pool, within, { progress: true });
  if (picked.refused) return picked.refused;
  if (!picked.picked.length) return [404, { error: 'いまは だせる もんだいが ないよ。' }];
  const read = new Map((await versionQuestions(pool, picked.picked.filter(item => !item.question).map(item => item.versionId)))
    .map(item => [String(item.versionId), item.question]));
  const items = picked.picked.map(item => ({ ...item, question: item.question ?? read.get(String(item.versionId)) }))
    .filter(item => item.question);
  const grade = items.find(item => item.stage.split('.')[1] !== 'preschool')?.stage.split('.')[1] ?? 'preschool';
  return within(async (client, learner) => await goOn(client, learner) ?? begin(client, learner, await openRound(client, learner),
    discardAttempt, { mode: 'daily', target: { grade, name: dailyName, minutes: picked.minutes },
      unit: { grade, name: dailyName }, picked: items }));
}

export async function growth(pool, within, body) {
  if (body.op === 'preview') return previewDaily(pool, within, body);
  if (body.op === 'daily') return startDaily(pool, within, body);
  if (body.op === 'home') return within(async client =>
    [200, { weak: weakUnits(await weakList(client)), checks: checkSchedule(await checkList(client)),
      teacher: teacherOf((await client.query('select learning.growth_teacher() as id')).rows[0]?.id)?.id ?? null }]);
  // Only a name on the published list is kept (DD_GROWTH 9).
  if (body.op === 'teacher') {
    if (!teacherOf(body.teacher)) return [400, { error: 'もういちど おしてね。' }];
    return within(async client => {
      await client.query('select learning.save_growth_teacher($1)', [body.teacher]);
      return [200, { teacher: body.teacher }];
    });
  }
  if (body.op === 'check') return startCheck(pool, within, body);
  if (body.op === 'start') return startWeak(pool, within, body);
  return [404, { error: 'Not found' }];
}
