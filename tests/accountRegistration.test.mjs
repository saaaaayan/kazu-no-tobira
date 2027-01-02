import * as road from '../server/learner-road.mjs';
import * as memberPlayRules from '../server/member-play.mjs';
import { playRound } from '../server/play.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {allowedOrigins} from '../server/environment.mjs';
import {isStatusRequest,maintenanceGate} from '../server/maintenance.mjs';
import * as registration from '../server/account-registration.mjs';
import * as players from '../server/account-players.mjs';
import * as client from '../src/domain/learnerAccount.web.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8').replaceAll('\r\n','\n');
const user='11111111-1111-4111-8111-111111111111';
const input={email:'guardian@example.test',adult:true};
const agreed={password:'password-1',adult:true,terms_version:registration.DOCUMENT_VERSIONS.terms,
  privacy_version:registration.DOCUMENT_VERSIONS.privacy,agree_terms:true,confirm_privacy:true};
const hash=async value=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))).toString('hex');
const confirmed={id:user,identities:[]},fresh={id:user,identities:[{}]};

function fake({used=0,recent=0,auth=fresh,status=200,recover=200}={}){
  const queries=[],sent=[],slept=[];
  const query=async(sql,args=[])=>{
    queries.push({sql,args});
    if(sql.startsWith('select count(*)'))return {rows:[{n:args[1]===registration.MAIL_COOLDOWN_SECONDS?recent:used}]};
    return {rows:[],rowCount:0};
  };
  return {queries,sent,slept,deps:{pool:{async connect(){return {query,release(){}};}},backend:'https://auth.test',key:'public-test',
    origin:'https://dev-game.kazu-no-tobira.com',address:'203.0.113.1',hash,now:()=>1000,sleep:async ms=>{slept.push(ms);},
    fetcher:async(url,options)=>{
      sent.push({url,body:JSON.parse(options.body??'{}')});
      return url.includes('/recover')?new Response('{}',{status:recover}):new Response(JSON.stringify(auth),{status});
    }}};
}

test('age is counted in Japan and the screen and the server agree',()=>{
  const now=new Date('2026-06-14T15:00:00Z'); // 15 June in Japan
  for(const [born,age] of [['2008-06-15',18],['2008-06-16',17],['2008-02-30',null],['2027-01-01',null],['',null],['08-06-15',null]]){
    assert.equal(registration.ageInJapan(born,now),age,born);
    assert.equal(client.ageInJapan(born,now),age,born);
  }
  assert.deepEqual(client.documentVersions,{...registration.DOCUMENT_VERSIONS});
});

test('without the declaration, or from an old screen with a password, nothing is asked of Auth',async()=>{
  for(const [change,code] of [[{adult:undefined},'adult_required'],[{adult:'yes'},'adult_required'],[{email:'x'},'invalid_credentials'],[{password:'password-1'},'outdated_documents']]){
    const f=fake();
    assert.equal((await registration.register({...input,...change},f.deps)).body.code,code);
    assert.equal(f.queries.length+f.sent.length,0);
  }
});

test('new, unconfirmed, confirmed and rate-limited addresses get the same answer; a confirmed one is sent a reset mail',async()=>{
  const cases={created:fake(),existing:fake({auth:confirmed}),duplicate:fake({status:422,auth:{error_code:'user_already_exists'}}),
    limited:fake({status:429,auth:{}}),resetLimited:fake({auth:confirmed,recover:429}),resetDown:fake({auth:confirmed,recover:500})};
  for(const [name,f] of Object.entries(cases)){
    assert.deepEqual(await registration.register(input,f.deps),{status:200,body:{status:'sent'}},name);
    assert.deepEqual(f.slept,[registration.MIN_ANSWER_MS],name);
    // Nothing but the attempt counters is written.
    assert.ok(!f.queries.some(q=>/learner_accounts\.(registrations|accounts|agreements)/.test(q.sql)),name);
    const stored=JSON.stringify(f.queries);
    for(const value of [input.email,'203.0.113.1'])assert.ok(!stored.includes(value),value);
  }
  assert.equal(cases.created.sent.length,1);
  for(const name of ['existing','duplicate','resetLimited','resetDown'])assert.match(cases[name].sent[1].url,/\/auth\/v1\/recover\?redirect_to=https%3A%2F%2Fdev-game/,name);
  // The password Auth is given is random, long enough for any rule, and new every time.
  const first=cases.created.sent[0].body.password,second=cases.existing.sent[0].body.password;
  assert.match(first,/^[A-Za-z0-9_-]{43}aA1!$/);
  assert.notEqual(first,second);
});

