import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('suppressed outer title cannot restart through scene updates, gestures or visibility callbacks',()=>{
 const code=stripTypeScriptTypes(read('src/domain/gameMusic.ts'),{mode:'strip'}).replace(/\bexport\s+/g,'');
 let starts=0,stops=0;
 class AudioContext{
   state='running';currentTime=0;destination={};
   createGain(){return {connect(){},gain:{setValueAtTime(){},setTargetAtTime(){}}};}
   addEventListener(){}
   createBufferSource(){return {connect(){},start(){starts++;},stop(){stops++;},disconnect(){}};}
 }
 const ctx={window:{AudioContext,localStorage:{getItem:()=>null,setItem(){}}},document:{hidden:false}};
 const m=runInNewContext(code+";cache.set('title',{duration:81});cache.set('world',{duration:32});({setMusicScene,setAccountAudioSuppressed,unlockMusic,refreshMusicVisibility,setMusicEnabled,setMusicVolume})",ctx);
 m.setMusicScene('title');assert.equal(starts,1);
 m.setAccountAudioSuppressed(true);assert.equal(stops,1);
 m.setMusicScene('title');m.unlockMusic();m.refreshMusicVisibility();m.setMusicEnabled(true);m.setMusicVolume(50);
 assert.equal(starts,1);
 m.setMusicScene('world');m.unlockMusic();assert.equal(starts,1);
 m.setAccountAudioSuppressed(false);assert.equal(starts,2);
 m.setAccountAudioSuppressed(false);assert.equal(starts,2);
});
test('all authenticated account screens keep the outer title covered until login',()=>{
 const d=read('src/domain/learnerAccountDialog.ts');
 assert.match(d,/if\(event.data.screen==='login'\)authenticated=false/);
 assert.match(d,/\['adventure','players','player','change-password','restore-login'\].includes\(event.data.screen\)/);
 assert.match(d,/updateLayout\(authenticated,event.data.titleBehind===true,authenticated&&/);
 assert.match(d,/setAccountAudioSuppressed\(ownsAudio\)/);
 assert.match(d,/event.origin!==origin\|\|event.source!==frame.contentWindow/);
});

test('verified player picker hides guest UI but keeps title music until game handoff',()=>{
 const d=read('src/domain/learnerAccountDialog.ts'),screen=read('account/screen.mjs'),app=read('src/FullAdventure.tsx');
 assert.match(d,/html\[data-kazu-account-authenticated\] \[data-testid="title-account-entry"\]/);
 assert.match(d,/html\[data-kazu-account-authenticated\] \[data-testid="guest-record-notice"\]/);
 assert.match(d,/toggleAttribute\('data-kazu-account-authenticated',full\)/);
 assert.match(d,/removeAttribute\('data-kazu-account-authenticated'\)/);
 assert.match(app,/testID=\{accountProgress\?'learner-record-notice':'guest-record-notice'\}/);
 assert.match(screen,/titleBehind,gameOwnsAudio:id==='adventure'\|\|overlay/);
 assert.match(d,/typeof event.data.gameOwnsAudio==='boolean'\?event.data.gameOwnsAudio:!event.data.titleBehind/);
 assert.match(screen,/if\(event.isTrusted\)notifyDialog\(\{action:'audio-unlock'\}\)/);
 assert.match(d,/event.data.action==='audio-unlock'&&!gameOwnsAudio\)\{\s*unlockMusic\(\)/);
 const code=d.slice(d.indexOf('const updateLayout='),d.indexOf('function cleanup(')).replace(/:boolean/g,'');
 const suppress=[],attributes=new Map();
 const ctx={adventure:false,gameOwnsAudio:false,titlePanel:false,panelHeight:480,header:{style:{}},dialog:{style:{}},frame:{style:{}},document:{documentElement:{toggleAttribute:(k,v)=>attributes.set(k,v)}},setAccountAudioSuppressed:v=>suppress.push(v)};
 const layout=runInNewContext(code+';updateLayout',ctx);
 layout(true,false,false); // restoring: do not stop title audio
 layout(true,true,false);  // authenticated picker
 assert.equal(attributes.get('data-kazu-account-authenticated'),true);
 assert.deepEqual(suppress,[]);
 layout(true,false,true); // selected player launches
 layout(true,false,true); // settings on existing adventure
 assert.deepEqual(suppress,[true]);
 layout(true,true,false);  // game removed, picker again
 layout(false,false,false); // logout
 assert.deepEqual(suppress,[true,false]);
 assert.equal(attributes.get('data-kazu-account-authenticated'),false);
});
