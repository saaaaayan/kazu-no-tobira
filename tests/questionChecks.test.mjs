import test from 'node:test';
import assert from 'node:assert/strict';
import { checkState, environmentOf, fingerprint, fixReport } from '../src/domain/questionChecks.ts';
import { validateCheck } from '../server/question-checks.mjs';

const check = { questionId: 'q1', stageId: 'e1.n01', fingerprint: fingerprint({ a: 1 }), result: 'fix', comment: '図が\n小さい', updatedAt: '' };

test('a changed question asks for another look', () => {
  assert.equal(checkState(undefined, fingerprint({ a: 1 })), 'unchecked');
  assert.equal(checkState(check, fingerprint({ a: 1 })), 'fix');
  assert.equal(checkState(check, fingerprint({ a: 2 })), 'changed');
});

test('the fix report lists only the questions to fix', () => {
  assert.equal(fixReport([check, { ...check, questionId: 'q2', result: 'ok' }]), '- q1（e1.n01）：図が 小さい');
});

test('a fix needs a comment and only known results are stored', () => {
  assert.throws(() => validateCheck({ ...check, comment: ' ' }), /コメント/);
  assert.throws(() => validateCheck({ ...check, result: 'ready' }), /確認内容/);
  assert.equal(validateCheck({ ...check, result: 'ok', comment: '' }).result, 'ok');
});

test('each environment names itself', () => {
  assert.equal(environmentOf('dev-game.kazu-no-tobira.com').id, 'dev');
  assert.equal(environmentOf('test-game.kazu-no-tobira.com').id, 'test');
  assert.equal(environmentOf('game.kazu-no-tobira.com').id, 'prod');
});
