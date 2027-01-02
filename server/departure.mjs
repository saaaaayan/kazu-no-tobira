// The departure door for a guest and a registered player alike (DD_QUIZ 6, DD_PROGRESS 4).
// The server fixes the questions of every grade that can be asked when the door is opened,
// judges a block of five at a time, and shows what was right only after the last block.
import { departureCandidates, judge, presentation } from './published-bank.mjs';
import { serverBank } from '../src/domain/serverStages.ts';
import { afterBlock, blockSize, departureCap, departureGrades, ownIsland, reachableIslands, startChoices, startSearch }
  from '../src/domain/departure.ts';

const gradePattern = /^(preschool|e[1-6]|j[1-3]|h[1-3]|general)$/;
const isGrade = grade => typeof grade === 'string' && gradePattern.test(grade);
// One record cannot have questions fixed for it without end (each opening writes many rows).
const openLimit = 300;
const notReady = [404, { code: 'departure_not_ready', error: 'たびだちの トビラは じゅんびちゅうだよ。' }];
const voided = [200, { state: 'void', error: 'もんだいを なおすことに なったよ。もういちど はじめから うけてね。' }];
const shuffled = list => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const stageIdOf = (grade, number) => 'toc.' + grade + '.n' + String(number).padStart(2, '0');
// Tracing is judged on the device, so it is never part of a placement.
const asks = (grade, number) => serverBank(grade, 'n', number) && !(grade === 'preschool' && number >= 11 && number <= 15);
const stagesOf = grade => Array.from({ length: 50 }, (_, i) => i + 1).filter(number => asks(grade, number))
  .map(number => stageIdOf(grade, number));

// Five questions of one grade: one from each quarter of the first forty stages, so that the
// units are spread, and the fifth from the last ten (SR-G09). Nothing when there are too few.
function blockOf(candidates, grade) {
  const picked = [], used = new Set();
  const take = (from, to) => {
    for (const number of shuffled(Array.from({ length: to - from + 1 }, (_, i) => from + i))) {
      const all = candidates.get(stageIdOf(grade, number));
      if (used.has(number) || !asks(grade, number) || !all) continue;
      const middle = all.filter(item => item.difficulty >= 2 && item.difficulty <= 4);
      used.add(number);
      picked.push(shuffled(middle.length ? middle : all)[0]);
      return true;
    }
    return false;
  };
  for (const from of [1, 11, 21, 31]) if (!take(from, from + 9) && !take(1, 40)) return;
  if (!take(41, 50)) return;
  return picked;
}

const row = async (client, learner) => (await client.query(
  'select grade, status, state from learning.departures where learner_id = $1', [learner])).rows[0];

// The questions fixed for the grades asked, with whether any has been stopped since.
async function items(client, learner, grades) {
  return (await client.query(`select i.grade, i.seq, i.stage_id, v.payload_text,
      exists (select 1 from question_catalog.suspensions s join question_catalog.stages t on t.id = i.stage_id
        where s.lifted_at is null and (s.fingerprint is null or s.fingerprint = v.fingerprint)
          and (s.question_id = i.question_id or s.stage_id = i.stage_id or s.island_id = t.island_id)) as suspended
    from learning.departure_items i
    join question_catalog.versions v on v.version_id = i.version_id
    where i.learner_id = $1 and i.grade = any($2) order by i.grade, i.seq`, [learner, grades])).rows;
}

// A question as it is asked: a departure has no hints. The empty list stays, as the screen
// takes a question with one for a prepared question and draws its figure.
function asked(question) {
  const { hint, guidedHints, ...rest } = presentation(question);
  return { ...rest, hints: [] };
}

const remove = (client, learner) => client.query('delete from learning.departures where learner_id = $1', [learner]);

