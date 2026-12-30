import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import * as auth from '../src/domain/learnerAccount.web.ts';
import {buildLearnerAccount} from '../scripts/build-learner-account.mjs';
const jwt='abc.def.ghi';
const user={id:'test-user',email_confirmed_at:'2026-11-30T00:00:00Z',is_anonymous:false};
const account={account:{user_id:'test-user',membership:'test'},players:[]};
test('password policy accepts eight characters and preserves the UTF-8 byte ceiling',()=>{
  assert.equal(auth.validPassword('1234567'),false);
  assert.equal(auth.validPassword('12345678'),true);
  assert.equal(auth.validPassword('abcdefgh'),true);
  assert.equal(auth.validPassword('あ'.repeat(8)),true);
  assert.equal(auth.validPassword('a'.repeat(72)),true);
  assert.equal(auth.validPassword('a'.repeat(73)),false);
  assert.equal(auth.validPassword('あ'.repeat(25)),false);
});
test('callback parser fails closed and ignores refresh tokens',()=>{
  assert.deepEqual(auth.parseLearnerCallback(''),{type:'none'});
  assert.deepEqual(auth.parseLearnerCallback('#access_token='+jwt+'&refresh_token=secret&type=recovery'),{type:'recovery',accessToken:jwt});
  assert.deepEqual(auth.parseLearnerCallback('#access_token=bad&type=recovery'),{type:'error'});
  assert.deepEqual(auth.parseLearnerCallback('#access_token='+jwt+'&type=unknown'),{type:'error'});
  assert.deepEqual(auth.parseLearnerCallback('','?error_code=otp_expired'),{type:'error'});
});
test('email enrollment, callback, recovery and login use scoped calls; no real network',async t=>{
  const calls=[];const queue=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    calls.push({url,options});
    assert.ok(queue.length,'unexpected network request');
    return new Response(JSON.stringify(queue.shift()),{status:200});
  });
  // Without the declaration nothing is sent; the sign-up screen sends no password.
  await assert.rejects(auth.requestLearnerRegistration({email:'test@example.test',adult:false}));
  assert.equal(calls.length,0);
  queue.push({status:'sent'});
  await auth.requestLearnerRegistration({email:'test@example.test',adult:true});
  assert.match(calls.at(-1).url,/\/functions\/v1\/learner-account$/);
  assert.equal(calls.at(-1).options.headers.Authorization,undefined);
  assert.deepEqual(JSON.parse(calls.at(-1).options.body),{action:'register',email:'test@example.test',adult:true});
  queue.push({});await auth.requestLearnerRecovery('test@example.test');
  assert.match(calls.at(-1).url,/\/recover\?redirect_to=/);
  // A link for someone without an account finishes the registration.
  queue.push({...user,email:'test@example.test'},{account:false,administrator:false});
  assert.equal(await auth.acceptLearnerCallback({type:'signup',accessToken:jwt}),'register');
  assert.equal(auth.learnerLinkAddress(),'test@example.test');
  await assert.rejects(auth.finishLearnerPassword('reset123'));
  await assert.rejects(auth.completeLearnerRegistration('short'));
  queue.push({registered:true});
  assert.deepEqual(await auth.completeLearnerRegistration('test1234'),{email:'test@example.test'});
  assert.equal(calls.at(-1).options.headers.Authorization,'Bearer '+jwt);
  assert.deepEqual(JSON.parse(calls.at(-1).options.body),{action:'complete-registration',password:'test1234',adult:true,
    terms_version:auth.documentVersions.terms,privacy_version:auth.documentVersions.privacy,agree_terms:true,confirm_privacy:true});
  assert.equal(auth.learnerLinkAddress(),'');
  await assert.rejects(auth.completeLearnerRegistration('test1234'));
  // With an account, a confirmation link only says so, and a reset link sets a password.
  queue.push(user,{account:true,administrator:false},{});
  assert.equal(await auth.acceptLearnerCallback({type:'signup',accessToken:jwt}),'confirmed');
  assert.match(calls.at(-1).url,/logout\?scope=local/);
  // An administrator without an account keeps the password screen.
  queue.push(user,{account:false,administrator:true});
  assert.equal(await auth.acceptLearnerCallback({type:'recovery',accessToken:jwt}),'recovery');
  await assert.rejects(auth.initializeLearner());
  queue.push(user,{account:true,administrator:false});assert.equal(await auth.acceptLearnerCallback({type:'recovery',accessToken:jwt}),'recovery');
  await assert.rejects(auth.finishLearnerEnrollment('first-player',{nickname:'Test',grade:'e1',start_grade:'e1'},'a'.repeat(64)));
  // The new password goes to our server, with the reset link's session.
  queue.push({changed:true,signed_out_everywhere:true});
  assert.deepEqual(await auth.finishLearnerPassword('reset123'),{signedOutEverywhere:true});
  assert.match(calls.at(-1).url,/\/functions\/v1\/learner-account$/);
  assert.equal(calls.at(-1).options.headers.Authorization,'Bearer '+jwt);
  assert.deepEqual(JSON.parse(calls.at(-1).options.body),{action:'set-password',password:'reset123'});
  await assert.rejects(auth.finishLearnerPassword('another-test-password'));
  queue.push({access_token:jwt},account);
  assert.deepEqual(await auth.loginLearner('test@example.test','long-test-password'),account);
  assert.equal(JSON.parse(calls.at(-1).options.body).action,'initialize');
  queue.push({...account,players:[{nickname:'Test'}]});
  await auth.finishLearnerEnrollment('first-player',{nickname:'Test',grade:'e1',start_grade:'e1'},'a'.repeat(64));
  assert.equal(JSON.parse(calls.at(-1).options.body).action,'first-player');
  queue.push({player:{id:'own-player',nickname:'Test',start_grade:'e1',pin_required:false}});
  assert.equal((await auth.selectLearnerPlayer('own-player')).start_grade,'e1');
  assert.deepEqual(JSON.parse(calls.at(-1).options.body),{action:'select-player',player_id:'own-player'});
  queue.push({player:{id:'own-player',nickname:'Test',start_grade:'e1'}});await assert.rejects(auth.selectLearnerPlayer('foreign-player'));
  queue.push({player:{id:'own-player',nickname:'Test',start_grade:'e1',pin_required:true}});await assert.rejects(auth.selectLearnerPlayer('own-player','0123'));
  const access='2000000000.'+'a'.repeat(64);
  queue.push({player:{id:'own-player',nickname:'Test',start_grade:'e1',pin_required:true},player_grant:access});
  assert.equal((await auth.selectLearnerPlayer('own-player','0123')).player_grant,access);
  assert.deepEqual(JSON.parse(calls.at(-1).options.body),{action:'select-player',player_id:'own-player',pin:'0123'});
  queue.push({progress:[]});await auth.loadLearnerProgress('own-player',access);
  assert.equal(JSON.parse(calls.at(-1).options.body).player_grant,access);
  assert.equal(auth.learnerTrialURL('e1'),'/?learner_trial_grade=e1');
  assert.throws(()=>auth.learnerTrialURL('https://evil.test'));
  queue.push({});await auth.logoutLearner();
  await assert.rejects(auth.selectLearnerPlayer('own-player'));
  assert.equal(queue.length,0);
  assert.ok(calls.every(c=>c.options.credentials==='omit'&&c.options.cache==='no-store'&&c.options.redirect==='error'));
});
test('invite-only route has no signup button and still has login',()=>{
  const dir=mkdtempSync(join(tmpdir(),'kazu-invite-'));
  try{
    assert.equal(buildLearnerAccount(dir,{enabled:true,inviteOnly:true}),true);
    const html=readFileSync(join(dir,'account/index.html'),'utf8');
    assert.match(html,/招待制・開発者限定テスト/);
    assert.doesNotMatch(html,/data-screen="signup"/);
    assert.match(html,/id="login-form"/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test('account route is absent by default, refuses prototype, and builds only with explicit production gate',()=>{
  const dir=mkdtempSync(join(tmpdir(),'kazu-account-'));
  try{
    assert.equal(buildLearnerAccount(dir),false);
    assert.throws(()=>buildLearnerAccount(dir,{enabled:true}),/forbidden/);
    assert.equal(existsSync(join(dir,'account')),false);
    assert.equal(buildLearnerAccount(dir,{enabled:true,production:true}),true);
    const html=readFileSync(join(dir,'account/index.html'),'utf8');
    const js=readFileSync(join(dir,'account/screen.mjs'),'utf8');
    const client=readFileSync(join(dir,'account/client.mjs'),'utf8');
    assert.match(html,/form-action 'none'/);
    assert.match(html,/no-referrer/);
    assert.match(js,/history\.replaceState/);
    assert.doesNotMatch(js,/localStorage|sessionStorage|innerHTML|console\.log/);
    assert.doesNotMatch(client,/sessionStorage|innerHTML|console\.log/);
    assert.match(client,/window\.localStorage/);
    assert.match(client,/JSON\.stringify\(\{generation:value.generation,refreshToken:value.refreshToken\}\)/);
    assert.doesNotMatch(client,/sb_secret_|service_role/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('server failures are not described as input mistakes',async t=>{
  t.mock.method(globalThis,'fetch',async ()=>new Response('{}',{status:503}));
  await assert.rejects(auth.loginLearner('test@example.test','test1234'),/サーバーで一時的なエラー/);
});

test('explicit registration test mode exposes the real signup form without invite-only notice',()=>{
 const dir=mkdtempSync(join(tmpdir(),'kazu-free-registration-'));
 try{
  assert.equal(buildLearnerAccount(dir,{enabled:true,registrationTest:true}),true);
  const html=readFileSync(join(dir,'account/index.html'),'utf8');
  assert.match(html,/開発中・無料アカウント登録テスト/);
  assert.match(html,/data-screen="signup"/);
  assert.match(html,/id="signup-form"/);
  assert.doesNotMatch(html,/data-invite-only="true"/);
  assert.match(html,/minlength="8"/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
