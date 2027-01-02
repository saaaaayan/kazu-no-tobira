import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('opening settings and returning preserves the same game frame and full viewport',()=>{
 const s=read('account/screen.mjs');
 const code=s.slice(s.indexOf('function show('),s.indexOf('function setBusy('));
 const ids=['login','restore-login','players','parent-auth','parent-menu','change-password','add-player','edit-player','adventure'];
 const nodes=new Map(),messages=[],classes=new Map();let removals=0;
 const byId=id=>{
   if(!nodes.has(id))nodes.set(id,{hidden:false,inert:false,reset(){},replaceChildren(){removals++;},setAttribute(){},removeAttribute(){},querySelector(){return null;}});
   return nodes.get(id);
 };
 let grant=true;
 const resets=[];
 const ctx={ids,byId,preparationGame:null,enrollmentPermit:null,resetPasswords(){},learnerLinkAddress:()=>'',discardLearnerLink(){},resetEnrollment(form){resets.push(form);},resumeEnrollmentAfterParent:false,resumeFirstEnrollmentAfterParent:false,guardianDevice:()=>false,showDeviceKind(){},showAccountKind(){},hasParentGrant:()=>grant,lockParent(){grant=false;},currentAccount:{players:[]},learnerSignedIn:()=>true,adventureReady:true,activePlayer:'p1',lastPlayerId:'p1',launchTimer:undefined,clearTimeout(){},document:{body:{classList:{toggle(k,v){classes.set(k,v);}}}},notice:{focus(){}},notifyDialog:m=>messages.push(m)};
 const show=runInNewContext(code+';show',ctx);
 for(const id of ['players','parent-auth','parent-menu','add-player','edit-player','parent-menu','change-password','players']){
   if(id==='parent-menu')grant=true;
   show(id);
   assert.equal(byId('adventure').hidden,false);
   assert.equal(byId('adventure').inert,true);
   assert.equal(byId(id).hidden,false);
   assert.equal(classes.get('in-adventure'),true);
   assert.equal(messages.at(-1).full,true);
   assert.equal(ctx.activePlayer,'p1');
 }
 show('add-player');
 assert.equal(byId('parent-auth').hidden,false);
 assert.equal(byId('add-player').hidden,true);
 assert.equal(grant,false);
 show('adventure');
 assert.equal(byId('adventure').inert,false);
 assert.equal(byId('players').hidden,true);
 assert.equal(removals,0);
 assert.equal(messages.at(-1).full,true);
 show('login');assert.deepEqual(resets,[byId('player-form'),byId('add-player-form')]);
 assert.equal(ctx.activePlayer,null);
 assert.equal(removals,2);
 assert.equal(messages.at(-1).full,false);
});
test('reselecting the current player does not launch a second game or interrupt audio',()=>{
 const s=read('account/screen.mjs');
 assert.match(s,/if\(adventureReady&&activePlayer===player.id&&learnerSignedIn\(\)&&!profileNeedsReload\(player\)\)\{\s*show\('adventure'\);\s*return;/);
 assert.match(s,/byId\('resume-player'\).addEventListener/);
 const dialog=read('src/domain/learnerAccountDialog.ts');
 assert.match(dialog,/updateLayout\(authenticated,event.data.titleBehind===true,authenticated&&/);
 assert.match(dialog,/if\(gameOwnsAudio!==ownsAudio\)\{gameOwnsAudio=ownsAudio;setAccountAudioSuppressed/);
 assert.match(read('account/account.css'),/body.account-overlay #players:not\(\[hidden\]\)/);
});

test('player selector has a clearly named top-right close control, hidden without an active adventure',()=>{
 const html=read('account/index.html'),css=read('account/account.css'),screen=read('account/screen.mjs');
 assert.match(html,/<div class="player-selector-heading"><h2>だれが あそぶ？<\/h2><button id="resume-player" type="button" class="secondary" aria-label="プレイヤー選択を閉じる" hidden>× とじる<\/button><\/div>/);
 assert.match(css,/\.player-selector-heading\{display:flex;align-items:center;justify-content:space-between/);
 assert.match(screen,/byId\('resume-player'\).hidden=!overlay/);
 assert.match(screen,/byId\('resume-player'\).addEventListener\('click',\(\)=>\{\s*if\(!busy&&!progressPending&&adventureReady&&activePlayer&&learnerSignedIn\(\)\)show\('adventure'\)/);
});

test('restoring multiple players without an active game reveals the title but never launches or selects a player',()=>{
 const s=read('account/screen.mjs');
 const code=s.slice(s.indexOf('function show('),s.indexOf('function setBusy('));
 const ids=['login','restore-login','player','players','parent-auth','parent-menu','change-password','add-player','edit-player','adventure'];
 const nodes=new Map(),messages=[],classes=new Map();
 const byId=id=>{
   if(!nodes.has(id))nodes.set(id,{hidden:false,inert:false,reset(){},replaceChildren(){},setAttribute(){},removeAttribute(){},querySelector(){return null;}});
   return nodes.get(id);
 };
 let grant=true;
 const resets=[];
 const ctx={ids,byId,preparationGame:null,enrollmentPermit:null,resetPasswords(){},learnerLinkAddress:()=>'',discardLearnerLink(){},resetEnrollment(form){resets.push(form);},resumeEnrollmentAfterParent:false,resumeFirstEnrollmentAfterParent:false,guardianDevice:()=>false,showDeviceKind(){},showAccountKind(){},hasParentGrant:()=>grant,lockParent(){grant=false;},currentAccount:{players:[{id:'p1'},{id:'p2'},{id:'p3'}]},learnerSignedIn:()=>true,adventureReady:false,activePlayer:null,lastPlayerId:null,launchTimer:undefined,clearTimeout(){},document:{body:{classList:{toggle(k,v){classes.set(k,v);}}}},notice:{focus(){}},notifyDialog:m=>messages.push(m)};
 const show=runInNewContext(code+';show',ctx);
 for(const screen of ['players','parent-auth','parent-menu','add-player','players']){
   if(screen==='parent-menu')grant=true;
   show(screen);
   assert.equal(classes.get('title-behind'),true);
   assert.equal(classes.get('in-adventure'),false);
   assert.equal(byId('adventure').hidden,true);
   assert.equal(byId('resume-player').hidden,true);
   assert.equal(byId(screen).hidden,false);
   assert.equal(messages.at(-1).full,true);
   assert.equal(messages.at(-1).titleBehind,true);
   assert.equal(ctx.activePlayer,null);
 }
 ctx.activePlayer='p2';show('adventure');
 assert.equal(messages.at(-1).titleBehind,false);
 assert.equal(messages.at(-1).full,true);
 assert.equal(byId('adventure').hidden,false);
 ctx.adventureReady=true;show('players');
 assert.equal(messages.at(-1).titleBehind,false);
 assert.equal(byId('adventure').hidden,false);
 assert.equal(byId('adventure').inert,true);
 show('login');assert.deepEqual(resets,[byId('player-form'),byId('add-player-form')]);assert.equal(messages.at(-1).full,false);
});
test('startup modal physically bounds the iframe, dims the real title and preserves full authenticated blocking',()=>{
 const d=read('src/domain/learnerAccountDialog.ts'),css=read('account/account.css'),s=read('account/screen.mjs');
 assert.match(d,/titlePanel=full&&titleBehind/);
 assert.match(d,/if\(titlePanel\)\{\s*Object.assign\(dialog.style,\{width:'min\(520px, calc\(100vw - 24px\)\)'/);
 assert.match(d,/dialog.style.background='#0c2140'/);
 assert.match(d,/frame.style.background='#0c2140'/);
 assert.match(d,/\.kazu-account-dialog::backdrop\{background:rgba\(0,0,0,\.38\)\}/);
 assert.match(d,/dialog.showModal\(\)/);
 assert.match(d,/updateLayout\(authenticated,event.data.titleBehind===true,authenticated&&/);
 assert.match(d,/event.data.action==='panel-size'&&titlePanel&&typeof event.data.height==='number'&&Number.isFinite\(event.data.height\)/);
 assert.match(d,/Math.min\(1600,Math.max\(160,Math.ceil\(event.data.height\)\+2\)\)/);
 assert.match(s,/new ResizeObserver/);
 assert.match(s,/notifyDialog\(\{action:'panel-size',height:panel.getBoundingClientRect\(\).height\}\)/);
 assert.match(css,/body.in-dialog.title-behind:not\(\.in-adventure\) main\{width:100%;max-width:none;margin:0/);
 assert.match(css,/body.in-dialog.title-behind \.account-version\{margin:0/);
 assert.match(s,/if\(callback.type==='none'&&hasSavedLearnerLogin\(\)\)\{[\s\S]*?if\(!embeddedDialog&&!registrationEntry&&window.parent===window&&typeof document.createElement\('dialog'\).showModal==='function'\)\{\s*location.replace\('\/'\)/);
 assert.match(s,/if\(callback.type!=='none'\)void run/);
});