// What the screen shows now. Nothing tells what was right before the last block is done.
async function view(client, learner, saved) {
  const { search, blocks } = saved.state;
  const base = { grade: saved.grade, own: ownIsland(saved.grade) };
  if (saved.status === 'recommended') {
    const review = [];
    const fixed = await items(client, learner, blocks.map(block => block.grade));
    for (const block of blocks) {
      for (const [index, item] of fixed.filter(item => item.grade === block.grade).entries()) {
        const question = JSON.parse(item.payload_text), answer = block.answers[index];
        review.push({ grade: block.grade, stageId: item.stage_id, question: asked(question), input: answer,
          correct: block.correct[index], answer: question.answer, explanation: question.explanation });
      }
    }
    return [200, { ...base, state: 'result', recommended: departureGrades[search.recommended - 1], review }];
  }
  const grade = departureGrades[search.next - 1];
  const fixed = await items(client, learner, [grade]);
  if (fixed.length !== blockSize || fixed.some(item => item.suspended)) {
    await remove(client, learner);
    return voided;
  }
  return [200, { ...base, state: 'open', block: blocks.length, blockGrade: grade,
    questions: fixed.map(item => ({ stageId: item.stage_id, ...asked(JSON.parse(item.payload_text)) })) }];
}

// `who` says what the caller already decided: the island, if one is confirmed, and for a
// registered player the present grade and whether the start is still to be chosen.
export async function departure(pool, within, body, who) {
  const op = body?.op;
  if (op === 'status' || op === 'abandon') {
    return within(async (client, learner, member) => {
      const known = await who(client, learner, member);
      if (known.confirmed) return [200, { state: 'confirmed', island: known.confirmed }];
      const saved = await row(client, learner);
      if (op === 'abandon') {
        // Before a recommendation it can be taken again, with new questions (DD_PROGRESS 4).
        if (saved?.status === 'open') {
          await client.query('delete from learning.departure_items where learner_id = $1', [learner]);
          await client.query("update learning.departures set status = 'abandoned' where learner_id = $1", [learner]);
        }
        return [200, { state: 'none', pending: true }];
      }
      if (!saved || saved.status === 'abandoned') return [200, { state: 'none', pending: true, grade: known.grade }];
      return view(client, learner, saved);
    });
  }
  if (op === 'start') return open(pool, within, body, who);
  if (op === 'submit') return submit(within, body, who);
  if (op === 'confirm') {
    return within(async (client, learner, member) => {
      const known = await who(client, learner, member);
      if (known.confirmed) {
        return known.confirmed === body.island ? [200, { state: 'confirmed', island: known.confirmed }]
          : [409, { error: 'はじめる しまは もう きまっているよ。' }];
      }
      const saved = await row(client, learner);
      const grade = known.grade ?? saved?.grade ?? body.grade;
      if (!isGrade(grade)) return [400, { error: '画面を読み込み直してから、もう一度おしてね。' }];
      // Only the islands from the present grade's to the saved recommendation can be chosen.
      const choices = startChoices(grade, saved?.status === 'recommended'
        ? departureGrades[saved.state.search.recommended - 1] : undefined);
      if (!choices.includes(body.island)) return [400, { error: 'はじめる しまを もういちど えらんでね。' }];
      if (saved?.status === 'open') await remove(client, learner);
      await known.confirm(body.island);
      return [200, { state: 'confirmed', island: body.island }];
    });
  }
  return [400, { error: 'もういちど おしてね。' }];
}

