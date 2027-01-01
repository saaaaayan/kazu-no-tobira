import assert from 'node:assert/strict';
import test from 'node:test';
import { followsSquare, plainArithmetic, plainLine, signBesideFigure } from '../src/domain/plainArithmetic.ts';
import { displayMathParts } from '../src/domain/mathDisplayParts.ts';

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

test('a formula after an empty square and a space is still plain arithmetic', () => {
  const parts = displayMathParts('□ − 4 ＝ 6。');
  const index = parts.findIndex(part => part.kind === 'math');
  assert.equal(followsSquare(parts, index), true);
  assert.equal(plainArithmetic(parts[index].latex, followsSquare(parts, index)), '− 4 ＝ 6');
});

test('prose with plain arithmetic stays one wrapping line', () => {
  assert.equal(plainLine(displayMathParts('8+5 を けいさんします。')), '8 ＋ 5 を けいさんします。');
  assert.equal(plainLine(displayMathParts('□ − 4 ＝ 6')), undefined);
  assert.equal(plainLine(displayMathParts('1/2 は どれ')), undefined);
});

test('shapes used as unknowns are drawn at one size, with plain signs between them', () => {
  const value = '●＋▲＝ 10　●−▲＝ 4　● は？';
  const parts = displayMathParts(value);
  assert.equal(parts.map(part => part.text).join(''), value);
  assert.deepEqual(parts.filter(part => part.kind === 'shape').map(part => part.text), ['●', '▲', '●', '▲', '●']);
  // Every formula between the shapes is shown in the app's font.
  parts.forEach((part, index) => {
    if (part.kind === 'math') assert.ok(signBesideFigure(parts, index) ?? plainArithmetic(part.latex, followsSquare(parts, index)), part.text);
  });
  assert.equal(plainLine(parts), undefined);
});

test('a minus after a bracket or a number is a subtraction in the app font', async () => {
  const { plainLine } = await import('../src/domain/plainArithmetic.ts');
  const { displayMathParts } = await import('../src/domain/mathDisplayParts.ts');
  assert.equal(plainLine(displayMathParts('（7 × 4） − 7'))?.includes('−'), true);
});
