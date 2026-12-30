import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { writeDevDrafts } from '../scripts/dev-draft-banks.mjs';

test('the questions in content/drafts convert and every web build uses them', () => {
  const target = mkdtempSync(join(tmpdir(), 'kazu-drafts-'));
  try {
    assert.equal(writeDevDrafts(resolve('content/drafts'), target), 2400);
  } finally { rmSync(target, { recursive: true, force: true }); }
  assert.match(readFileSync('scripts/export-ui-preview.mjs', 'utf8'), /const draftsDir=pages \? resolve\('content\/drafts'\) : undefined;/);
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
