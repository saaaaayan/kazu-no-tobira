import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writePagesAdminEntry } from '../scripts/pages-admin-entry.mjs';

test('public game is indexable while admin remains excluded and CSP is preserved', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kazu-seo-'));
  try {
    writeFileSync(join(dir, 'index.html'), '<html><head><title>数のトビラ</title></head><body></body></html>');
    writePagesAdminEntry(dir);
    const game = readFileSync(join(dir, 'index.html'), 'utf8');
    const admin = readFileSync(join(dir, 'admin/index.html'), 'utf8');
    assert.match(game, /name="robots" content="index,follow"/);
    assert.doesNotMatch(game, /noindex/);
    assert.ok(game.includes('https://saaaaayan.github.io/kazu-no-tobira/'));
    assert.match(game, /name="description"/);
    assert.match(admin, /name="robots" content="noindex,nofollow"/);
    assert.doesNotMatch(admin, /rel="canonical"/);
    assert.ok(game.includes("connect-src 'self';"));
    assert.ok(admin.includes('/functions/v1/question-admin/'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
