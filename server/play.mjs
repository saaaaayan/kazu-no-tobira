// A round played through the server (DD_SAVE, DD_QUIZ): the server picks the questions and
// fixes them, takes one answer for each, and decides the result itself.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { presentation, publishedQuestions, examCandidates, versionQuestions, judge } from './published-bank.mjs';
import { devDraftOrder, pickDevDraftRound } from '../src/domain/roundPick.ts';
import { isExamRoad, preparing, roundSize, serverBank } from '../src/domain/serverStages.ts';
import { pickExam } from '../src/domain/examRound.ts';
import { pickPreschoolRound } from '../src/domain/preschoolRound.ts';
import { mapStageId, mergeProgress, roundAllowed, serverResults } from './member-play.mjs';
import { learnerGradeOrder, learnerStageIds } from './learner-road.mjs';
import { departure } from './departure.mjs';
import { markOwnerPlay, screenKindOf } from './owner-play.mjs';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const secretPattern = /^[A-Za-z0-9_-]{43}$/;
const stagePattern = /^toc\.[a-z0-9]+\.[ntscmf]\d{2,3}$/;
const hash = value => createHash('sha256').update(value).digest('hex');
// New keys a clock hour and a day. Anyone may ask for a key, so the total is what is bounded.
export const issueLimits = { hour: 500, day: 3000 };
// Rounds one player may start in a day.
export const startLimit = 300;
// When a record was last used only decides the ninety days, so it is written at most once an hour
// and not for every answer (C66). The row stays held by the lock taken when it was found.
export const touchLearner = "update learning.learners set last_used_at = now() where id = $1 and last_used_at < now() - interval '1 hour'";
const unknownPlayer = [401, { error: 'もういちど はじめてね。', code: 'unknown_player' }];

async function work(pool, run) {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query('begin');
    await client.query("set local statement_timeout = '5s'");
    const result = await run(client);
    await client.query('commit');
    return result;
  } catch (error) {
    try { await client.query('rollback'); } catch { broken = true; }
    throw error;
  } finally { client.release(broken); }
}

// Finds the player of a key and holds their row, so that one player's writes go one at a time.
async function enter(client, secret) {
  await client.query('set local role kazu_play');
  await client.query("select set_config('kazu.secret', $1, true)", [hash(secret)]);
  const { rows: [learner] } = await client.query(`select id from learning.learners
    where secret_hash = $1 and last_used_at >= now() - interval '90 days' for update`, [hash(secret)]);
  if (!learner) return;
  await client.query("select set_config('kazu.learner', $1, true)", [learner.id]);
  await client.query(touchLearner, [learner.id]);
  return learner.id;
}

async function issue(pool) {
  const id = randomUUID(), secret = randomBytes(32).toString('base64url');
  const reply = await work(pool, async client => {
    await client.query('set local role kazu_play');
    await client.query("select set_config('kazu.learner', $1, true)", [id]);
    // Issues go one at a time, so that the limit cannot be passed by asking all at once.
    await client.query('select pg_advisory_xact_lock(75419823)');
    await client.query("delete from learning.issue_counts where hour < now() - interval '2 days'");
    const { rows: [made] } = await client.query(`select
      coalesce(sum(count) filter (where hour = date_trunc('hour', now())), 0)::int as hour,
      coalesce(sum(count), 0)::int as day from learning.issue_counts where hour > now() - interval '24 hours'`);
    if (made.hour >= issueLimits.hour || made.day >= issueLimits.day) {
      return [429, { error: 'いま こみあっています。すこし まってから あそんでね。' }];
    }
    await client.query(`insert into learning.issue_counts (hour, count) values (date_trunc('hour', now()), 1)
      on conflict (hour) do update set count = learning.issue_counts.count + 1`);
    await client.query('insert into learning.learners (id, secret_hash) values ($1, $2)', [id, hash(secret)]);
    return [200, { secret }];
  });
  // Unused for ninety days: removed with everything recorded for it, a few at a time and
  // apart from the issue, so that a slow or failed removal never stops a new player.
  await work(pool, async client => {
    await client.query('set local role kazu_play');
    await client.query('select learning.purge_expired()');
  }).catch(error => console.error('Expired players were not removed:', error?.code ?? error?.name));
  return reply;
}

