import test from 'node:test';
import assert from 'node:assert/strict';
import { gradePublished, publishedBank } from '../server/published-bank.mjs';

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

test('judges an answer on the server and then returns the explanation', async () => {
  const ask = answer => gradePublished(fakePool([row]), { question_id: sample.id, version, answer });
  assert.deepEqual((await ask('３'))[1].correct, true);
  const [status, body] = await ask('2');
  assert.equal(status, 200);
  assert.deepEqual([body.correct, body.answer, body.explanation], [false, '3', 'かぞえる']);
});

test('does not give the answer away for an empty, unreadable or outdated submission', async () => {
  for (const [answer, mark, expected] of [['', version, 400], ['x', version, 400], ['3', 'b'.repeat(64), 409]]) {
    const [status, body] = await gradePublished(fakePool([row]), { question_id: sample.id, version: mark, answer });
    assert.equal(status, expected);
    assert.equal(body.answer, undefined);
  }
});

test('sends no field that is not on the list of visible ones', async () => {
  const secret = { payload_text: JSON.stringify({ ...sample, detailedExplanation: 'ひみつ', grading: { accept: ['3'] } }) };
  const [, body] = await publishedBank(fakePool([secret]), 'toc.e1.n01');
  assert.equal(body.questions[0].detailedExplanation, undefined);
  assert.equal(body.questions[0].grading, undefined);
});
