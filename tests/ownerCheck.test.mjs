import test from 'node:test';
import assert from 'node:assert/strict';
import { planOwnerCheck, kindOf, PREFIX } from '../server/owner-check.mjs';

const row = (id, question, more) => ({ id, stageId: 'toc.e1.n01', type: 'number', figure: null, question, review: 'r' + id, screen: 's' + id, passed: true, ...more });
const mark = item => ({ id: item.id, review: item.review, screen: item.screen });
const decision = (rows, id, result) => ({ label: PREFIX + kindOf(rows[0]), items: result === 'ok' ? rows.filter(r => r.passed).map(mark) : [],
  sample: [{ ...mark(rows.find(r => r.id === id)), result }] });

test('the owner check shows one representative of a kind and approves the rest with it', () => {
  const rows = [row('a', '1と2で？'), row('b', '123と456で いくつに なりますか？'), row('c', 'まだ', { passed: false })];
  const first = planOwnerCheck(rows, []);
  assert.deepEqual([first.queue.length, first.next.id], [1, 'b']);
  const ok = planOwnerCheck(rows, [decision(rows, 'b', 'ok')]);
  assert.deepEqual([ok.queue.length, ok.approved], [0, 2]);
  // A question that passes later is approved with its kind; a changed one is asked again.
  const added = planOwnerCheck([...rows.slice(0, 2), row('c', 'まだ')], [decision(rows, 'b', 'ok')]);
  assert.deepEqual([added.queue.length, added.approved], [0, 3]);
  const changed = planOwnerCheck([{ ...rows[0], review: 'new' }, rows[1]], [decision(rows, 'b', 'ok')]);
  assert.deepEqual([changed.queue.length, changed.next.id, changed.approved], [1, 'a', 0]);
});

test('a question sent back holds its kind until it changes, then another one is shown', () => {
  const rows = [row('a', '1と2で？'), row('b', '123と456で いくつに なりますか？')];
  const held = planOwnerCheck(rows, [decision(rows, 'b', 'fix')]);
  assert.deepEqual([held.queue.length, held.held, held.approved], [0, 1, 0]);
  const fixed = planOwnerCheck([rows[0], { ...rows[1], screen: 'new' }], [decision(rows, 'b', 'fix')]);
  assert.deepEqual([fixed.next.id, fixed.held], ['a', 0]);
});
