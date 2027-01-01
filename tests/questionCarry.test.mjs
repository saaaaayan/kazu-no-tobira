import test from 'node:test';
import assert from 'node:assert/strict';
import { carrySql } from '../scripts/question-db-carry.mjs';

test('carries only content passes, marked as carried, and never the screen review', () => {
  const sql = carrySql();
  assert.match(sql, /'carry:' \|\| c\.old/);
  assert.match(sql, /carriedFrom/);
  assert.match(sql, /r\.kind = 'content'/);
  assert.doesNotMatch(sql, /'screen'/);
  assert.match(sql, /raise notice/);
});

test('can be limited to named questions and tried without writing', () => {
  const sql = carrySql({ ids: ['draft:toc.e1.n14:011'], dryRun: true });
  assert.match(sql, /q\.id = any\(array\['draft:toc\.e1\.n14:011'\]::text\[\]\)/);
  assert.match(sql, /DRY RUN OK/);
  assert.throws(() => carrySql({ ids: ["x'; drop table y; --"] }));
});