async function open(pool, within, body, who) {
  // The player is checked and any saved door shown before a single question is read.
  const before = await within(async (client, learner, member) => {
    const known = await who(client, learner, member);
    if (known.confirmed) return [200, { state: 'confirmed', island: known.confirmed }];
    const saved = await row(client, learner);
    if (saved && saved.status !== 'abandoned') return view(client, learner, saved);
    // A registered player's grade is the account's, even for a door carried over from a guest.
    return [0, { grade: known.grade ?? saved?.grade ?? body.grade, first: saved?.state?.first }];
  });
  if (!before || before[0] !== 0) return before;
  const { grade, first } = before[1];
  if (!isGrade(grade)) return [400, { error: 'いまの がくねんを えらんでね。' }];
  const opened = (first?.opened ?? 0) + 1;
  if (opened > openLimit) return [429, { error: 'なんども はじめたね。いまの がくねんから はじめてね。' }];
  // A door taken again keeps the first limits, but never beyond what has questions now.
  const cap = Math.min(first?.cap ?? departureCap(), departureCap());
  if (!cap) return notReady;
  const search = startSearch(grade, cap);
  if (first) {
    search.top = Math.min(first.top, search.top);
    search.upper = search.top;
    search.next = Math.min(search.next, search.top);
  }
  const names = reachableIslands(search).map(island => departureGrades[island - 1]);
  const candidates = new Map();
  for (const item of await departureCandidates(pool, names.flatMap(stagesOf))) {
    if (!candidates.has(item.stage)) candidates.set(item.stage, []);
    candidates.get(item.stage).push(item);
  }
  const blocks = [];
  for (const name of names) {
    const questions = blockOf(candidates, name);
    if (!questions) return notReady;
    blocks.push([name, questions]);
  }
  return within(async (client, learner, member) => {
    const known = await who(client, learner, member);
    if (known.confirmed) return [200, { state: 'confirmed', island: known.confirmed }];
    const saved = await row(client, learner);
    if (saved && saved.status !== 'abandoned') return view(client, learner, saved);
    // Another request changed the door while the questions were being read.
    if (JSON.stringify(saved?.state?.first) !== JSON.stringify(first)) return [409, { error: 'もういちど おしてね。' }];
    if (saved) await remove(client, learner);
    const state = { search, blocks: [], first: { top: first?.top ?? search.top, cap: first?.cap ?? search.cap, opened } };
    await client.query('insert into learning.departures (learner_id, grade, state) values ($1, $2, $3)',
      [learner, grade, JSON.stringify(state)]);
    const chosen = blocks.flatMap(([name, questions]) => questions.map((item, seq) => ({ name, seq, ...item })));
    await client.query(`insert into learning.departure_items (learner_id, grade, seq, stage_id, question_id, version_id)
      select $1, * from unnest($2::text[], $3::int[], $4::text[], $5::text[], $6::bigint[])`, [learner,
      ...['name', 'seq', 'stage', 'id', 'version_id'].map(key => chosen.map(item => item[key]))]);
    return view(client, learner, { grade, status: 'open', state });
  });
}

async function submit(within, { block, answers }, who) {
  if (!Number.isInteger(block) || block < 0 || block > 4 || !Array.isArray(answers) || answers.length !== blockSize ||
      !answers.every(input => typeof input === 'string' && input && input.length <= 200)) {
    return [400, { error: 'こたえを確認してください。' }];
  }
  return within(async (client, learner, member) => {
    const known = await who(client, learner, member);
    if (known.confirmed) return [200, { state: 'confirmed', island: known.confirmed }];
    const saved = await row(client, learner);
    if (!saved || saved.status === 'abandoned') return [409, { error: 'もういちど はじめてね。' }];
    const { search, blocks } = saved.state;
    // A block is judged once. The same answers sent again (a lost reply) get where it stands now.
    if (block < blocks.length) {
      return blocks[block].answers.every((input, i) => input === answers[i]) ? view(client, learner, saved)
        : [409, { error: 'この もんだいは、もう こたえています。' }];
    }
    if (saved.status !== 'open' || block !== blocks.length) return [409, { error: 'もういちど はじめてね。' }];
    const grade = departureGrades[search.next - 1];
    const fixed = await items(client, learner, [grade]);
    if (fixed.length !== blockSize || fixed.some(item => item.suspended)) {
      await remove(client, learner);
      return voided;
    }
    const judged = fixed.map((item, i) => judge(JSON.parse(item.payload_text), answers[i]));
    const unread = judged.findIndex(result => !result);
    if (unread >= 0) return [400, { code: 'unreadable', index: unread, error: 'こたえを確認してください。' }];
    const correct = judged.map(result => result.correct);
    const next = afterBlock(search, correct.filter(Boolean).length);
    const state = { ...saved.state, search: next, blocks: [...blocks, { grade, answers, correct }] };
    const status = next.recommended === undefined ? 'open' : 'recommended';
    await client.query(`update learning.departures set state = $2, status = $3,
        finished_at = case when $3 = 'recommended' then now() end where learner_id = $1`,
      [learner, JSON.stringify(state), status]);
    return view(client, learner, { ...saved, status, state });
  });
}
