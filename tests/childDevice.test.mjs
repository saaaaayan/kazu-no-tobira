import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('a child device hides the guardian screens and logout, and is left by holding the title',()=>{
  const screen=read('account/screen.mjs'),css=read('account/account.css'),home=read('src/components/AdventureHome.tsx');
  assert.match(screen,/if\(kid&&currentAccount&&learnerSignedIn\(\)&&\['parent-auth','parent-menu',[^\]]*'confirm-players','player'\]\.includes\(id\)\)id='players';/);
  assert.match(css,/body\.kid-device \[data-logout\],body\.kid-device #open-parent-from-players\{display:none!important\}/);
  assert.match(screen,/setTimeout\(action,3000\)/);
  assert.match(screen,/if\(event\.button!==0\)return;/);
  assert.match(home,/signedIn && kidDevice===false && <View style=\{styles\.accountActions\}>/);
  assert.match(home,/delayLongPress=\{3000\} onLongPress=\{openKidExit\}/);
});