// The letter of the road in a stage id; a round of the growth path has no stage.
const roadLetter = stageId => stageId?.split('.')[2]?.[0];

// The round the player stopped in, if it can still be finished.
export async function openRound(client, learner) {
  const { rows } = await client.query(`select a.id, a.stage_id, a.mode, a.target, i.seq, v.payload_text, r.is_correct, r.used_hint,
      exists (select 1 from question_catalog.suspensions s
        join question_catalog.stages t on t.id = coalesce(i.source_stage_id, a.stage_id)
        where s.lifted_at is null and (s.fingerprint is null or s.fingerprint = v.fingerprint)
          and (s.question_id = i.question_id or s.stage_id = t.id or s.island_id = t.island_id
            or s.stage_id = split_part(i.question_id, ':', 2))) as suspended
    from learning.attempts a
    join learning.attempt_items i on i.attempt_id = a.id
    join question_catalog.versions v on v.version_id = i.version_id
    left join learning.attempt_answers r on r.attempt_id = a.id and r.seq = i.seq
    where a.learner_id = $1 and a.status = 'in_progress' order by i.seq`, [learner]);
  if (!rows.length) return;
  const answered = rows.filter(row => typeof row.is_correct === 'boolean');
  return { attempt: rows[0].id, stageId: rows[0].stage_id, mode: rows[0].mode, target: rows[0].target, rows, answered,
    // A midterm or final is judged at the end and outlives a few stopped questions (see submit).
    broken: isExamRoad(roadLetter(rows[0].stage_id))
      ? rows.filter(row => row.suspended).length * 5 > rows.length
      : rows.some(row => row.suspended && typeof row.is_correct !== 'boolean') };
}

// A check test draws two questions from each of the five stages before it (DD_QUIZ 4.2).
async function checkpointQuestions(pool, grade, number) {
  const picked = [];
  for (let stage = number * 5 - 4; stage <= number * 5; stage += 1) {
    const questions = await publishedQuestions(pool, 'toc.' + grade + '.n' + String(stage).padStart(2, '0'));
    if (questions.length < 2) return [];
    const two = [];
    // Five questions on the preschool island, ten elsewhere (SR-G05).
    for (let i = 0; i < roundSize(grade, 'c') / 5; i += 1) two.push(...questions.splice(Math.floor(Math.random() * questions.length), 1));
    picked.push(...two.sort((a, b) => a.question.difficulty - b.question.difficulty));
  }
  return picked;
}

// A midterm draws from the first half of the adventure road, a final from all of it (DD_QUIZ 4).
async function examQuestions(pool, grade, road) {
  const stages = Array.from({ length: road === 'm' ? 25 : 50 }, (_, i) => 'toc.' + grade + '.n' + String(i + 1).padStart(2, '0'));
  const picked = pickExam(await examCandidates(pool, stages), roundSize(grade, road));
  return picked ? versionQuestions(pool, picked.map(item => item.version_id)) : [];
}

