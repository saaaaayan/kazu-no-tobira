import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('no screen offers to take a deleted player back, and the confirmation says so',()=>{
  const html=read('account/index.html'),screen=read('account/screen.mjs');
  assert.match(html.slice(html.indexOf('id="delete-player"'),html.indexOf('id="delete-player-form"')),/削除すると、元に戻せません。/);
  assert.ok(!screen.includes('restoreLearnerPlayer')&&!screen.includes('parent-player-restore'));
  assert.ok(!read('src/domain/learnerAccount.web.ts').includes('restore-player'));
  assert.ok(!read('supabase/functions/learner-account/index.mjs').includes('restore-player'));
});
