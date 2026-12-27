import assert from 'node:assert/strict';
import test from 'node:test';
import { convertDraft } from '../scripts/dev-draft-banks.mjs';
import { devDraftTitle } from '../src/domain/devDrafts.ts';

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

test('draft titles replace only the first ten grade-one pins, and only in DEV', () => {
  assert.equal(devDraftTitle('e1', 'normal', 0, true), '1〜5の かず');
  assert.equal(devDraftTitle('e1', 'normal', 10, true), undefined);
  assert.equal(devDraftTitle('e2', 'normal', 0, true), undefined);
  assert.equal(devDraftTitle('e1', 'normal', 0), undefined);
});