// The same stage goes on where it stopped. Another stage, after any answer, starts only
// when the player has agreed to give up the unfinished one.
async function start(pool, within, { stageId, discardAttempt }) {
  if (!stagePattern.test(stageId ?? '')) return [400, { error: '地点の指定を確認してください。' }];
  // The player, and whether the stage is open to them, are checked before anything about it is read.
  const refused = await within(async () => undefined, stageId);
  if (refused) return refused;
  const [, grade, road] = stageId.split('.');
  const letter = road[0], number = Number(road.slice(1));
  // One stage has one name: c01, never c001.
  if (!serverBank(grade, letter, number) || road !== letter + String(number).padStart(2, '0')) {
    return [404, { error: '問題を準備中です。' }];
  }
  const exam = isExamRoad(letter);
  const questions = letter === 'c' ? await checkpointQuestions(pool, grade, number)
    : exam ? await examQuestions(pool, grade, letter)
    : await publishedQuestions(pool, stageId);
  if (!questions.length) return [404, { error: '問題を準備中です。' }];
  const bank = questions.map(item => item.question);
  // A preschool check test keeps the order of its stages; elsewhere easy comes first (DD_QUIZ 4.3).
  const picked = letter === 'c' ? (grade === 'preschool' ? bank : devDraftOrder(bank))
    : exam ? devDraftOrder(bank)
    : grade === 'preschool' ? pickPreschoolRound(bank, roundSize(grade, letter))
    : pickDevDraftRound(bank, roundSize(grade, letter) || bank.length);
  const versions = new Map(questions.map(item => [item.question.id, item.versionId]));
  return within(async (client, learner) => {
    const open = await openRound(client, learner);
    if (open && !open.broken && open.stageId === stageId) {
      if (exam) {
        return [200, { attempt: open.attempt, questions: open.rows.map(row => testQuestion(JSON.parse(row.payload_text))),
          results: [], usedHint: false, exam: await drafts(client, open.attempt) }];
      }
      return [200, { attempt: open.attempt,
        questions: open.rows.map(row => presentation(JSON.parse(row.payload_text))),
        results: open.answered.map(row => row.is_correct),
        usedHint: open.answered.some(row => row.used_hint) }];
    }
    const refusal = await makeRoom(client, learner, open, discardAttempt);
    if (refusal) return refusal;
    const attempt = randomUUID();
    await client.query('insert into learning.attempts (id, learner_id, stage_id) values ($1, $2, $3)',
      [attempt, learner, stageId]);
    // One write for the whole round: a write for each question was a trip to the database each (C66).
    await client.query(`insert into learning.attempt_items (attempt_id, seq, question_id, version_id)
      select $1, t.seq, t.question_id, t.version_id
      from unnest($2::int[], $3::text[], $4::bigint[]) as t (seq, question_id, version_id)`,
      [attempt, picked.map((_, seq) => seq), picked.map(question => question.id), picked.map(question => versions.get(question.id))]);
    return [200, { attempt, questions: picked.map(exam ? testQuestion : presentation), results: [], usedHint: false,
      ...(exam && { exam: { answers: [], position: 0, rev: 0 } }) }];
  }, stageId);
}

// Gives up the unfinished round before another begins. Refused while the player has not agreed
// to lose answers already given, or has begun too many rounds today.
export async function makeRoom(client, learner, open, discardAttempt) {
  // Giving up names the round agreed to, so that a newer one is never lost by it.
  const begun = open && !open.broken && (open.answered.length ||
    (isExamRoad(roadLetter(open.stageId)) && (await drafts(client, open.attempt)).answers.length));
  if (begun && discardAttempt !== open.attempt) {
    return [409, { error: 'とちゅうの ぼうけんが あります。', pending: open.stageId ?? 'growth', pendingAttempt: open.attempt }];
  }
  const { rows: [today] } = await client.query(`select count(*)::int as started from learning.attempts
    where learner_id = $1 and started_at > now() - interval '24 hours'`, [learner]);
  if (today?.started >= startLimit) return [429, { error: 'きょうは たくさん あそんだね。また あした。' }];
  await client.query(`update learning.attempts set status = 'abandoned', ended_at = now()
    where learner_id = $1 and status = 'in_progress'`, [learner]);
}

// A midterm or final gives no hints (SR-G06), so they are not sent at all.
// The empty list stays: the screen knows a question from the bank by it.
export function testQuestion(question) {
  const { hint, hints, guidedHints, ...shown } = presentation(question);
  return { ...shown, hint: '', hints: [] };
}

// What the player has put down so far in a test not yet handed in: by place, null for a
// skipped question, nothing for one not reached.
async function drafts(client, attempt) {
  const { rows } = await client.query(
    'select seq, input, rev from learning.attempt_drafts where attempt_id = $1 order by seq', [attempt]);
  const { rows: [at] } = await client.query(
    'select position, position_rev from learning.attempts where id = $1', [attempt]);
  // The screen goes on counting from the newest change, whatever the clock of this device says.
  const rev = Math.max(0, Number(at?.position_rev ?? 0), ...rows.map(row => Number(row.rev)));
  return { answers: rows.map(row => [row.seq, row.input]), position: at?.position ?? 0, rev };
}

