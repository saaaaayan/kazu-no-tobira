import * as road from '../server/learner-road.mjs';
import { eventRecorder } from '../server/guest-activity.mjs';
import * as memberPlayRules from '../server/member-play.mjs';
import { playRound } from '../server/play.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
import {allowedOrigins} from '../server/environment.mjs';
import * as registration from '../server/account-registration.mjs';
import * as players from '../server/account-players.mjs';
import {isMaintenanceOwner,isStatusRequest,maintenanceGate,maintenanceState} from '../server/maintenance.mjs';
import {onlineQuestionReview} from '../server/online-question-review.mjs';
import {maintenancePermits,maintenanceResumeText,readMaintenanceAnswer} from '../src/domain/maintenance.web.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8').replaceAll('\r\n','\n');
const owner='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const origin='https://game.kazu-no-tobira.com';
const envOf=values=>({get:key=>values[key]});
const authAs=id=>async()=>new Response(JSON.stringify({id,email_confirmed_at:'confirmed',is_anonymous:false}));

test('the setting selects closing or stopped, and anything unknown stops',()=>{
  assert.deepEqual(maintenanceState(envOf({})),{mode:'open'});
  assert.deepEqual(maintenanceState(envOf({KAZU_MAINTENANCE:'  '})),{mode:'open'});
  assert.deepEqual(maintenanceState(envOf({KAZU_MAINTENANCE:'closing'})),{mode:'closing'});
  assert.deepEqual(maintenanceState(envOf({KAZU_MAINTENANCE:'stopped|2026-12-30T03:00+09:00'})),{mode:'stopped',resume:'2026-12-30T03:00+09:00'});
  assert.deepEqual(maintenanceState(envOf({KAZU_MAINTENANCE:'closed|tonight'})),{mode:'stopped'});
});

test('only the listed accounts, verified by Auth, pass; a bad list or an unverifiable one refuses everyone',async()=>{
  const check=(values,header,fetcher)=>isMaintenanceOwner(header,{env:envOf(values),backend:'https://auth.test',key:'k',fetcher});
  const set={KAZU_MAINTENANCE_OWNER_ID:owner};
  assert.equal(await check(set,'Bearer a.b.c',authAs(owner)),true);
  assert.equal(await check(set,'Bearer a.b.c',authAs(other)),false);
  assert.equal(await check(set,null,authAs(owner)),false);
  assert.equal(await check({},'Bearer a.b.c',authAs(owner)),false);
  assert.equal(await check({KAZU_MAINTENANCE_OWNER_ID:''},'Bearer a.b.c',authAs('')),false);
  assert.equal(await check(set,'Bearer a.b.c',async()=>new Response('{}',{status:401})),false);
  assert.equal(await check(set,'Bearer a.b.c',async()=>{throw new Error('offline');}),false);
  // The owner's administrator and test learner.
  const two={KAZU_MAINTENANCE_OWNER_ID:owner+', '+other};
  assert.equal(await check(two,'Bearer a.b.c',authAs(owner)),true);
  assert.equal(await check(two,'Bearer a.b.c',authAs(other)),true);
  assert.equal(await check(two,'Bearer a.b.c',authAs('44444444-4444-4444-8444-444444444444')),false);
  for(const bad of [owner+',',owner+',x',owner+' '+other,','])assert.equal(await check({KAZU_MAINTENANCE_OWNER_ID:bad},'Bearer a.b.c',authAs(owner)),false,bad);
  assert.deepEqual(maintenanceState({get(){throw new Error('unreadable');}}),{mode:'stopped'});
});

