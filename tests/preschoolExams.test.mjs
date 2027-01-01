// C64: the midterm and final of the preschool island (SR-G02, SR-G05, SR-G06, B03 §3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickExam } from '../src/domain/examRound.ts';
import { passed, preparing, roundSize, testGates } from '../src/domain/serverStages.ts';
import { pickPreschoolRound } from '../src/domain/preschoolRound.ts';

test('preschool rounds ask the number of questions of the requirements', () => {
  assert.deepEqual(['n', 't', 's', 'c', 'm', 'f'].map(road => roundSize('preschool', road)), [5, 5, 1, 5, 10, 15]);
  assert.deepEqual([[4, 5], [8, 10], [12, 15]].map(([c, t]) => passed(c, t)), [true, true, true]);
  assert.deepEqual([[3, 5], [7, 10], [11, 15]].map(([c, t]) => passed(c, t)), [false, false, false]);
  assert.equal(preparing('preschool', 't', 10), false);
  assert.equal(preparing('preschool', 't', 11), true);
});

const pool = Array.from({ length: 25 }, (_, stage) => Array.from({ length: 10 }, (_, i) =>
  ({ id: 's' + stage + '-' + i, stage: 'n' + stage, difficulty: i < 3 ? 1 : i < 8 ? 2 : 3 }))).flat();

test('a midterm and a final mix the difficulties, spread over the places, easy first', () => {
  for (const size of [10, 15]) {
    const picked = pickExam(pool, size, Math.random);
    assert.equal(picked.length, size);
    assert.equal(new Set(picked.map(q => q.id)).size, size);
    assert.equal(new Set(picked.map(q => q.stage)).size, size);
    assert.deepEqual(picked.map(q => q.difficulty), picked.map(q => q.difficulty).sort((a, b) => a - b));
    assert.ok(picked.every(q => q.difficulty >= 2));
  }
  // Too few questions of the usable difficulties: no test rather than a short one.
  assert.equal(pickExam(pool.slice(0, 5), 10, Math.random), undefined);
});

test('the midterm holds back the 26th place, and both tests the trials, for those not past them', () => {
  const normals = Array.from({ length: 50 }, (_, i) => 'n' + i), later = ['x', 's'];
  const gates = played => testGates('preschool', normals, later, id => played.includes(id), false);
  assert.deepEqual([gates([]).needsMidterm, gates([]).needsExams], [true, true]);
  // Nothing already opened is taken back (decision 0191).
  assert.deepEqual([gates(['n30']).needsMidterm, gates(['n30']).needsExams], [false, true]);
  assert.deepEqual([gates(['x']).needsMidterm, gates(['x']).needsExams], [false, false]);
  assert.equal(testGates('preschool', normals, later, () => false, true).needsExams, false);
  assert.equal(testGates('e1', normals, later, () => false, false).needsExams, false);
});

test('a short round still shows different digits to trace', () => {
  const bank = Array.from({ length: 10 }, (_, i) => ({ id: 'q' + i, preschoolTrace: 1 + (i % 3), answer: 'x' }));
  const round = pickPreschoolRound(bank, 5);
  assert.equal(round.length, 5);
  assert.equal(new Set(round.map(q => q.preschoolTrace)).size, 3);
});
