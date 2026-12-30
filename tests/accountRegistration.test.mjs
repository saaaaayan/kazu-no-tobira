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
const input={birth_date:'1980-04-01',email:'guardian@example.test',password:'password-1',
  terms_version:registration.DOCUMENT_VERSIONS.terms,privacy_version:registration.DOCUMENT_VERSIONS.privacy,
  agree_terms:true,confirm_privacy:true,observation:false};
const hash=async value=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))).toString('hex');

function fake({used=0,recent=0,auth={id:user,identities:[{}]},status=200}={}){
  const queries=[],sent=[];
  const query=async(sql,args=[])=>{
    queries.push({sql,args});
    if(sql.startsWith('select count(*)'))return {rows:[{n:args[1]===registration.MAIL_COOLDOWN_SECONDS?recent:used}]};
    return {rows:[],rowCount:0};
  };
  return {queries,sent,deps:{pool:{async connect(){return {query,release(){}};}},backend:'https://auth.test',key:'public-test',
    origin:'https://dev-game.kazu-no-tobira.com',address:'203.0.113.1',hash,
    fetcher:async(url,options)=>{sent.push({url,body:JSON.parse(options.body??'{}')});return new Response(JSON.stringify(auth),{status});}}};
}

test('age is counted in Japan and the screen and the server agree',()=>{
  const now=new Date('2026-06-14T15:00:00Z'); // 15 June in Japan
  for(const [born,age] of [['2008-06-15',18],['2008-06-16',17],['2008-02-30',null],['2027-01-01',null],['',null],['08-06-15',null]]){
    assert.equal(registration.ageInJapan(born,now),age,born);
    assert.equal(client.ageInJapan(born,now),age,born);
  }
  assert.deepEqual(client.documentVersions,{...registration.DOCUMENT_VERSIONS});
});

test('under 18, unread documents or missing agreement reach neither Auth nor the database',async()=>{
  for(const [change,code] of [[{birth_date:'2015-01-01'},'under_age'],[{terms_version:'old'},'outdated_documents'],
    [{agree_terms:false},'agreement_required'],[{confirm_privacy:undefined},'agreement_required'],[{email:'x'},'invalid_credentials'],[{password:'short'},'invalid_credentials']]){
    const f=fake();
    assert.equal((await registration.register({...input,...change},f.deps)).body.code,code);
    assert.equal(f.queries.length+f.sent.length,0);
  }
});

test('a new user is recorded without the date of birth; an existing address gets the same answer and no record',async()=>{
  const created=fake(),existing=fake({auth:{id:user,identities:[]}}),duplicate=fake({status:422,auth:{error_code:'user_already_exists'}});
  for(const f of [created,existing,duplicate])assert.deepEqual(await registration.register(input,f.deps),{status:200,body:{status:'sent'}});
  const insert=f=>f.queries.find(q=>q.sql.startsWith('insert into learner_accounts.registrations'));
  assert.deepEqual(insert(created).args,[user,input.terms_version,input.privacy_version,false,7]);
  assert.equal(insert(existing),undefined);
  assert.equal(insert(duplicate),undefined);
  assert.deepEqual(created.sent[0].body,{email:input.email,password:input.password});
  const stored=JSON.stringify(created.queries);
  for(const value of [input.email,input.password,input.birth_date,'203.0.113.1'])assert.ok(!stored.includes(value),value);
});

test('attempts over the limit are refused before Auth is asked',async()=>{
  const f=fake({used:registration.SIGNUP_LIMITS.mail});
  assert.equal((await registration.register(input,f.deps)).status,429);
  assert.equal(f.sent.length,0);
});

test('a second mail to the same address within a minute is refused before Auth is asked',async()=>{
  const f=fake({recent:1});
  assert.equal((await registration.register(input,f.deps)).status,429);
  assert.equal(f.sent.length,0);
});

test('a live registration cannot be rewritten by a later unauthenticated call',async()=>{
  const f=fake();
  await registration.register(input,f.deps);
  assert.match(f.queries.find(q=>q.sql.startsWith('insert into learner_accounts.registrations')).sql,/where learner_accounts\.registrations\.expires_at<=now\(\)/);
});

