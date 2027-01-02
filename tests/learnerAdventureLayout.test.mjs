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
 // Opened as its own page, the title screen still shows neither; the map and the other screens keep the way back.
 assert.match(css,/body\.in-adventure\.game-title \.adventure-toolbar,body\.in-adventure\.game-title \.adventure-note\{display:none\}/);
 assert.match(html,/id="back-to-players"/);
 assert.match(html,/<section id="players" hidden>[\s\S]*?<button data-logout>ログアウト<\/button>/);
 assert.match(home,/onPress=\{selectPlayers\}/);
 assert.match(home,/action:'players'/);
});

test('signed-in title keeps player name and logout with one main player switch button',()=>{
 const home=read('src/components/AdventureHome.tsx'),screen=read('account/screen.mjs');
 assert.match(home,/\{\(signedIn \|\| titleAccountName!==null\) && <View style=\{\[styles.accountBar,compact&&styles.phoneAccountBar,low&&styles.lowAccountBar\]\} testID="title-player-entry">/);
 assert.match(home,/playerName\+' の ぼうけん'/);
 assert.doesNotMatch(home,/accessibilityLabel="プレイヤー切り替え" onPress=\{selectPlayers\}/);
 assert.equal([...home.matchAll(/accessibilityLabel="プレイヤー きりかえ"\s+accessibilityState=\{\{expanded:activePanel==='players'\}\} onPress=\{selectPlayers\}/g)].length,1);
 assert.match(home,/accessibilityLabel="ログアウト" disabled=\{!signedIn\} onPress=\{signOut\}/);
 assert.match(home,/event.origin!==window.location.origin\|\|event.source!==window.parent/);
 assert.match(home,/window.parent.postMessage\(\{channel:'kazu-learner-account-v1',action:'player-info'\},window.location.origin\)/);
 assert.match(home,/window.parent.postMessage\(\{channel:'kazu-learner-account-v1',action:'logout'\},window.location.origin\)/);
 assert.match(screen,/event.origin===location.origin&&event.source===frame\?\.contentWindow&&activePlayer&&message\?\.channel==='kazu-learner-account-v1'&&message.action==='player-info'/);
 assert.match(screen,/currentAccount\?\.players.find\(p=>p.id===activePlayer\)/);
 assert.match(screen,/if\(player&&learnerSignedIn\(\)\)frame.contentWindow\?\.postMessage\(\{channel:'kazu-learner-account-v1',action:'player-info',nickname:player.nickname,kid_device:/);
 assert.match(screen,/event.origin===location.origin&&event.source===frame\?\.contentWindow&&activePlayer&&message\?\.channel==='kazu-learner-account-v1'&&message.action==='logout'/);
 assert.match(screen,/if\(currentAccount\?\.account\?\.device_kind!=='kid'&&!busy&&!progressPending&&currentAccount&&adventureReady&&!byId\('adventure'\).inert&&learnerSignedIn\(\)\)void run\(async\(\)=>\{try\{await logoutLearner\(\);\}finally\{show\('login'\);notifyDialog\(\{action:'close'\}\);\}\}\)/);
 assert.ok(home.indexOf('testID="title-player-entry"')<home.indexOf("titleArt('portrait-title-art'"));
 assert.ok(home.indexOf('testID="title-player-entry"')<home.indexOf("titleArt('landscape-title-art'"));
 assert.ok(home.indexOf("titleArt('landscape-title-art'")<home.indexOf('testID="common-title-menu"'));
});

test('authenticated PIN prompt retains the same top player bar without loading the game',()=>{
 const screen=read('account/screen.mjs'),dialog=read('src/domain/learnerAccountDialog.ts'),home=read('src/components/AdventureHome.tsx');
 assert.match(screen,/pendingPinPlayer=player.id;[\s\S]*?show\('pin-entry'\);\s*return;/);
 assert.match(screen,/titlePlayerName=titleBehind\?\(currentAccount\?\.players.find\(p=>p.id===\(pendingPinPlayer\?\?lastPlayerId\)\)\?\.nickname\?\?''\):null/);
 assert.match(screen,/notifyDialog\(\{action:'screen',[^\n]*titlePlayerName\}\)/);
 assert.match(dialog,/onTitleAccount\?\.\(authenticated&&event.data.titleBehind===true/);
 assert.match(dialog,/onTitleAccount\?\.\(null\)/);
 assert.match(home,/openLearnerAccountDialog\(false,setTitleAccountName\)/);
 assert.match(home,/!signedIn && titleAccountName===null/);
 assert.match(home,/titleAccountName\?titleAccountName\+' の ぼうけん'/);
 assert.match(home,/accessibilityLabel="保護者メニュー" disabled=\{!signedIn\}/);
 const launch=screen.slice(screen.indexOf('async function launchPlayer('));
 assert.ok(launch.indexOf("show('pin-entry');")<launch.indexOf('const frame=document.createElement'));
});

test('secret password wording identifies the player in the prompt and is consistent across UI',()=>{
 const html=read('account/index.html'),screen=read('account/screen.mjs'),client=read('src/domain/learnerAccount.web.ts'),server=read('supabase/functions/learner-account/index.mjs');
 assert.match(html,/<h2 id="pin-entry-name">ひみつのパスワード<\/h2>/);
 assert.match(screen,/player.nickname\+' の ひみつのパスワード'/);
 assert.match(screen,/if\(!activePlayer\)lastPlayerId=player.id/);
 for(const s of [screen,html,client,server])assert.doesNotMatch(s,/暗証番号|あんしょうばんごう/);
});
