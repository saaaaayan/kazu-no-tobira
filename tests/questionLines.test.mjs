import test from 'node:test';
import assert from 'node:assert/strict';
import { isFormulaLine, questionLines } from '../src/domain/questionLines.ts';

test('a formula and the question that follows it go on separate lines', () => {
  assert.deepEqual(questionLines('□＋□＋□＝□＋8　□は？（おなじ かず）'), ['□＋□＋□＝□＋8', '□は？（おなじ かず）']);
});
test('a sentence that goes on from a formula is not split', () => {
  for (const value of ['2＋6＝8 の しきに あう おはなしは どれですか？', '9 − 4 ＝ ？', 'あめが 3こ あります。'])
    assert.deepEqual(questionLines(value), [value]);
});
test('a formula line is told from a sentence', () => {
  assert.equal(isFormulaLine('□＋□＋□＝□＋8'), true);
  assert.equal(isFormulaLine('9 − 4 ＝ ？'), true);
  assert.equal(isFormulaLine('□は？'), false);
});