// Runs a real function source with a database that records every use.
function deploy(name,values,userId=other){
  let handler;const queries=[];
  const query=async sql=>{queries.push(sql);
    if(sql.startsWith('select 1 from auth.sessions'))return {rowCount:1,rows:[{}]};
    if(sql.startsWith('select user_id,membership'))return {rows:[{user_id:userId,membership:'test'}]};
    return {rowCount:0,rows:[]};};
  const source=read('supabase/functions/'+name+'/index.mjs').split('\n').filter(line=>!line.startsWith('import ')&&!line.startsWith('assertOwnProject')).join('\n');
  runInNewContext(source,{...registration,...players,...memberPlayRules,...road,playRound,eventRecorder,allowedOrigins,isStatusRequest,maintenanceGate:(request,options)=>maintenanceGate(request,{...options,fetcher:authAs(userId)}),
    Deno:{env:envOf({SUPABASE_URL:'https://auth.test',SUPABASE_ANON_KEY:'public-test',KAZU_GUARDIAN_SIGNING_SECRET:'mock-signing-secret',...values}),serve:fn=>{handler=fn;}},
    pg:{Pool:class{on(){}async connect(){return {query,release(){}};}}},fetch:authAs(userId),Response,Request,URL,TextDecoder,TextEncoder,crypto:globalThis.crypto,AbortSignal,atob,console});
  const bearer='h.'+Buffer.from(JSON.stringify({sub:userId,session_id:'33333333-3333-4333-8333-333333333333',amr:[]})).toString('base64url')+'.s';
  const call=(method,path,body)=>handler(new Request('https://auth.test/functions/v1/'+name+path,{method,headers:{origin,apikey:'public-test',authorization:'Bearer '+bearer,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}));
  return {call,queries,preflight:()=>handler(new Request('https://auth.test/functions/v1/'+name,{method:'OPTIONS',headers:{origin}}))};
}
const save={action:'save-progress',player_id:other,stage_id:'e3.n01',correct:9,perfect:false};

test('stopped: reads and writes of the learner and guest functions answer 503 without touching the database',async()=>{
  for(const name of ['learner-account','guest-activity']){
    const f=deploy(name,{KAZU_MAINTENANCE:'stopped|2026-12-30T03:00+09:00',KAZU_MAINTENANCE_OWNER_ID:owner});
    assert.equal((await f.preflight()).status,204);
    for(const response of [await f.call('GET',''),await f.call('POST','',save),await f.call('GET','?status=maintenance')]){
      assert.equal(response.status,503);
      assert.equal(response.headers.get('access-control-allow-origin'),origin);
      assert.deepEqual(await response.json(),{code:'maintenance',error:'メンテナンス中',resume:'2026-12-30T03:00+09:00'});
    }
    assert.equal(f.queries.length,0);
  }
});

test('stopped: the owner passes and nobody else does when the owner id is empty',async()=>{
  const f=deploy('learner-account',{KAZU_MAINTENANCE:'stopped',KAZU_MAINTENANCE_OWNER_ID:owner},owner);
  assert.deepEqual(await(await f.call('GET','?status=maintenance')).json(),{maintenance:'open',owner:true});
  assert.equal((await f.call('POST','',{action:'initialize'})).status,200);
  const none=deploy('learner-account',{KAZU_MAINTENANCE:'stopped'},owner);
  assert.equal((await none.call('POST','',{action:'initialize'})).status,503);
});

test('closing: a new quest is refused while the round being played can still be saved',async()=>{
  const f=deploy('learner-account',{KAZU_MAINTENANCE:'closing'});
  const quest=await f.call('POST','',{action:'preparation-start',grade:'preschool'});
  assert.equal(quest.status,409);
  assert.equal((await quest.json()).code,'maintenance_closing');
  // 404: it reached the ownership check of the save, which this fake database has no player for.
  assert.equal((await f.call('POST','',save)).status,404);
  // The next island of a quest already being played is not refused.
  assert.notEqual((await(await f.call('POST','',{action:'preparation-start',grade:'e1'})).json()).code,'maintenance_closing');
  assert.deepEqual(await(await f.call('GET','?status=maintenance')).json(),{maintenance:'closing'});
});

test('stopped: the review function refuses before administrator checks use the database',async()=>{
  let authenticated=0;
  const handler=onlineQuestionReview({store:{},auth:{authenticate:async()=>{authenticated++;return null;}},
    gate:request=>maintenanceGate(request,{env:envOf({KAZU_MAINTENANCE:'stopped'}),backend:'https://auth.test',key:'k'})});
  for(const method of ['GET','POST']){
    const response=await handler(new Request('https://auth.test/functions/v1/question-admin/reviews',{method,headers:{origin,authorization:'Bearer a.b.c'}}));
    assert.equal(response.status,503);
  }
  assert.equal(authenticated,0);
});

test('the screen reads the server answer and never moves on while it cannot reach it',()=>{
  assert.equal(readMaintenanceAnswer(503,{code:'maintenance',resume:'2026-12-30T03:00+09:00'}).mode,'stopped');
  assert.equal(readMaintenanceAnswer(503,{error:'x'}).mode,'unreachable');
  assert.equal(readMaintenanceAnswer(200,{maintenance:'closing'}).mode,'closing');
  // A function without the switch answers a status request with a plain refusal.
  assert.equal(readMaintenanceAnswer(401,{error:'x'}).mode,'open');
  assert.equal(readMaintenanceAnswer(403,{error:'管理者権限が必要です。'}).mode,'open');
  assert.equal(readMaintenanceAnswer(200,{maintenance:'open'}).mode,'open');
  for(const [status,body] of [[200,null],[200,{maintenance:'later'}],[403,{error:'Forbidden'}],[408,null],[429,null],[404,null]])
    assert.equal(readMaintenanceAnswer(status,body).mode,'unreachable',status+' '+JSON.stringify(body));
  assert.equal(maintenancePermits('closing','question'),true);
  assert.equal(maintenancePermits('closing','stage'),false);
  for(const step of ['question','stage']){assert.equal(maintenancePermits('stopped',step),false);assert.equal(maintenancePermits('unreachable',step),false);}
  assert.equal(maintenanceResumeText('2026-12-30T03:00+09:00'),'さいかいの よてい：12月30日 3:00ごろ');
  assert.equal(maintenanceResumeText(undefined),'');
});

// The account client against a server that can be stopped and resumed.
function accountClient(){
  const items=new Map(),server={state:'open',rows:new Map(),writes:0};
  const storage={getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)};
  const fetch=async(url,options)=>{
    if(url.includes('/auth/v1/token'))return new Response(JSON.stringify({access_token:'a',refresh_token:'r',expires_in:3600}));
    const body=JSON.parse(options.body);
    if(body.action!=='save-progress')return new Response(JSON.stringify({account:{user_id:owner},players:[]}));
    if(server.state==='stopped')return new Response(JSON.stringify({code:'maintenance'}),{status:503});
    if(server.state==='old')return new Response('{}',{status:400});
    if(server.state==='relogin')return new Response('{}',{status:403});
    const old=server.rows.get(body.stage_id);
    server.rows.set(body.stage_id,Math.max(old??0,body.correct));server.writes++;
    return new Response(JSON.stringify({progress:[]}));
  };
  const code=stripTypeScriptTypes(read('src/domain/learnerAccount.web.ts'),{mode:'strip'}).replace(/\bexport\s+/g,'');
  const open=()=>runInNewContext(code+';({loginLearner,saveLearnerResult,sendPendingLearnerResults,pendingLearnerResults,learnerResultWasRefused,onLearnerUnavailable})',
    {window:{localStorage:storage},navigator:{locks:{request:(_key,fn)=>fn()}},fetch,crypto:globalThis.crypto,TextEncoder,AbortSignal,URLSearchParams,Response});
  return {open,server,items};
}

