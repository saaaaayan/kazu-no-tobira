import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('admin is available only through its own entry, not a public home button',()=>{
  assert.doesNotMatch(read('../src/FullAdventure.tsx'),/label="管理者ログイン"/);
  assert.match(read('../index.ts'),/pathname === '\/kazu-no-tobira\/admin'/);
  assert.match(read('../scripts/pages-admin-entry.mjs'),/admin\/index\.html/);
});
