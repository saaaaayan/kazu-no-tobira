import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('opening settings and returning preserves the same game frame and full viewport',()=>{
 const s=read('account/screen.mjs');
 const code=s.slice(s.indexOf('function show('),s.indexOf('function setBusy('));
 const ids=['login','restore-login','players','change-password','add-player','adventure'];
 const nodes=new Map(),messages=[],classes=new Map();let removals=0;
 const byId=id=>{
   if(!nodes.has(id))nodes.set(id,{hidden:false,inert:false,replaceChildren(){removals++;},setAttribute(){},removeAttribute(){},querySelector(){return null;}});
   return nodes.get(id);
 };
 const ctx={ids,byId,resetPasswords(){},currentAccount:{players:[]},learnerSignedIn:()=>true,adventureReady:true,activePlayer:'p1',lastPlayerId:'p1',launchTimer:undefined,clearTimeout(){},document:{body:{classList:{toggle(k,v){classes.set(k,v);}}}},notice:{focus(){}},notifyDialog:m=>messages.push(m)};
 const show=runInNewContext(code+';show',ctx);
 for(const id of ['players','add-player','players','change-password','players']){
   show(id);
   assert.equal(byId('adventure').hidden,false);
   assert.equal(byId('adventure').inert,true);
   assert.equal(byId(id).hidden,false);
   assert.equal(classes.get('in-adventure'),true);
   assert.equal(messages.at(-1).full,true);
   assert.equal(ctx.activePlayer,'p1');
 }
 show('adventure');
 assert.equal(byId('adventure').inert,false);
 assert.equal(byId('players').hidden,true);
 assert.equal(removals,0);
 assert.equal(messages.at(-1).full,true);
 show('login');
 assert.equal(ctx.activePlayer,null);
 assert.equal(removals,2);
 assert.equal(messages.at(-1).full,false);
});
test('reselecting the current player does not launch a second game or interrupt audio',()=>{
 const s=read('account/screen.mjs');
 assert.match(s,/if\(adventureReady&&activePlayer===player.id&&learnerSignedIn\(\)\)\{\s*show\('adventure'\);\s*return;/);
 assert.match(s,/byId\('resume-player'\).addEventListener/);
 const dialog=read('src/domain/learnerAccountDialog.ts');
 assert.match(dialog,/updateLayout\(authenticated,event.data.titleBehind===true\)/);
 assert.match(dialog,/if\(full!==adventure\)\{adventure=full;setAccountAudioSuppressed/);
 assert.match(read('account/account.css'),/body.account-overlay #players:not\(\[hidden\]\)/);
});

test('player selector has a clearly named top-right close control, hidden without an active adventure',()=>{
 const html=read('account/index.html'),css=read('account/account.css'),screen=read('account/screen.mjs');
 assert.match(html,/<div class="player-selector-heading"><h2>だれが あそぶ？<\/h2><button id="resume-player" type="button" class="secondary" aria-label="プレイヤー選択を閉じる" hidden>× とじる<\/button><\/div>/);
 assert.match(css,/\.player-selector-heading\{display:flex;align-items:center;justify-content:space-between/);
 assert.match(screen,/byId\('resume-player'\).hidden=!overlay/);
 assert.match(screen,/byId\('resume-player'\).addEventListener\('click',\(\)=>\{\s*if\(!busy&&!progressPending&&adventureReady&&activePlayer&&learnerSignedIn\(\)\)show\('adventure'\)/);
});
