import test from 'node:test';
import assert from 'node:assert/strict';
import { bundles, isApproved, pickSample, reviewStatus } from '../src/domain/approvals.ts';
import { validateApproval } from '../server/question-approvals.mjs';
import { fingerprint } from '../src/domain/questionChecks.ts';
import { versionOf } from '../scripts/dev-draft-banks.mjs';

const review = (company, role, result = 'pass', version = 'v1') => ({ id: 'q', version, ai: company === 'C' ? 'Codex' : company, company, role, result });
const file = (reviews, responses = []) => ({ schema: 1, reviews, responses });
const three = [review('A', 'author'), review('B', 'independent'), review('C', 'independent')];

test('a question passes only with the author and two other companies, on this version', () => {
  assert.equal(reviewStatus('q', 'v1', file(three)), 'passed');
  assert.equal(reviewStatus('q', 'v2', file(three)), 'unreviewed');
  assert.equal(reviewStatus('q', 'v1', file(three.slice(0, 2))), 'unreviewed');
  assert.equal(reviewStatus('q', 'v1', file([review('A', 'author'), review('A', 'independent'), review('B', 'independent')])), 'unreviewed');
  assert.equal(reviewStatus('q', 'v1', file([...three, review('D', 'independent', 'fail')])), 'failed');
  assert.equal(reviewStatus('q', 'v1', file(three, [{ id: 'q', action: 'dropped' }])), 'dropped');
});

test('Codex reviews once: a fixed version passes when two others pass it and saw the Codex points fixed', () => {
  const fixed = rows => file([review('C', 'independent', 'fail'), ...rows]);
  const author = review('A', 'author', 'pass', 'v2'), other = review('B', 'independent', 'pass', 'v2');
  const checked = row => ({ ...row, codexChecked: 'v1' });
  assert.equal(reviewStatus('q', 'v2', fixed([checked(author), checked(other)])), 'passed');
  assert.equal(reviewStatus('q', 'v2', fixed([author, checked(other)])), 'unreviewed');
  assert.equal(reviewStatus('q', 'v2', fixed([checked(author), other])), 'unreviewed');
  assert.equal(reviewStatus('q', 'v2', fixed([checked(author)])), 'unreviewed');
  assert.equal(reviewStatus('q', 'v1', fixed([checked(author), checked(other)])), 'failed');
  assert.equal(reviewStatus('q', 'v2', file([review('C', 'independent'), author, other])), 'passed');
  assert.equal(reviewStatus('q', 'v2', file([author, other])), 'unreviewed');
});

const question = { id: 'q', review: 'a'.repeat(64), screen: 'b'.repeat(64) };
const record = { id: '00000000-0000-4000-8000-000000000000', trial: false, gradeId: 'e1', label: '冒険 01〜05',
  items: [question], excluded: [], sample: [{ id: 'other', result: 'ok' }], seconds: 100 };

test('an approval covers only the same two versions, and a trial covers nothing', () => {
  assert.equal(isApproved(question, [record]), true);
  assert.equal(isApproved({ ...question, screen: 'c'.repeat(64) }, [record]), false);
  assert.equal(isApproved({ ...question, review: 'c'.repeat(64) }, [record]), false);
  assert.equal(isApproved(question, [{ ...record, trial: true }]), false);
});

test('the server refuses a record that approves an excluded or faulty question', () => {
  assert.equal(validateApproval(record).items.length, 1);
  assert.throws(() => validateApproval({ ...record, excluded: [{ id: 'q', reason: 'owner' }] }));
  assert.throws(() => validateApproval({ ...record, sample: [{ id: 'q', result: 'fix' }] }));
  assert.throws(() => validateApproval({ ...record, sample: [] }));
  assert.throws(() => validateApproval({ ...record, items: [{ ...question, review: 'short' }] }));
});

test('one in ten is picked across the stages, pictured and not', () => {
  const list = Array.from({ length: 100 }, (_, i) => ({ id: 'q' + i, stageId: 's' + Math.floor(i / 20), figure: i % 2 === 0 }));
  const picked = pickSample(list);
  assert.equal(picked.length, 10);
  assert.equal(new Set(picked.map(item => item.id)).size, 10);
  assert.equal(new Set(picked.map(item => item.stageId)).size, 5);
  assert.equal(picked.filter(item => item.figure).length, 5);
  assert.equal(bundles(Array.from({ length: 50 }, (_, i) => i), () => 20).length, 10);
});

test('version marks ignore the shape mark, and do not change the check fingerprint', () => {
  assert.equal(versionOf({ id: 'q', a: 1 }), versionOf({ a: 1, id: 'q', pattern: 'p' }));
  assert.notEqual(versionOf({ id: 'q', a: 1 }), versionOf({ id: 'q', a: 2 }));
  assert.equal(versionOf({ id: 'q', difficulty: 1 }), versionOf({ id: 'q', difficulty: 6 }));
  assert.equal(fingerprint({ difficulty: 1, reviewVersion: 'x' }), fingerprint({ difficulty: 6, reviewVersion: 'y' }));
  assert.notEqual(fingerprint({ difficulty: 1 }), fingerprint({ difficulty: 2 }));
  assert.equal(fingerprint({ a: 1 }), fingerprint({ a: 1, reviewVersion: 'x', screenVersion: 'y' }));
});
