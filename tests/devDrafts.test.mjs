import assert from 'node:assert/strict';
import test from 'node:test';
import { convertDraft } from '../scripts/dev-draft-banks.mjs';
import { devDraftOrder, devDraftTitle, hasDevDraftRound } from '../src/domain/devDrafts.ts';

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
  assert.equal(devDraftTitle('e2', 'normal', 0, true), '100を こえる 数');
  assert.equal(hasDevDraftRound('e2', 'normal', 49, true), true);
  assert.equal(hasDevDraftRound('e2', 'extra', 50, true), false);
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

test('choice questions come before number input, easy to hard inside each', () => {
  const q = (id, type, difficulty) => ({ id, type, difficulty });
  const ordered = devDraftOrder([q('n2', 'number', 2), q('c2', 'choice', 2), q('n1', 'number', 1), q('c1', 'choice', 1)]);
  assert.deepEqual(ordered.map(item => item.id), ['c1', 'c2', 'n1', 'n2']);
});
