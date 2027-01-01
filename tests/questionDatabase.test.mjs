import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, publishedBank } from '../server/published-bank.mjs';
import { play, issueLimits } from '../server/play.mjs';

const version = 'a'.repeat(64);
const sample = { id: 'draft:toc.e1.n01:001', type: 'number', question: 'いくつ？', answer: '3', explanation: 'かぞえる',
  steps: [{}], mistakes: [{ answer: '2' }], hints: ['a', 'b', 'c'], solutionFigure: {}, screenVersion: version };
const row = { payload_text: JSON.stringify(sample) };

function fakePool(rows) {
  const log = [];
  return { log, connect: async () => ({ release() {}, query: async (sql, values) => {
    log.push({ sql, values });
    return { rows: sql.startsWith('select') ? rows : [] };
  } }) };
}

test('returns the published payloads of one stage under the read-only role', async () => {
  const pool = fakePool([row]);
  const [status, body] = await publishedBank(pool, 'toc.e1.n01');
  assert.equal(status, 200);
  const [shown] = body.questions;
  assert.equal(shown.id, sample.id);
  assert.equal(shown.answer, '');
  assert.equal(shown.explanation, '');
  assert.deepEqual([shown.steps, shown.mistakes, shown.solutionFigure], [[], [], undefined]);
  assert.equal(shown.serverGraded, true);
  assert.equal(shown.answers, undefined);
  assert.equal(shown.wholeAnswer, true);
  assert.ok(pool.log.some(entry => entry.sql === 'set local role kazu_question_serve'));
  assert.equal(pool.log[0].sql, 'begin read only');
});

test('says the stage is in preparation when nothing is published', async () => {
  assert.equal((await publishedBank(fakePool([]), 'toc.e3.n01'))[0], 404);
});

test('rejects anything but a stage id without touching the database', async () => {
  const pool = fakePool([]);
  assert.equal((await publishedBank(pool, "toc.e1.n01' or 1=1"))[0], 400);
  assert.equal(pool.log.length, 0);
});

test('gives the whole question to the administrator check', async () => {
  const [, body] = await publishedBank(fakePool([row]), 'toc.e1.n01', { whole: true });
  assert.deepEqual(body.questions, [sample]);
});

test('judges an answer and then returns the explanation', () => {
  assert.equal(judge(sample, '３').correct, true);
  const wrong = judge(sample, '2');
  assert.deepEqual([wrong.correct, wrong.answer, wrong.explanation], [false, '3', 'かぞえる']);
  assert.equal(judge(sample, 'x'), undefined);
});

test('gives nothing to a player without a key and never takes a second, different answer', async () => {
  assert.equal((await play(fakePool([]), 'start', { secret: 'x', stageId: 'toc.e1.n01' }))[0], 401);
  const secret = 'A'.repeat(43), attempt = '11111111-1111-4111-8111-111111111111';
  const pool = fakePool([{ id: attempt, status: 'in_progress', input: '2', is_correct: false, suspended: false, ...row }]);
  const [status, body] = await play(pool, 'answer', { secret, attempt, seq: 0, answer: '3' });
  assert.equal(status, 409);
  assert.equal(body.answer, undefined);
  assert.equal((await play(pool, 'answer', { secret, attempt, seq: 0, answer: '2' }))[1].answer, '3');
  assert.ok(!pool.log.some(entry => entry.sql.startsWith('insert into learning')));
});

test('sends no field that is not on the list of visible ones', async () => {
  const secret = { payload_text: JSON.stringify({ ...sample, detailedExplanation: 'ひみつ', grading: { accept: ['3'] } }) };
  const [, body] = await publishedBank(fakePool([secret]), 'toc.e1.n01');
  assert.equal(body.questions[0].detailedExplanation, undefined);
  assert.equal(body.questions[0].grading, undefined);
});

const secret = 'A'.repeat(43);
const player = { id: '11111111-1111-4111-8111-111111111111' };
function roundPool(open, results = [{ stage_id: 'toc.e1.n01', best_correct: 10, perfect: false }]) {
  const log = [];
  return { log, connect: async () => ({ release() {}, query: async sql => {
    log.push({ sql });
    if (sql.includes('from learning.learners\n')) return { rows: [player] };
    if (sql.startsWith('select r.stage_id')) return { rows: results };
    if (sql.startsWith('select a.id')) return { rows: open };
    if (sql.includes('v.version_id from question_catalog.publications')) return { rows: [{ ...row, version_id: '1' }] };
    return { rows: [] };
  } }) };
}

test('a guest opens stages in order and only from the island first chosen', async () => {
  const ask = (stageId, start_grade, results) => play(roundPool([], results), 'start', { secret, stageId, start_grade });
  assert.equal((await ask('toc.e1.n01'))[0], 400);
  assert.deepEqual([(await ask('toc.e1.n02', 'e1', []))[1].code, (await ask('toc.e2.n01', 'e1', []))[1].code], ['stage_locked', 'stage_locked']);
  assert.equal((await ask('toc.e1.n02', 'e1'))[0], 200);
  // A past island is open at its first stage.
  assert.equal((await ask('toc.e1.n01', 'e2', []))[0], 200);
});

test('a guest is refused the trial road and the legend doors, and gets no worked steps', async () => {
  for (const stageId of ['toc.e1.t01', 'toc.e1.s01']) {
    const [status, body] = await play(roundPool([]), 'start', { secret, stageId, start_grade: 'e2' });
    assert.deepEqual([status, body.code], [403, 'stage_unavailable']);
  }
  const attempt = '11111111-1111-4111-8111-111111111111';
  const pool = fakePool([{ id: attempt, status: 'in_progress', input: '2', is_correct: false, suspended: false, ...row }]);
  const [status, body] = await play(pool, 'answer', { secret, attempt, seq: 0, answer: '2' });
  assert.deepEqual([status, body.steps, body.mistakes, body.explanation], [200, [], [], 'かぞえる']);
});

test('goes on with the unfinished round and asks before giving it up', async () => {
  const open = [{ id: 'kept', stage_id: 'toc.e1.n01', seq: 0, ...row, is_correct: true, used_hint: true, suspended: false }];
  const [status, body] = await play(roundPool(open), 'start', { secret, stageId: 'toc.e1.n01', start_grade: 'e1' });
  assert.deepEqual([status, body.attempt, body.results, body.usedHint], [200, 'kept', [true], true]);
  assert.equal(body.questions[0].answer, '');
  const other = roundPool(open);
  const [refused, reason] = await play(other, 'start', { secret, stageId: 'toc.e1.n02', start_grade: 'e1' });
  assert.deepEqual([refused, reason.pending], [409, 'toc.e1.n01']);
  assert.ok(!other.log.some(entry => entry.sql.startsWith('update learning.attempts')));
  assert.equal((await play(roundPool(open), 'start', { secret, stageId: 'toc.e1.n02', discardAttempt: 'kept', start_grade: 'e1' }))[0], 200);
  assert.equal((await play(roundPool(open), 'start', { secret, stageId: 'toc.e1.n02', discardAttempt: 'older', start_grade: 'e1' }))[0], 409);
  assert.equal((await play(roundPool(open), 'start', null))[0], 400);
});

test('stops issuing keys at the limit', async () => {
  const pool = { connect: async () => ({ release() {}, query: async sql => ({
    rows: sql.startsWith('select\n') ? [{ hour: issueLimits.hour, day: 0 }] : [] }) }) };
  assert.equal((await play(pool, 'issue', {}))[0], 429);
});
