import assert from 'node:assert/strict';
import test from 'node:test';
import { convertDraft } from '../scripts/dev-draft-banks.mjs';
import { devDraftOrder, devDraftTitle, hasDevDraftRound, pickDevDraftRound } from '../src/domain/devDrafts.ts';

const question = { id: 'd:1', type: 'choice', prompt: 'えらんでね', question: 'どれ？', answer: '2', choices: ['1', '2'],
  explanation: '2です。', hints: ['a', 'b', 'c'], steps: [], mistakes: [], difficulty: 1 };
const draft = extra => ({ stageId: 'toc.e1.n01', unit: '1〜5の かず', questions: [{ ...question, ...extra }] });

test('a missing figure is announced, not hidden', () => {
  const [result] = convertDraft(draft({ diagram: { kind: 'proposed' } }), 1).questions;
  assert.equal(result.diagram, undefined);
  assert.match(result.prompt, /図は まだ ありません/);
});

test('a draft that cannot be answered stops the build', () => {
  assert.throws(() => convertDraft(draft({ answer: '3' }), 1), /cannot be shown/);
  assert.throws(() => convertDraft(draft({}), 2), /Unexpected draft/);
});

test('titles cover the 50 adventure pins, drafts all fifty, and only in DEV', () => {
  assert.equal(devDraftTitle('e1', 'normal', 0, true), '1〜5の かず');
  assert.equal(devDraftTitle('e1', 'normal', 49, true), 'えや ずから くらべて よみとる');
  assert.equal(devDraftTitle('e1', 'normal', 50, true), undefined);
  assert.equal(hasDevDraftRound('e1', 'normal', 49, true), true);
  assert.equal(hasDevDraftRound('e1', 'normal', 50, true), false);
  assert.equal(devDraftTitle('e2', 'normal', 0, true), '100を こえる ｜数《かず》');
  assert.equal(hasDevDraftRound('e2', 'normal', 49, true), true);
  assert.equal(hasDevDraftRound('e2', 'extra', 69, true), true);
  assert.equal(hasDevDraftRound('e2', 'secret', 74, true), true);
  assert.equal(devDraftTitle('e2', 'secret', 72, true), '100｜時間《じかん》 たつと');
  assert.equal(devDraftTitle('e2', 'normal', 0), undefined);
  assert.equal(devDraftTitle('e3', 'normal', 0, true), undefined);
  assert.equal(devDraftTitle('e1', 'normal', 0), undefined);
});

test('a figure with data is drawn without writing the hidden number', () => {
  const [result] = convertDraft(draft({ diagram: { kind: 'proposed', proposedKind: 'numberLineStep5', start: 0, end: 25, step: 5, hidden: 15 } }), 1).questions;
  assert.equal(result.diagram.kind, 'devFigure');
  assert.doesNotMatch(result.prompt, /図は まだ/);
  assert.match(result.diagram.svg, />？</);
  assert.doesNotMatch(result.diagram.svg, />15</);
});

test('the twenty trial-road pins and the five legend pins load drafts only on a DEV export', () => {
  assert.equal(hasDevDraftRound('e1', 'extra', 50, true), true);
  assert.equal(hasDevDraftRound('e1', 'extra', 69, true), true);
  assert.equal(hasDevDraftRound('e1', 'secret', 70, true), true);
  assert.equal(hasDevDraftRound('e1', 'secret', 75, true), false);
  assert.equal(hasDevDraftRound('e1', 'extra', 50), false);
  assert.equal(devDraftTitle('e1', 'extra', 69, true), 'とけいと えグラフ');
});

test('a round goes easy to hard, worded before bare sums, choice before number', () => {
  const q = (id, type, difficulty, question = 'りんごは なんこ？') => ({ id, type, difficulty, question });
  const ordered = devDraftOrder([q('hard', 'choice', 2), q('sum', 'choice', 1, '3＋4は いくつですか？'),
    q('typed', 'number', 1), q('picked', 'choice', 1)]);
  assert.deepEqual(ordered.map(item => item.id), ['picked', 'typed', 'sum', 'hard']);
});

test('a round holds ten or five questions with at most three or two of one shape', () => {
  const bank = Array.from({ length: 20 }, (_, i) => ({ id: 'q' + i, type: 'number', difficulty: 1, question: 'りんご', pattern: 'p' + i % 5 }));
  for (const [size, cap] of [[10, 3], [5, 2]]) for (let k = 0; k < 50; k++) {
    const round = pickDevDraftRound(bank, size);
    assert.equal(round.length, size);
    assert.equal(new Set(round.map(item => item.id)).size, size);
    for (let p = 0; p < 5; p++) assert.ok(round.filter(item => item.pattern === 'p' + p).length <= cap);
  }
  // Too few shapes to keep the cap: the round is still full.
  assert.equal(pickDevDraftRound(bank.map(item => ({ ...item, pattern: 'one' })), 10).length, 10);
});

