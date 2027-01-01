// C64: a midterm or final is saved answer by answer and judged only when handed in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { play, testQuestion } from '../server/play.mjs';
import { isBankQuestion } from '../src/domain/questionBank.ts';

const secret = 'A'.repeat(43), learner = '11111111-1111-4111-8111-111111111111';
const attempt = '22222222-2222-4222-8222-222222222222';
const payload = JSON.stringify({ id: 'q', type: 'number', question: 'q', answer: '3', explanation: 'x',
  hint: 'h', hints: ['h'], steps: ['s'], mistakes: [] });
const items = (inputs, status = 'in_progress', stopped = []) => inputs.map((input, seq) =>
  ({ stage_id: 'toc.preschool.m01', status, seq, payload_text: payload, input, suspended: stopped.includes(seq) }));

function fakePool(rows, total = rows.length) {
  const log = [];
  return { log, connect: async () => ({ release() {}, query: async (sql, values) => {
    log.push({ sql, values });
    if (sql.includes('from learning.learners\n')) return { rows: [{ id: learner }] };
    if (sql.includes('left join learning.attempt_drafts')) return { rows };
    if (sql.startsWith('select correct, total from learning.results')) return { rows: [{ correct: 8, total }] };
    return { rows: [] };
  } }) };
}
const wrote = (pool, table) => pool.log.filter(entry => entry.sql.startsWith('insert into learning.' + table));

test('handing in judges every place, counts skipped and untouched as wrong, and records once', async () => {
  const pool = fakePool(items(['3', '3', '3', '3', '3', '3', '3', '3', '2', null]));
  const [status, body] = await play(pool, 'submit', { secret, attempt });
  assert.equal(status, 200);
  assert.deepEqual([body.correct, body.total], [8, 10]);
  assert.deepEqual(body.review.map(item => item.correct), [...Array(8).fill(true), false, false]);
  assert.ok(body.review.every(item => item.answer === '3' && item.explanation === 'x'));
  assert.equal(wrote(pool, 'attempt_answers').length, 10);
  assert.deepEqual(wrote(pool, 'attempt_answers')[9].values.slice(2), ['', false]);
  assert.deepEqual(wrote(pool, 'results')[0].values.slice(2), ['toc.preschool.m01', 8, 10]);

  const again = fakePool(items(['3', '2', null], 'confirmed', [1]).map((row, i) => ({ ...row, is_correct: i === 0 })));
  const [, same] = await play(again, 'submit', { secret, attempt });
  assert.equal(same.correct, 8);
  // A question stopped after the test was handed in changes nothing in what is shown.
  assert.deepEqual(same.review.map(item => item.correct), [true, false, false]);
  assert.equal(wrote(again, 'results').length + wrote(again, 'attempt_answers').length, 0);
});

test('a handed-in test of which only part can still be read is not sent as the whole', async () => {
  assert.equal((await play(fakePool(items(['3', '2'], 'confirmed'), 10), 'submit', { secret, attempt }))[0], 409);
});

test('a stopped question counts as right only while one in five or fewer are stopped', async () => {
  const inputs = Array(10).fill(null);
  const [, body] = await play(fakePool(items(inputs, 'in_progress', [0, 1])), 'submit', { secret, attempt });
  assert.equal(body.correct, 2);
  const [status] = await play(fakePool(items(inputs, 'in_progress', [0, 1, 2])), 'submit', { secret, attempt });
  assert.equal(status, 409);
});

test('an answer is kept without being judged, and one question at a time is refused', async () => {
  const pool = fakePool(items([null, null]));
  const [status, body] = await play(pool, 'save', { secret, attempt, seq: 0, answer: '2', rev: 1, position: 1 });
  assert.equal(status, 200);
  assert.deepEqual(body, { saved: true });
  assert.deepEqual(wrote(pool, 'attempt_drafts')[0].values, [attempt, 0, '2', 1]);
  assert.equal(wrote(pool, 'attempt_answers').length, 0);
  const moved = fakePool(items([null, null]));
  assert.equal((await play(moved, 'save', { secret, attempt, seq: 0, rev: 2, position: 1 }))[0], 200);
  assert.equal(wrote(moved, 'attempt_drafts').length, 0);
  assert.equal((await play(fakePool(items([null], 'confirmed')), 'save',
    { secret, attempt, seq: 0, answer: '2', rev: 3, position: 0 }))[0], 409);
});

test('a test question carries no hint, and the screen still knows it as a bank question', () => {
  const shown = testQuestion({ ...JSON.parse(payload), guidedHints: ['g'], diagram: { kind: 'countingBoard' } });
  assert.deepEqual([shown.hint, shown.hints, shown.guidedHints, shown.answer], ['', [], undefined, '']);
  assert.ok(isBankQuestion(shown));
  assert.deepEqual(shown.diagram, { kind: 'countingBoard' });
});
