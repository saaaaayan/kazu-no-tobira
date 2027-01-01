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
  assert.equal(isFormulaLine('6320 □ 5980'), true);
  assert.equal(isFormulaLine('3、8、□'), false);
  // The formula goes on past 「＝ 64」: it is one sentence and is not cut before the ＝.
  assert.deepEqual(questionLines('38 ＋ 26 ＝ 64 です。では、64 − 26 ＝ ？'), ['38 ＋ 26 ＝ 64 です。では、64 − 26 ＝ ？']);
});
