import test from 'node:test';
import assert from 'node:assert/strict';
import { formulaSegments, hasFormula, isFormulaLine, isLeadLine, questionLines } from '../src/domain/questionLines.ts';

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

test('an expression is found wherever it stands', () => {
  const found = value => formulaSegments(value).filter(part => part.formula).map(part => part.text);
  assert.deepEqual(found('「10−3」の こたえと、「9−6」の こたえ'), ['10−3', '9−6']);
  assert.deepEqual(found('38 ＋ 26 ＝ 64 です'), ['38 ＋ 26 ＝ 64']);
  assert.equal(hasFormula('りんごが 3こ あります。ぜんぶで なんこ？'), false);
  assert.equal(isLeadLine('6 ＋ 3 ＝ ？'), true);
  assert.deepEqual(questionLines('2 × □ ＝ 14。□に はいる 数は？'), ['2 × □ ＝ 14', '□に はいる 数は？']);
});

test('fractions and kana for unknown numbers are expressions too', () => {
  const found = value => formulaSegments(value).filter(part => part.formula).map(part => part.text);
  assert.deepEqual(found('テープの 1/4 は 5cm です'), ['1/4']);
  assert.deepEqual(found('ひっ算 7ア − 28 ＝ イ5 で'), ['7ア − 28 ＝ イ5']);
  assert.deepEqual(found('あ×い＝24、い×う＝18'), ['あ×い＝24', 'い×う＝18']);
});

test('two formulas before the question each have their own line', async () => {
  const { questionLines } = await import('../src/domain/questionLines.ts');
  assert.deepEqual(questionLines('●＋▲＝10　●−▲＝4　● は？'), ['●＋▲＝10', '●−▲＝4', '● は？']);
});
