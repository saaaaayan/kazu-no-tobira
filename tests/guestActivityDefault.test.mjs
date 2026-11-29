import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
test('new guests are recorded automatically while explicit opt-out and admin isolation remain',()=>{
  const source=read('../src/domain/guestActivity.web.ts');
  assert.ok(source.includes("localStorage.getItem(consentKey)==='no'?'no':'yes'"));
  assert.ok(source.includes("catch{return 'no';}"));
  assert.ok(source.includes("if(next==='no')localStorage.removeItem(idKey)"));
  assert.ok(source.includes("allowed.current=active&&consent==='yes'"));
  assert.doesNotMatch(source,/['"]unset['"]/);
  const game=read('../src/FullAdventure.tsx');
  assert.match(game,/useGuestActivity\(!review && !__DEV__\)/);
  assert.match(game,/利用状況の記録を停止する/);
  assert.doesNotMatch(game,/利用状況の記録を許可する/);
});
