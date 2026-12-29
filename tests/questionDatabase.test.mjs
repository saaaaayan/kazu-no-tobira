import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, publishedBank } from '../server/published-bank.mjs';
import { play } from '../server/play.mjs';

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
