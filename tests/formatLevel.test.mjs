import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { canAsk, canDraw } from '../src/domain/formatLevel.ts';
import { writeDevDrafts } from '../scripts/dev-draft-banks.mjs';
import { preschoolBanks } from '../scripts/preschool-banks.mjs';
import { localDrafts } from '../scripts/drafts-dir.mjs';

// The drafts are private (C76). Without them (GitHub's builds), the tests that read them are skipped.
const drafts = localDrafts();
const skip = !drafts && 'no question drafts on this PC';

test('every question there is now can be asked by this build', { skip }, () => {
  const temp = mkdtempSync(join(tmpdir(), 'format-level-'));
  try {
    writeDevDrafts(drafts, temp);
    const banks = readdirSync(join(temp, 'dev-drafts')).filter(name => /\.json$/.test(name))
      .map(name => JSON.parse(readFileSync(join(temp, 'dev-drafts', name), 'utf8')));
    const questions = [...banks, ...preschoolBanks()].flatMap(bank => bank.questions ?? []);
    assert.ok(questions.length > 1000);
    assert.deepEqual(questions.filter(q => !canAsk(q) || !canDraw(q.solutionFigure)).map(q => q.id), []);
  } finally { rmSync(temp, { recursive: true, force: true }); }
});

test('a part this build does not have is not drawn', () => {
  assert.equal(canDraw({ kind: 'sortCards' }), false);
  assert.equal(canDraw({ kind: 'countingBoard', rows: [{ tokens: ['whale'] }] }), false);
  assert.equal(canDraw({ kind: 'plateCount', token: 'toString', count: 1 }), false);
  assert.equal(canDraw({ kind: 'devFigure', judge: 'order' }), false);
  assert.equal(canAsk({ type: 'order' }), false);
  assert.equal(canAsk({ type: 'choice' }), true);
});
