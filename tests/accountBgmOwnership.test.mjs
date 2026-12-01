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
