import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildLearnerAccount} from '../scripts/build-learner-account.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('signed-in adventure uses full viewport instead of the legacy 1100px account cap',()=>{
 const css=read('account/account.css');
 assert.doesNotMatch(css,/main:has\(#adventure/);
 const main=css.match(/body\.in-adventure main\{([^}]+)\}/)?.[1]??'';
 for(const rule of ['width:100%','max-width:none','margin:0','height:100dvh','flex-direction:column'])assert.ok(main.split(';').includes(rule),rule);
 assert.match(css,/body\.in-adventure #adventure:not\(\[hidden\]\)\{display:flex;flex-direction:column;flex:1;min-height:0;width:100%\}/);
 assert.match(css,/body\.in-adventure #adventure-frame\{position:relative;display:flex;flex:1;min-height:0;width:100%\}/);
 assert.match(css,/body\.in-adventure #adventure-frame iframe\{position:absolute;inset:0;width:100%;height:100%;min-width:0;min-height:0\}/);
 assert.match(css,/body\.in-adventure \.account-intro,body\.in-adventure footer\{display:none\}/);
 assert.match(read('src/domain/learnerAccountDialog.ts'),/borderRadius:'0',margin:'0',position:'fixed',inset:'0'/);
});
test('account notice has a class hidden only during the adventure in both test modes',()=>{
 const root=mkdtempSync(join(tmpdir(),'kazu-adventure-width-'));
 try{
  buildLearnerAccount(join(root,'free'),{enabled:true,registrationTest:true});
  buildLearnerAccount(join(root,'invite'),{enabled:true,inviteOnly:true});
  for(const mode of ['free','invite'])assert.match(readFileSync(join(root,mode,'account/index.html'),'utf8'),/<p class="account-intro">/);
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('embedded signed-in game has no duplicate account toolbar or footer consuming viewport',()=>{
 const css=read('account/account.css'),html=read('account/index.html'),home=read('src/components/AdventureHome.tsx');
 assert.match(css,/body\.in-dialog\.in-adventure \.adventure-toolbar,body\.in-dialog\.in-adventure \.adventure-note\{display:none\}/);
 assert.match(html,/id="back-to-players"/);
 assert.match(html,/<section id="players" hidden>[\s\S]*?<button data-logout>ログアウト<\/button>/);
 assert.match(home,/onPress=\{selectPlayers\}/);
 assert.match(home,/action:'players'/);
});