// One attempt of the player with its questions, as they were fixed.
async function examItems(client, learner, attempt) {
  const { rows } = await client.query(`select a.stage_id, a.status, i.seq, v.payload_text, d.input, r.is_correct,
      exists (select 1 from question_catalog.suspensions s join question_catalog.stages t on t.id = a.stage_id
        where s.lifted_at is null and (s.fingerprint is null or s.fingerprint = v.fingerprint)
          and (s.question_id = i.question_id or s.stage_id = a.stage_id or s.island_id = t.island_id
            or s.stage_id = split_part(i.question_id, ':', 2))) as suspended
    from learning.attempts a
    join learning.attempt_items i on i.attempt_id = a.id
    join question_catalog.versions v on v.version_id = i.version_id
    left join learning.attempt_drafts d on d.attempt_id = a.id and d.seq = i.seq
    left join learning.attempt_answers r on r.attempt_id = a.id and r.seq = i.seq
    where a.id = $1 and a.learner_id = $2 order by i.seq`, [attempt, learner]);
  return rows.length && isExamRoad(roadLetter(rows[0].stage_id)) ? rows : undefined;
}

const closedTest = [409, { error: '地図にもどって、もういちど始めてね。' }];

// Keeps one answer of a midterm or final without judging it. It can be changed or taken
// back (skipped) until the test is handed in.
async function save(within, { attempt, seq, answer: input, rev, position }) {
  // No answer field: the player only moved to another question.
  const skipped = input === null, moved = input === undefined;
  if (!uuid.test(attempt ?? '') || !Number.isInteger(seq) || seq < 0 || seq > 199 ||
      !(skipped || moved || (typeof input === 'string' && input && input.length <= 200)) ||
      !Number.isSafeInteger(rev) || rev < 1 || !Number.isInteger(position) || position < 0 || position > 199) {
    return [400, { error: 'こたえを確認してください。' }];
  }
  return within(async (client, learner) => {
    const rows = await examItems(client, learner, attempt);
    const item = rows?.find(row => row.seq === seq);
    if (!item || item.status !== 'in_progress') return closedTest;
    // An answer that could not be read would be lost at the end, so it is refused now.
    if (!skipped && !moved && !judge(JSON.parse(item.payload_text), input)) return [400, { error: 'こたえを確認してください。' }];
    if (!moved) {
      await client.query(`insert into learning.attempt_drafts (attempt_id, seq, input, rev) values ($1, $2, $3, $4)
        on conflict (attempt_id, seq) do update set input = excluded.input, rev = excluded.rev
        where learning.attempt_drafts.rev < excluded.rev`, [attempt, seq, input, rev]);
    }
    await client.query(
      'update learning.attempts set position = $2, position_rev = $3 where id = $1 and position_rev < $3',
      [attempt, Math.min(position, rows.length - 1), rev]);
    return [200, { saved: true }];
  });
}

// Hands in a midterm or final: everything is judged at once and the answers are shown only
// now. Unanswered and skipped questions count as wrong; sent again, it gives the same result.
async function submit(within, { attempt, ownerKey }, { member, browser, screen }) {
  if (!uuid.test(attempt ?? '')) return [400, { error: '地図にもどって、もういちど始めてね。' }];
  return within(async (client, learner) => {
    const rows = await examItems(client, learner, attempt);
    if (!rows || !['in_progress', 'confirmed'].includes(rows[0].status)) return closedTest;
    const first = rows[0].status === 'in_progress';
    // A stopped question counts as right while they are one in five or fewer (DD_SAVE 4.3).
    const stopped = first ? rows.filter(row => row.suspended).length : 0;
    if (stopped * 5 > rows.length) return [409, { error: 'この テストは いま 採点できません。地図にもどってね。' }];
    let correct = 0;
    const review = [];
    for (const row of rows) {
      const question = JSON.parse(row.payload_text);
      const given = typeof row.input === 'string';
      const judged = given ? judge(question, row.input) : undefined;
      // Once handed in, the recorded judgement stands, whatever is stopped or restored later.
      const right = first ? row.suspended || judged?.correct === true : row.is_correct === true;
      if (right) correct += 1;
      review.push({ seq: row.seq, input: given ? row.input : null, correct: right, answer: question.answer,
        explanation: question.explanation });
      // One row for every place, unanswered ones as an empty answer.
      if (first) {
        await client.query(`insert into learning.attempt_answers (attempt_id, seq, input, is_correct, used_hint)
          values ($1, $2, $3, $4, false) on conflict do nothing`, [attempt, row.seq, given ? row.input : '', right]);
      }
    }
    let owner = null;
    if (first) {
      await client.query("update learning.attempts set status = 'confirmed', ended_at = now() where id = $1", [attempt]);
      await client.query(`insert into learning.results (attempt_id, learner_id, stage_id, correct, total)
        values ($1, $2, $3, $4, $5)`, [attempt, learner, rows[0].stage_id, correct, rows.length]);
      await reflect(client, attempt);
      owner = await markOwnerPlay(client, { member, ownerKey, screen, browser }, attempt,
        rows.filter(row => typeof row.input === 'string').map(row => row.seq));
    } else {
      const { rows: [result] } = await client.query('select correct, total from learning.results where attempt_id = $1', [attempt]);
      // A test handed in long ago may no longer have every question readable (C66): part of it
      // is never sent as the whole.
      if (result && result.total !== rows.length) return closedTest;
      correct = result?.correct ?? correct;
    }
    return [200, { correct, total: rows.length, review, ...ownerReply(owner) }];
  });
}

