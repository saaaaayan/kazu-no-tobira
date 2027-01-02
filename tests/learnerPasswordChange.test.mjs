import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as auth from '../src/domain/learnerAccount.web.ts';

const oldToken='original.test.token';
const user={id:'account-owner',email:'owner@example.test',email_confirmed_at:'2026-12-01T00:00:00Z',is_anonymous:false};
const account={account:{user_id:user.id,membership:'free'},players:[]};
test('authenticated password change validates current password, handles failures, and revokes sessions on success',async t=>{
 const calls=[],queue=[];
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  calls.push({url,options});
  assert.ok(queue.length,'unexpected request');
  const {status=200,body={}}=queue.shift();
  return new Response(JSON.stringify(body),{status});
 });
 const enqueue=(...bodies)=>queue.push(...bodies.map(body=>({body})));
 await assert.rejects(auth.changeLearnerPassword('oldpass1','newpass2'),/ログイン/);
 assert.equal(calls.length,0);
 enqueue({access_token:oldToken},account);
 await auth.loginLearner(user.email,'oldpass1');
 const loggedIn=()=>assert.equal(auth.learnerSignedIn(),true);
 loggedIn();
 const count=calls.length;
 await assert.rejects(auth.changeLearnerPassword('oldpass1','short'),/8文字/);
 await assert.rejects(auth.changeLearnerPassword('oldpass1','oldpass1'),/異なる/);
 await assert.rejects(auth.changeLearnerPassword('','newpass2'),/現在/);
 assert.equal(calls.length,count);
 // A refusal keeps the current sign-in; the message says why.
 queue.push({status:403,body:{code:'reauth_failed',error:'現在のパスワードを確認できませんでした。'}});
 await assert.rejects(auth.changeLearnerPassword('incorrect','newpass2'),/現在のパスワードを確認できません/);
 loggedIn();
 queue.push({status:400,body:{code:'password_refused',error:'このパスワードは使えません。別のパスワードにしてください。'}});
 await assert.rejects(auth.changeLearnerPassword('oldpass1','newpass2'),/別のパスワード/);
 loggedIn();
 enqueue({changed:true,signed_out_everywhere:true});
 assert.deepEqual(await auth.changeLearnerPassword('oldpass1','newpass2'),{signedOutEverywhere:true});
 // One call to our server: the screen never changes the password or ends sign-ins itself.
 assert.match(calls.at(-1).url,/\/functions\/v1\/learner-account$/);
 assert.equal(calls.at(-1).options.headers.Authorization,'Bearer '+oldToken);
 assert.deepEqual(JSON.parse(calls.at(-1).options.body),{action:'change-password',current_password:'oldpass1',password:'newpass2'});
 assert.ok(!calls.some(c=>c.options.method==='PUT'));
 assert.equal(auth.learnerSignedIn(),false);
 await assert.rejects(auth.initializeLearner(),/ログイン/);
 enqueue({access_token:oldToken},account,{changed:true,signed_out_everywhere:false});
 await auth.loginLearner(user.email,'newpass2');
 assert.deepEqual(await auth.changeLearnerPassword('newpass2','newpass3'),{signedOutEverywhere:false});
 assert.equal(auth.learnerSignedIn(),false);
 assert.equal(queue.length,0);
 assert.ok(calls.every(c=>c.options.credentials==='omit'&&c.options.cache==='no-store'&&c.options.redirect==='error'));
});
test('password change is separate from recovery and accessed through authenticated settings',()=>{
 const html=readFileSync(new URL('../account/index.html',import.meta.url),'utf8');
 const screen=readFileSync(new URL('../account/screen.mjs',import.meta.url),'utf8');
 const section=id=>html.match(new RegExp('<section id="'+id+'"[^>]*>([\\s\\S]*?)</section>'))?.[1]??'';
 assert.doesNotMatch(section('player'),/data-change-password|パスワード変更/);
 assert.doesNotMatch(section('players'),/data-change-password|パスワード変更/);
 assert.doesNotMatch(section('login'),/data-change-password/);
 assert.doesNotMatch(section('adventure'),/data-change-password/);
 assert.match(section('change-password'),/name="current_password" type="password" required autocomplete="current-password"/);
 assert.match(section('change-password'),/name="password" type="password" required minlength="8" autocomplete="new-password"/);
 assert.match(section('change-password'),/name="confirm" type="password" required minlength="8" autocomplete="new-password"/);
 const home=readFileSync(new URL('../src/components/AdventureHome.tsx',import.meta.url),'utf8');
 assert.match(home,/accessibilityLabel=\{alone\?'アカウント':'保護者メニュー'\}[^\n]*action:'parent-menu'/);
 assert.match(section('parent-menu'),/id="parent-change-password"/);
 assert.match(screen,/event.origin===location.origin&&event.source===frame\?\.contentWindow&&activePlayer&&message\?\.channel==='kazu-learner-account-v1'&&\['parent-menu','change-password'\].includes\(message.action\)/);
 assert.match(screen,/currentAccount&&adventureReady&&!byId\('adventure'\).inert&&learnerSignedIn\(\)\)openParent\(\)/);
 assert.match(screen,/changeLearnerPassword\(String\(fields.get\('current_password'\)\?\?''\),password\(fields\)\)/);
 assert.match(screen,/show\('login',result.signedOutEverywhere/);
 assert.match(screen,/bind\('password-form',async fields=>\{\s*let result;\s*try\{result=await finishLearnerPassword/);
 assert.doesNotMatch(screen,/localStorage|sessionStorage|console\.log/);
});

test('password change has a non-submit top-right close button using the existing cancel flow',()=>{
 const html=readFileSync(new URL('../account/index.html',import.meta.url),'utf8');
 const css=readFileSync(new URL('../account/account.css',import.meta.url),'utf8');
 const screen=readFileSync(new URL('../account/screen.mjs',import.meta.url),'utf8');
 assert.match(html,/<div class="player-selector-heading"><h2>パスワード変更<\/h2><button type="button" class="secondary" id="cancel-password-change" aria-label="パスワード変更を閉じる">× とじる<\/button><\/div>/);
 assert.equal((html.match(/id="cancel-password-change"/g)||[]).length,1);
 assert.match(css,/\.player-selector-heading #cancel-password-change,\.player-selector-heading #cancel-add-player\{flex-shrink:0;width:auto/);
 assert.match(screen,/byId\('cancel-password-change'\).addEventListener\('click',\(\)=>\{\s*if\(busy\|\|progressPending\)return;\s*if\(currentAccount&&learnerSignedIn\(\)\)show\('parent-menu'\)/);
 assert.match(screen,/function show\(id,message=''\)\{\s*resetPasswords\(\)/);
});