test('attempts over any limit are refused before Auth is asked',async()=>{
  for(const over of [{used:registration.SIGNUP_LIMITS.mail},{used:registration.SIGNUP_LIMITS.burst},{recent:1}]){
    const f=fake(over);
    assert.equal((await registration.register(input,f.deps)).status,429);
    assert.equal(f.sent.length,0);
  }
});

function server({account=false,administrator=false,put=200,logout=200,changing=false,saveFails=false,method='otp',claimed='guardian@example.test'}={}){
  let handler;const calls=[],outside=[];
  const query=async sql=>{
    calls.push(sql);
    if(sql.startsWith('select 1 from auth.sessions'))return {rowCount:1,rows:[{}]};
    if(sql.startsWith('select 1 from learner_accounts.accounts'))return {rows:account?[{}]:[]};
    if(sql.startsWith('select user_id,membership'))return {rows:account?[{user_id:user,membership:'free'}]:[]};
    if(sql.startsWith('select question_catalog.active_owner_session'))return {rows:[{allowed:administrator}]};
    if(sql.startsWith('select email,'))return {rows:[{email:'guardian@example.test',changing}]};
    if(sql.startsWith('select count(*)'))return {rows:[{n:0}]};
    if(saveFails&&sql.startsWith('insert into learner_accounts.agreements'))throw new Error('down');
    return {rows:[],rowCount:1};
  };
  runInNewContext(read('supabase/functions/learner-account/index.mjs').replace(/^(?:import |assertOwnProject)[^\n]*\n/gm,''),
    {...registration,...players,...memberPlayRules,...road,playRound,allowedOrigins,isStatusRequest,maintenanceGate,URL,
      Deno:{env:{get:key=>({SUPABASE_URL:'https://auth.test',SUPABASE_ANON_KEY:'public-test',KAZU_GUARDIAN_SIGNING_SECRET:'mock-signing-secret'})[key]},serve:fn=>{handler=fn;}},
      pg:{Pool:class{on(){}async connect(){return {query,release(){}};}async query(sql){return query(sql);}}},
      fetch:async(url,options={})=>{
        outside.push((options.method??'GET')+' '+url);
        if(url.includes('/logout'))return new Response('{}',{status:logout});
        if(options.method==='PUT')return new Response('{}',{status:put});
        return new Response(JSON.stringify({id:user,email:'guardian@example.test',email_confirmed_at:'confirmed',is_anonymous:false}));
      },
      Response,Request,TextDecoder,TextEncoder,crypto:globalThis.crypto,AbortSignal,atob,btoa,console:{error(){}}});
  const bearer='h.'+Buffer.from(JSON.stringify({sub:user,email:claimed,session_id:'33333333-3333-4333-8333-333333333333',amr:[{method,timestamp:Math.floor(Date.now()/1000)}]})).toString('base64url')+'.s';
  const send=async(body,signedIn=true)=>{
    const response=await handler(new Request('https://auth.test/functions/v1/learner-account',{method:'POST',
      headers:{origin:'https://game.kazu-no-tobira.com',apikey:'public-test',...(signedIn?{authorization:'Bearer '+bearer}:{})},body:JSON.stringify(body)}));
    return {status:response.status,...await response.json()};
  };
  const made=()=>calls.some(sql=>sql.startsWith('insert into learner_accounts.accounts'));
  const committed=()=>calls.slice(calls.findLastIndex(sql=>sql==='begin')).includes('commit');
  return {send,calls,outside,made,committed};
}
const complete={action:'complete-registration',...agreed};

test('signing in never creates an account',async()=>{
  const s=server({method:'password'});
  const response=await s.send({action:'initialize'});
  assert.equal(response.status,403);
  assert.equal(response.code,'registration_incomplete');
  assert.ok(!s.calls.some(sql=>sql.startsWith('insert into')));
});

test('the mail link sets the password, ends every sign-in and only then writes the account',async()=>{
  const s=server();
  assert.deepEqual(await s.send(complete),{status:200,registered:true});
  assert.deepEqual(s.outside.filter(call=>!call.startsWith('GET')),['PUT https://auth.test/auth/v1/user','POST https://auth.test/auth/v1/logout?scope=global']);
  assert.ok(s.made()&&s.committed());
  assert.ok(s.calls.some(sql=>sql.includes('sessions_not_before=now()')));
  for(const table of ['registrations','agreements'])assert.ok(s.calls.some(sql=>sql.startsWith('insert into learner_accounts.'+table)),table);
});

