import test from 'node:test';
import assert from 'node:assert/strict';
import { checkState, environmentOf, fingerprint, fixReport, historyLine, contentState, screenState, stageOf } from '../src/domain/questionChecks.ts';
import { createQuestionChecks, siteOf, validateCheck } from '../server/question-checks.mjs';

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

test('each save adds to the history with the site it was written on', async () => {
  assert.equal(siteOf('https://dev-game.kazu-no-tobira.com'), 'dev');
  assert.equal(siteOf('https://test-game.kazu-no-tobira.com'), 'test');
  assert.equal(siteOf(undefined), 'prod');
  const sent = [];
  const store = createQuestionChecks({ query: async (sql, values) => { sent.push({ sql, values }); return { rows: [check] }; } }, 'test');
  await store.saveCheck(check, 'owner');
  assert.match(sent[0].sql, /insert into question_catalog\.question_check_log/);
  assert.equal(sent[0].values[6], 'test');
});

test('a history line names the site and says when the question has changed since', () => {
  const record = { result: 'fix', comment: '図が小さい', fingerprint: 'old', environment: 'prod', recordedAt: '2026-12-30T00:00:00Z' };
  assert.match(historyLine(record, 'new'), /^本番　12\/30 09:00　要修正　（直す前の問題）　図が小さい$/);
  assert.match(historyLine({ ...record, environment: '' }, 'old'), /^場所の記録なし/);
});

test('the stage comes from the records, and content and screen are judged apart', () => {
  const none = { id: 'q', machine: false, published: false, approved: false, contentCount: 0, contentCompanies: 0,
    contentFail: false, screenPass: false, screenFail: false };
  assert.equal(stageOf(none).number, 3);
  assert.equal(stageOf({ ...none, published: true }).number, 5);
  assert.equal(stageOf({ ...none, published: true, contentCount: 1, contentCompanies: 1 }).label, '審査中');
  assert.equal(stageOf({ ...none, contentCount: 2, contentCompanies: 2 }).label, '承認待ち');
  assert.equal(stageOf({ ...none, contentCount: 2, contentCompanies: 2, approved: true }).label, '承認済み');
  assert.equal(stageOf({ ...none, contentCount: 2, contentCompanies: 2, screenFail: true }).label, '直し中');
  assert.deepEqual([contentState(undefined), contentState({ ...none, contentCount: 1, contentCompanies: 1 }),
    contentState({ ...none, contentFail: true }), contentState({ ...none, contentCompanies: 2 })], ['none', 'reviewing', 'fail', 'pass']);
  assert.deepEqual([screenState(none, 'unchecked'), screenState({ ...none, screenPass: true }, 'unchecked'),
    screenState({ ...none, screenFail: true }, 'ok'), screenState(none, 'changed')], ['unchecked', 'ok', 'fix', 'changed']);
});

test('review results become rows against a version', async () => {
  const { reviewRows, importSql } = await import('../scripts/question-review-import.mjs');
  const [row] = reviewRows({ ai: 'Claude', model: 'm', reviews: [{ id: 'q1', result: 'pass', screen: false }] },
    { q1: 'mark' }, 'b01', '2026-12-30T00:00:00Z');
  assert.deepEqual([row.company, row.role, row.kind, row.mark, row.task], ['Anthropic', 'independent', 'content', 'mark', 'b01']);
  assert.throws(() => reviewRows({ ai: 'Codex', reviews: [{ id: 'q1', result: 'fail' }] }, { q1: 'mark' }, 'b01', ''), /q1/);
  assert.match(importSql([row], { dryRun: true }), /DRY RUN OK/);
  assert.doesNotMatch(importSql([row]), /DRY RUN/);
});