// Missed questions and counts are entered in the same transaction as the result (DD_GROWTH 3.2).
const reflect = (client, attempt) => client.query('select learning.reflect_attempt($1)', [attempt]);

// Only what the browser has to act on (src/domain/ownerDevice.ts).
const ownerReply = state => (state === 'current' || state === 'off') && { ownerDevice: state };

async function answer(within, { attempt, seq, answer: input, usedHint, ownerKey }, { member, browser, screen }) {
  if (!uuid.test(attempt ?? '') || !Number.isInteger(seq) || seq < 0 || seq > 199 ||
      typeof input !== 'string' || !input || input.length > 200) return [400, { error: 'こたえを確認してください。' }];
  return within(async (client, learner) => {
    const { rows: [item] } = await client.query(`select a.stage_id, i.source_stage_id, a.status, v.payload_text,
        r.input, r.is_correct,
        exists (select 1 from question_catalog.suspensions s
          join question_catalog.stages t on t.id = coalesce(i.source_stage_id, a.stage_id)
          where s.lifted_at is null and (s.fingerprint is null or s.fingerprint = v.fingerprint)
            and (s.question_id = i.question_id or s.stage_id = t.id or s.island_id = t.island_id
            or s.stage_id = split_part(i.question_id, ':', 2))) as suspended
      from learning.attempts a
      join learning.attempt_items i on i.attempt_id = a.id
      join question_catalog.versions v on v.version_id = i.version_id
      left join learning.attempt_answers r on r.attempt_id = a.id and r.seq = i.seq
      where a.id = $1 and a.learner_id = $2 and i.seq = $3`, [attempt, learner, seq]);
    if (!item) return [404, { error: '地図にもどって、もういちど始めてね。' }];
    const question = JSON.parse(item.payload_text);
    const legend = roadLetter(item.stage_id ?? item.source_stage_id) === 's';
    // A midterm or final is never judged one question at a time.
    if (isExamRoad(roadLetter(item.stage_id))) return closedTest;
    // Sent again (a lost reply): the same answer gets the saved judgement, another is refused.
    const again = item.input !== null && item.input !== undefined;
    if (again && item.input !== input) return [409, { error: 'この問題は、もう答えています。' }];
    if (!again) {
      if (item.status !== 'in_progress') return [409, { error: '地図にもどって、もういちど始めてね。' }];
      if (item.suspended) return [409, { error: 'この問題は、いま出していません。地図にもどってね。' }];
      // Questions are answered in the order they were fixed.
      const { rows: [done] } = await client.query(
        'select count(*)::int as answered from learning.attempt_answers where attempt_id = $1', [attempt]);
      if (seq !== (done?.answered ?? 0)) return [409, { error: '地図にもどって、もういちど始めてね。' }];
    }
    const judged = judge(question, input);
    let owner = null;
    if (!judged) return [400, { error: 'こたえを確認してください。' }];
    if (!again) {
      await client.query(`insert into learning.attempt_answers (attempt_id, seq, input, is_correct, used_hint)
        values ($1, $2, $3, $4, $5)`, [attempt, seq, input, judged.correct, usedHint === true]);
      const { rows: [sum] } = await client.query(`select
          (select count(*)::int from learning.attempt_items where attempt_id = $1) as total,
          count(*)::int as answered, count(*) filter (where is_correct)::int as correct
        from learning.attempt_answers where attempt_id = $1`, [attempt]);
      if (sum.answered === sum.total) {
        await client.query("update learning.attempts set status = 'confirmed', ended_at = now() where id = $1", [attempt]);
        await client.query(`insert into learning.results (attempt_id, learner_id, stage_id, correct, total)
          values ($1, $2, $3, $4, $5)`, [attempt, learner, item.stage_id, sum.correct, sum.total]);
        await reflect(client, attempt);
      }
      owner = await markOwnerPlay(client, { member, ownerKey, screen, browser }, attempt, [seq]);
    }
    // Legend doors (owner, 2026-12-27): a miss never shows the answer or the explanation.
    return [200, legend && !judged.correct
      ? { correct: false, answer: '', explanation: '', steps: [], mistakes: [], withheld: true } : { ...judged, ...ownerReply(owner) }];
  });
}

