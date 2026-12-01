import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('closing authenticated player selection resumes the previous player and never signs out',()=>{
 const s=read('account/screen.mjs');
 const code=s.slice(s.indexOf('function closeEmbeddedDialog()'),s.indexOf('if(embeddedDialog){',s.indexOf('function closeEmbeddedDialog()')));
 const players=[{id:'first'},{id:'second'}];
 const calls=[];
 const ctx={embeddedDialog:true,busy:false,progressPending:false,currentAccount:{players},lastPlayerId:'second',learnerSignedIn:()=>true,run:fn=>fn(),launchPlayer:p=>calls.push(p.id),notice:{focus(){},textContent:''},logoutLearner:()=>calls.push('logout'),show:()=>calls.push('login'),notifyDialog:()=>{}};
 const close=runInNewContext(code+';closeEmbeddedDialog',ctx);
 close();assert.deepEqual(calls,['second']);
 ctx.lastPlayerId=null;close();assert.deepEqual(calls,['second']);assert.match(ctx.notice.textContent,/プレイヤー/);
 ctx.progressPending=true;ctx.lastPlayerId='first';close();assert.deepEqual(calls,['second']);
 assert.match(s,/lastPlayerId=verified.id/);
 assert.match(s,/\[data-logout\],#cancel-recovery/);
 assert.match(s,/message.action==='players'\)\{\s*if\(!busy&&!progressPending&&currentAccount&&!byId\('adventure'\).inert\)void run\(\(\)=>showAccount\(currentAccount,false\)\)/);
});
test('title switches directly when signed in; guest retains its panel',()=>{
 const s=read('src/components/AdventureHome.tsx');
 assert.match(s,/function selectPlayers\(\)\{\s*if\(signedIn\)\{[\s\S]*?action:'players'[\s\S]*?return;\s*\}\s*togglePanel\('players'\)/);
 assert.match(s,/onPress=\{selectPlayers\}/);
});
