import assert from 'node:assert/strict';
import test from 'node:test';
import { plainArithmetic } from '../src/domain/plainArithmetic.ts';

test('whole-number arithmetic uses the app font with even spacing', () => {
  assert.equal(plainArithmetic('4+4=8'), '4 ＋ 4 ＝ 8');
  assert.equal(plainArithmetic('10−3＝7'), '10 − 3 ＝ 7');
  assert.equal(plainArithmetic('3\\times 2'), '3 × 2');
  assert.equal(plainArithmetic('−2＝', true), '− 2 ＝');
});

test('other mathematics keeps its typesetting', () => {
  for (const value of ['-3+5', '2×-3', '1/2', 'x+1=2', '\\frac{1}{2}', '2^3', '3.5', '=']) {
    assert.equal(plainArithmetic(value), undefined, value);
  }
});
