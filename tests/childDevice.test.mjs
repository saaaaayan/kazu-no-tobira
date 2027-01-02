import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('a child device hides the guardian screens and logout, and is left by holding the title',()=>{
  const screen=read('account/screen.mjs'),css=read('account/account.css'),home=read('src/components/AdventureHome.tsx');
  assert.match(screen,/if\(kid&&currentAccount&&learnerSignedIn\(\)&&\['parent-auth','parent-menu',[^\]]*'confirm-players','player'\]\.includes\(id\)\)id='players';/);
  assert.match(css,/body\.kid-device \[data-logout\],body\.kid-device #open-parent-from-players\{display:none!important\}/);
  assert.match(screen,/onLongPress\(globalThis\.window,openKidExit\)/);
  assert.match(home,/signedIn && kidDevice===false && <View style=\{\[styles\.accountActions,compact&&styles\.phoneAccountActions\]\}>/);
  // The whole title screen of the game, and only while it is showing.
  assert.match(home,/if\(!signedIn\|\|!kidDevice\)return;[\s\S]{0,500}holdAnywhere\(window,/);
  // On the entrance screen a modal dialog covers the title picture: it passes the hold on.
  const dialog=read('src/domain/learnerAccountDialog.ts');
  assert.match(dialog,/if\(!titlePanel\|\|event\.button!==0\|\|event\.target!==dialog\)return;/);
  assert.match(dialog,/postMessage\(\{channel,action:'kid-exit'\},origin\),3000\)/);
  assert.match(screen,/event\.data\.action==='kid-exit'\)\{[^}]*openKidExit\(\);/);
  assert.match(home,/signedIn && kidDevice===false && <View style=\{\[styles\.accountActions,compact&&styles\.phoneAccountActions\]\}>/);
});

import {holdAnywhere} from '../src/domain/holdAnywhere.ts';
test('a three second hold anywhere fires once and does not press what was under it',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const listeners={},target={addEventListener:(type,f)=>{listeners[type]=f;},removeEventListener:type=>{delete listeners[type];}};
  let fired=0,stopped=0;
  const release=holdAnywhere(target,()=>fired++);
  const click=(detail=1)=>listeners.click({detail,preventDefault(){},stopImmediatePropagation(){stopped++;}});
  const down=(over={})=>listeners.pointerdown({isPrimary:true,button:0,clientX:10,clientY:10,...over});
  down();t.mock.timers.tick(2999);listeners.pointerup({});t.mock.timers.tick(10);click();
  assert.deepEqual([fired,stopped],[0,0]); // a short press stays a press
  down();listeners.pointermove({clientX:60,clientY:10});t.mock.timers.tick(3000);assert.equal(fired,0);
  down();listeners.scroll({});t.mock.timers.tick(3000);assert.equal(fired,0);
  down({button:2});t.mock.timers.tick(3000);assert.equal(fired,0);
  down();listeners.pointermove({clientX:15,clientY:12});t.mock.timers.tick(3000);listeners.pointerup({});click();
  assert.deepEqual([fired,stopped],[1,1]);
  click();assert.equal(stopped,1); // only the press that was held is swallowed
  down();t.mock.timers.tick(3000);click(0);assert.equal(stopped,1); // the keyboard is untouched
  release();assert.deepEqual(Object.keys(listeners),[]);
});

test('letting go of the hold presses nothing on the password screen',()=>{
  const screen=read('account/screen.mjs');
  assert.match(screen,/addEventListener\?\.\('pointerdown',\(\)=>\{awaitingPress=false;\},true\)/);
  assert.match(screen,/if\(!awaitingPress\|\|event\.detail===0\)return;event\.preventDefault\(\);event\.stopImmediatePropagation\(\)/);
  assert.match(screen,/awaitingPress=true;show\('kid-exit'\)/);
});