test('a result interrupted by the stop stays on the device and is recorded exactly once after resume',async()=>{
  const {open,server,items}=accountClient(),result={user:owner,player:other,stage:'e1.forest',correct:9,perfect:false};
  const first=open();let refusals=0;first.onLearnerUnavailable(()=>refusals++);
  await first.loginLearner('a@example.test','password-password');
  server.state='stopped';
  await assert.rejects(first.saveLearnerResult(result));
  await assert.rejects(first.saveLearnerResult(result));
  assert.equal(refusals,2);
  assert.equal(first.pendingLearnerResults(owner,other).length,1);
  assert.doesNotMatch(items.get('kazu.learner.pending.v1'),/example|password|token/);
  // Reopened page, service resumed.
  server.state='open';
  const second=open();await second.loginLearner('a@example.test','password-password');
  assert.deepEqual({...await second.sendPendingLearnerResults(owner,other)},{sent:1,refused:0});
  assert.deepEqual({...await second.sendPendingLearnerResults(owner,other)},{sent:0,refused:0});
  assert.equal(server.writes,1);
  assert.equal(server.rows.get('e1.forest'),9);
  assert.equal(second.pendingLearnerResults(owner,other).length,0);
});

test('after resuming on the previous version, a result it will not accept is reported, not kept forever',async()=>{
  const {open,server}=accountClient(),result={user:owner,player:other,stage:'e1.forest',correct:9,perfect:false};
  const client=open();await client.loginLearner('a@example.test','password-password');
  server.state='stopped';await assert.rejects(client.saveLearnerResult(result));
  assert.equal((await client.sendPendingLearnerResults(owner,other)).refused,0);
  server.state='old';
  assert.deepEqual({...await client.sendPendingLearnerResults(owner,other)},{sent:0,refused:1});
  assert.equal(client.pendingLearnerResults(owner,other).length,0);
});

