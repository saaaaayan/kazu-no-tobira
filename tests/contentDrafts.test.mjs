import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { writeDevDrafts } from '../scripts/dev-draft-banks.mjs';
import { localDrafts } from '../scripts/drafts-dir.mjs';

// The drafts are private (C76). Without them (GitHub's builds), the tests that read them are skipped.
const drafts = localDrafts();
const skip = !drafts && 'no question drafts on this PC';

test('the private question drafts convert and every web build uses them', { skip }, () => {
  const target = mkdtempSync(join(tmpdir(), 'kazu-drafts-'));
  try {
    assert.equal(writeDevDrafts(drafts, target), 2482);
  } finally { rmSync(target, { recursive: true, force: true }); }
});

test('the question drafts are not in this public repository', () => {
  assert.equal(existsSync('content/drafts'), false, 'put drafts in the private repository (content/question-source.json)');
  assert.equal(existsSync('content/figures'), false, 'put figures in the private repository (content/question-source.json)');
});

test('the web build puts no draft question on the site', () => {
  const exporter = readFileSync('scripts/export-ui-preview.mjs', 'utf8');
  assert.doesNotMatch(exporter, /writeDevDrafts|content\/drafts'/);
  assert.match(exporter, /EXPO_PUBLIC_KAZU_DEV_DRAFTS:pages\?'1':'0'/);
});

test('production plays through the question database like the other web sites', () => {
  const exporter = readFileSync('scripts/export-ui-preview.mjs', 'utf8');
  assert.match(exporter, /^const questionDatabase=pages;\r?$/m);
});

test('a Codex judgement is read, and a broken one is refused', async () => {
  const { severityRows, severitySql } = await import('../scripts/question-severity-import.mjs');
  const item = { id: 'draft:toc.e1.n01:001', version: 'a'.repeat(64), severe: false };
  const rows = severityRows({ judgedBy: 'K40', items: [item] }, '2026-12-30T00:00:00Z');
  assert.equal(rows[0].severe, false);
  assert.match(severitySql(rows, { dryRun: true }), /DRY RUN OK/);
  assert.throws(() => severityRows({ judgedBy: 'K40', items: [{ ...item, severe: 'no' }] }, ''));
});

test('the round written once for a whole result file is kept', async () => {
  const { reviewRows } = await import('../scripts/question-review-import.mjs');
  const [row] = reviewRows({ ai: 'Claude', round: 2, reviews: [{ id: 'q', version: 'm', result: 'pass' }] }, {}, 't', 'now');
  assert.equal(row.round, 2);
});