// A guest opens stages in the same order as a registered player. The island the guest first
// chose is kept and cannot be chosen again.
async function closed(client, learner, stageId, chosen) {
  // The trial road and the legend doors are not for guests (SR-G11), whatever the island.
  if (!'ncmf'.includes(stageId.split('.')[2][0])) {
    return [403, { code: 'stage_unavailable', error: 'この道は、いまは使えません。' }];
  }
  // Preschool: a guest's earlier clears and check tests are kept on the device only, so the map
  // alone keeps their order. Nor is an island fixed here: a guest plays preschool before choosing.
  if (stageId.split('.')[1] === 'preschool') return;
  const { rows: [row] } = await client.query('select start_grade from learning.learners where id = $1', [learner]);
  let startGrade = row?.start_grade;
  if (!startGrade) {
    if (!/^(preschool|e[1-6]|j[1-3]|h[1-3])$/.test(chosen ?? '')) {
      return [400, { error: '画面を読み込み直してから、もう一度おしてね。' }];
    }
    await client.query('update learning.learners set start_grade = $2 where id = $1', [learner, chosen]);
    startGrade = chosen;
  }
  const rows = mergeProgress([], await serverResults(client, learner), learnerStageIds);
  const id = mapStageId(stageId, learnerStageIds);
  if (!id || !roundAllowed(startGrade, id, rows, learnerGradeOrder, learnerStageIds, { guest: true })) {
    return [403, { code: 'stage_locked', error: 'このステージは まだ ひらいていないよ。' }];
  }
}

const reasons = ['answer', 'text', 'figure', 'other'];
// Only the kind of machine, and app or web: never the browser's long name for itself.
export function deviceKind(userAgent, app) {
  const agent = String(userAgent ?? '');
  const system = /iPhone|iPad|iPod/.test(agent) ? 'ios' : /Android/.test(agent) ? 'android'
    : /Windows/.test(agent) ? 'windows' : /Macintosh|Mac OS/.test(agent) ? 'mac' : 'other';
  return system + (app === true ? '/app' : '/web');
}

// The browser's name and major version only.
export function browserKind(userAgent) {
  const agent = String(userAgent ?? '');
  for (const [name, pattern] of [['edge', /(?:Edg|EdgA|EdgiOS)\/(\d{1,4})/], ['samsung', /SamsungBrowser\/(\d{1,4})/],
    ['firefox', /(?:Firefox|FxiOS)\/(\d{1,4})/], ['chrome', /(?:Chrome|CriOS)\/(\d{1,4})/], ['safari', /Version\/(\d{1,4}).*Safari/]]) {
    const found = pattern.exec(agent);
    if (found) return name + found[1];
  }
  return 'other';
}
const screenSize = /^\d{2,5}x\d{2,5}$/, gameVersion = /^\d{1,3}\.\d{1,3}\.\d{1,4}$/;
const sentAs = (value, pattern) => typeof value === 'string' && pattern.test(value) ? value : '-';

