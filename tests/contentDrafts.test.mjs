import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { writeDevDrafts } from '../scripts/dev-draft-banks.mjs';

test('the questions in content/drafts convert and every web build uses them', () => {
  const target = mkdtempSync(join(tmpdir(), 'kazu-drafts-'));
  try {
    assert.equal(writeDevDrafts(resolve('content/drafts'), target), 2410);
  } finally { rmSync(target, { recursive: true, force: true }); }
  assert.match(readFileSync('scripts/export-ui-preview.mjs', 'utf8'), /const draftsDir=pages \? resolve\('content\/drafts'\) : undefined;/);
});

test('production plays through the question database like the other web sites', () => {
  const exporter = readFileSync('scripts/export-ui-preview.mjs', 'utf8');
  assert.match(exporter, /^const questionDatabase=pages;\r?$/m);
});