function server({registered,account}){
  let handler;const calls=[],outside=[];
  const query=async sql=>{
    calls.push(sql);
    if(sql.startsWith('select 1 from auth.sessions'))return {rowCount:1,rows:[{}]};
    if(sql.startsWith('select user_id,membership'))return {rows:account||calls.some(s=>s.startsWith('insert into learner_accounts.accounts'))?[{user_id:user,membership:'free'}]:[]};
    if(sql.startsWith('select terms_version'))return {rows:registered?[{terms_version:'t',privacy_version:'p',observation:false}]:[]};
    if(sql.startsWith('select count(*)'))return {rows:[{n:0}]};
    return {rows:[],rowCount:0};
  };
  runInNewContext(read('supabase/functions/learner-account/index.mjs').replace(/^(?:import |assertOwnProject)[^\n]*\n/gm,''),
    {...registration,...players,allowedOrigins,isStatusRequest,maintenanceGate,URL,
      Deno:{env:{get:key=>({SUPABASE_URL:'https://auth.test',SUPABASE_ANON_KEY:'public-test',KAZU_GUARDIAN_SIGNING_SECRET:'mock-signing-secret'})[key]},serve:fn=>{handler=fn;}},
      pg:{Pool:class{on(){}async connect(){return {query,release(){}};}}},
      fetch:async url=>{outside.push(url);return new Response(JSON.stringify({id:user,email:'guardian@example.test',email_confirmed_at:'confirmed',is_anonymous:false}));},
      Response,Request,TextDecoder,TextEncoder,crypto:globalThis.crypto,AbortSignal,atob,console});
  const bearer='h.'+Buffer.from(JSON.stringify({sub:user,session_id:'33333333-3333-4333-8333-333333333333',amr:[{method:'password',timestamp:Math.floor(Date.now()/1000)}]})).toString('base64url')+'.s';
  const send=(body,signedIn=true)=>handler(new Request('https://auth.test/functions/v1/learner-account',{method:'POST',
    headers:{origin:'https://game.kazu-no-tobira.com',apikey:'public-test',...(signedIn?{authorization:'Bearer '+bearer}:{})},body:JSON.stringify(body)}));
  return {send,calls,outside};
}

test('a user who did not sign up through register can do nothing',async()=>{
  const direct=server({registered:false,account:false});
  const response=await direct.send({action:'initialize'});
  assert.equal(response.status,403);
  assert.equal((await response.json()).code,'registration_incomplete');
  assert.ok(!direct.calls.some(sql=>sql.startsWith('insert into')));
  const signedUp=server({registered:true,account:false});
  assert.equal((await signedUp.send({action:'initialize'})).status,200);
  assert.ok(signedUp.calls.some(sql=>sql.startsWith('insert into learner_accounts.agreements')));
});

test('register needs no sign-in; every other operation still does',async()=>{
  const s=server({registered:false,account:false});
  assert.equal((await s.send({action:'initialize'},false)).status,401);
  assert.equal((await s.send({action:'register',...input,birth_date:'2015-01-01'},false)).status,403);
  assert.equal((await s.send({action:'register',...input},false)).status,200);
});

test('ending other devices needs the guardian password check',async()=>{
  const s=server({registered:true,account:true});
  assert.equal((await s.send({action:'revoke-sessions'})).status,403);
  assert.ok(!s.outside.some(url=>url.includes('scope=others')));
});

test('the screen asks for the date of birth first and shows a child nothing else',()=>{
  const screen=read('account/screen.mjs'),html=read('account/index.html');
  assert.match(screen,/if\(id==='signup'&&!birthDate\)id='age-check';/);
  assert.match(screen,/if\(age<18\)\{show\('age-child'\);return;\}/);
  const child=html.slice(html.indexOf('<section id="age-child"'),html.indexOf('<section id="signup"'));
  assert.doesNotMatch(child,/<input|<form/);
  for(const name of ['agree_terms','confirm_privacy'])assert.match(html,new RegExp('name="'+name+'" required'));
  assert.match(html,/name="observation">/);
});
