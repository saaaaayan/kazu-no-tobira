import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('a child device hides the guardian screens and logout, and is left by holding the title',()=>{
  const screen=read('account/screen.mjs'),css=read('account/account.css'),home=read('src/components/AdventureHome.tsx');
  assert.match(screen,/if\(kid&&currentAccount&&learnerSignedIn\(\)&&\['parent-auth','parent-menu',[^\]]*'confirm-players','player'\]\.includes\(id\)\)id='players';/);
  assert.match(css,/body\.kid-device \[data-logout\],body\.kid-device #open-parent-from-players\{display:none!important\}/);
  assert.match(screen,/setTimeout\(action,3000\)/);
  assert.match(screen,/if\(event\.button!==0\|\|!allowed\(event\.target\)\)return;/);
  // Held anywhere around the title and the player list, never on a control.
  assert.match(screen,/onLongPress\(document\.body,openKidExit,target=>Boolean\(target\?\.closest\)&&!target\.closest\('button,a,input,label,select,textarea,form'\)/);
  // On the entrance screen a modal dialog covers the title picture: it passes the hold on.
  const dialog=read('src/domain/learnerAccountDialog.ts');
  assert.match(dialog,/if\(!titlePanel\|\|event\.button!==0\|\|event\.target!==dialog\)return;/);
  assert.match(dialog,/postMessage\(\{channel,action:'kid-exit'\},origin\),3000\)/);
  assert.match(screen,/event\.data\.action==='kid-exit'\)\{[^}]*openKidExit\(\);/);
  assert.match(home,/signedIn && kidDevice===false && <View style=\{styles\.accountActions\}>/);
  assert.match(home,/delayLongPress=\{3000\} onLongPress=\{openKidExit\}/);
});