// "This question looks wrong" (DD_QUESTION_REPORT 1). The screen names the round and the place
// in it; the question and its version come from what the server recorded there.
// What a device says it showed, for a round the server does not record (DD_QUESTION_REPORT 1.1).
// Only these fields are kept, and nothing of them is trusted.
export function shownContent(shown) {
  const short = (value, limit) => typeof value === 'string' && value.length <= limit ? value.replaceAll('\u0000', '') : undefined;
  const stage = short(shown?.stage, 80), questionId = short(shown?.questionId, 120), question = short(shown?.question, 1000);
  if (!stage || !/^[A-Za-z0-9._:-]+$/.test(stage) || !questionId || !question) return;
  const choices = Array.isArray(shown.choices) ? shown.choices.slice(0, 12).map(choice => short(choice, 200) ?? '') : undefined;
  const content = JSON.stringify({ stage, questionId, question, choices, answer: short(shown.answer, 200), figure: short(shown.figure, 3000) });
  return [...content].length <= 4000 ? content : undefined;
}

async function report(within, { attempt, seq, shown, reason, note, app, screen, version }, userAgent) {
  const text = typeof note === 'string' ? note.replaceAll('\u0000', '').trim() : '';
  const content = shown == null ? undefined : shownContent(shown);
  if ((shown == null ? typeof attempt !== 'string' || !uuid.test(attempt) || !Number.isInteger(seq) || seq < 0 || seq > 199 : !content) ||
      !reasons.includes(reason) || (note != null && typeof note !== 'string') || [...text].length > 200) return [400, { error: 'もういちど おしてね。' }];
  return within(async client => {
    const device = [deviceKind(userAgent, app), browserKind(userAgent), sentAs(screen, screenSize), sentAs(version, gameVersion)].join(' ');
    const { rows: [row] } = content
      ? await client.query('select question_catalog.add_device_report($1, $2, $3, $4) as outcome', [content, reason, text, device])
      : await client.query('select question_catalog.add_report($1, $2, $3, $4, $5) as outcome', [attempt, seq, reason, text, device]);
    if (row?.outcome === 'saved') return [200, { saved: true }];
    return [row?.outcome === 'full' ? 429 : 404, { error: '送れませんでした。あとで ためしてね。' }];
  });
}

// `within(run, stageId)` opens one transaction as the player and calls run(client, learner).
// It answers with its own refusal when the caller may not play (or not that stage).
export async function playRound(pool, within, action, body, userAgent, { member = false } = {}) {
  if (action === 'report') return report(within, body, userAgent);
  if (action === 'start') return start(pool, within, body);
  // The browser's name without its version, kept only to tell the owner's browsers apart.
  const playing = { member, browser: browserKind(userAgent).replace(/\d+$/, ''), screen: screenKindOf(userAgent) };
  if (action === 'answer') return answer(within, body, playing);
  if (action === 'save') return save(within, body);
  if (action === 'submit') return submit(within, body, playing);
  return [404, { error: 'Not found' }];
}

// A guest's start lives on the learning record; once chosen it stays (SR-G08).
async function guestStart(client, learner) {
  const { rows: [row] } = await client.query('select start_grade from learning.learners where id = $1', [learner]);
  return { confirmed: row?.start_grade ?? undefined,
    confirm: island => client.query('update learning.learners set start_grade = $2 where id = $1', [learner, island]) };
}

export async function play(pool, action, body, userAgent) {
  if (action === 'issue') return issue(pool);
  // A body that did not arrive whole says nothing about the player's key.
  if (!body || typeof body !== 'object') return [400, { error: 'もういちど おしてね。' }];
  if (!secretPattern.test(body?.secret ?? '')) return unknownPlayer;
  const within = (run, stageId) => work(pool, async client => {
    const learner = await enter(client, body.secret);
    if (!learner) return unknownPlayer;
    return (stageId && await closed(client, learner, stageId, body.start_grade)) || run(client, learner);
  });
  if (action === 'departure') return departure(pool, within, body, guestStart);
  const reply = await playRound(pool, within, action, body, userAgent);
  // The worked steps and the notes on mistakes are not part of what a guest gets (DD_ENTITLEMENT 1).
  if (action === 'answer' && reply[0] === 200) {
    const { steps, mistakes, ...basic } = reply[1];
    return [200, { ...basic, steps: [], mistakes: [] }];
  }
  return reply;
}