test('a result refused with "log in again" is kept, and two senders do not send it twice',async()=>{
  const {open,server}=accountClient(),result={user:owner,player:other,stage:'e1.forest',correct:9,perfect:false};
  const client=open();await client.loginLearner('a@example.test','password-password');
  server.state='relogin';await assert.rejects(client.saveLearnerResult(result));
  assert.equal((await client.sendPendingLearnerResults(owner,other)).refused,0);
  assert.equal(client.pendingLearnerResults(owner,other).length,1);
  server.state='open';
  const [a,b]=await Promise.all([client.sendPendingLearnerResults(owner,other),client.sendPendingLearnerResults(owner,other)]);
  assert.equal(a.sent+b.sent,1);
  assert.equal(server.writes,1);
});

// Two frames of the same origin running the screen module, with messages between them.
function frames(){
  const source=stripTypeScriptTypes(read('src/domain/maintenance.web.ts'),{mode:'strip'}).replace(/\bexport\s+/g,'');
  const requests=[],server={body:{maintenance:'open'},status:200};
  const make=name=>{
    const listeners={},win={location:{origin,hash:''},setInterval(){},addEventListener:(type,fn)=>{(listeners[type]??=[]).push(fn);}};
    win.parent=win;
    const element=()=>({style:{},setAttribute(){},getAttribute(){},append(){},addEventListener(){},remove(){},close(){},showModal(){},querySelector:()=>({})});
    const document={hidden:false,body:{append(){}},createElement:element,addEventListener(){},querySelectorAll:()=>win.children??[]};
    const fetch=async()=>{requests.push(name);return new Response(JSON.stringify(server.body),{status:server.status});};
    const api=runInNewContext(source+';({startMaintenanceGate,checkMaintenance})',{window:win,document,navigator:{onLine:true},fetch,AbortSignal,Response,Intl,Date,setTimeout,clearTimeout});
    return {win,api,listeners};
  };
  const top=make('top'),child=make('child');
  const deliver=(to,from)=>({postMessage:data=>queueMicrotask(()=>{for(const fn of to.listeners.message??[])fn({origin,data,source:from()});})});
  const childAsSeen=deliver(child,()=>parentAsSeen),parentAsSeen=deliver(top,()=>childAsSeen);
  child.win.parent=parentAsSeen;top.win.children=[{contentWindow:childAsSeen}];
  return {top,child,requests,server};
}

test('a child frame takes the answer from its parent, so only the parent asks the server',async()=>{
  const {top,child,requests,server}=frames(),options={statusURL:'https://auth.test/status',apikey:'k'};
  top.api.startMaintenanceGate(options);child.api.startMaintenanceGate(options);
  assert.equal(await child.api.checkMaintenance(true),'open');
  assert.deepEqual([...new Set(requests)],['top']);
  server.status=503;server.body={code:'maintenance'};
  assert.equal(await child.api.checkMaintenance(true),'stopped');
  assert.deepEqual([...new Set(requests)],['top']);
  assert.doesNotMatch(read('src/domain/maintenance.web.ts'),/postMessage\([^)]*[Tt]oken/);
});