test('nothing changes without a mail link, the agreements, the same address or a new account',async()=>{
  for(const [setup,change,code] of [[{method:'password'},{},'link_expired'],[{claimed:'old@example.test'},{},'link_expired'],
    [{},{adult:false},'agreement_required'],[{},{agree_terms:false},'agreement_required'],[{},{confirm_privacy:undefined},'agreement_required'],
    [{},{terms_version:'old'},'outdated_documents'],[{},{password:'short'},'invalid_password'],
    [{account:true},{},'already_registered'],[{administrator:true},{},'already_registered']]){
    const s=server(setup);
    assert.equal((await s.send({...complete,...change})).code,code,code);
    assert.ok(!s.outside.some(call=>call.startsWith('PUT')),code);
    assert.ok(!s.made(),code);
  }
});

test('a refused password, a sign-in that cannot be ended or a pending address change leaves no account',async()=>{
  for(const [setup,code] of [[{put:422},'password_refused'],[{put:500},'registration_retry'],[{put:429},'rate_limited'],[{put:401},'link_expired'],[{put:403},'link_expired'],[{logout:500},'registration_retry'],[{changing:true},'email_change_pending']]){
    const s=server(setup);
    assert.equal((await s.send(complete)).code,code,code);
    assert.ok(!s.made(),code);
  }
  const failed=server({saveFails:true});
  assert.equal((await failed.send(complete)).code,'registration_retry');
  assert.ok(failed.calls.includes('rollback'));
});

test('a link tells the screen whether to finish registering; a password session is told nothing',async()=>{
  assert.deepEqual(await server().send({action:'link-status'}),{status:200,account:false,administrator:false});
  assert.deepEqual(await server({account:true}).send({action:'link-status'}),{status:200,account:true,administrator:false});
  assert.equal((await server({method:'password'}).send({action:'link-status'})).code,'link_expired');
});

test('a reset link sets a password only for an account holder or an administrator',async()=>{
  const without=server({method:'recovery'});
  assert.equal((await without.send({action:'set-password',password:'password-2'})).code,'finish_first');
  assert.ok(!without.outside.some(call=>call.startsWith('PUT')));
  for(const setup of [{account:true},{administrator:true}])assert.equal((await server({method:'recovery',...setup}).send({action:'set-password',password:'password-2'})).status,200);
});

test('register needs no sign-in; every other operation still does',async()=>{
  const s=server();
  assert.equal((await s.send({action:'initialize'},false)).status,401);
  assert.equal((await s.send(complete,false)).status,401);
  assert.equal((await s.send({action:'register',email:'guardian@example.test'},false)).code,'adult_required');
  assert.equal((await s.send({action:'register',...input},false)).status,'sent');
});

test('ending other devices needs the guardian password check',async()=>{
  const s=server({account:true});
  assert.equal((await s.send({action:'revoke-sessions'})).status,403);
  assert.ok(!s.outside.some(url=>url.includes('scope=others')));
});

test('the screens ask only for the address, then the password with two separate agreements',()=>{
  const screen=read('account/screen.mjs'),html=read('account/index.html');
  const section=id=>html.slice(html.indexOf('<section id="'+id+'"'),html.indexOf('</section>',html.indexOf('<section id="'+id+'"')));
  const inputs=id=>[...section(id).matchAll(/<input [^>]*?name="([a-z_]+)"/g)].map(m=>m[1]);
  assert.deepEqual(inputs('signup'),['email','adult']);
  assert.deepEqual(inputs('finish-registration'),['password','agree_terms','confirm_privacy']);
  for(const name of ['adult','agree_terms','confirm_privacy'])assert.match(html,new RegExp('name="'+name+'" required>'));
  assert.match(section('finish-registration'),/登録できるのは大人の方です/);
  // No age in figures on any screen (owner, 2027-01-02): it read as if a child could not play.
  assert.doesNotMatch(html,/18歳|18さい/);
  assert.match(section('signup'),/保護者など大人の方がしてください。お子さまは、登録のあとに追加できます/);
  assert.match(section('signup'),/はい、私は大人です/);
  assert.match(section('age-child'),/id="guest-play">登録せずに あそぶ</);
  assert.match(read('src/domain/learnerAccountDialog.ts'),/action==='guest-play'/);
  for(const id of ['signup','finish-registration'])assert.match(section(id),/data-screen="age-child"/);
  assert.doesNotMatch(section('age-child'),/<input|<form/);
  assert.doesNotMatch(html,/id="age-check"|id="resend"|name="observation"/);
  assert.match(screen,/if\(id==='finish-registration'&&!learnerLinkAddress\(\)\)id='login';/);
});
