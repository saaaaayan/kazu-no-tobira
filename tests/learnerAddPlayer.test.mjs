import * as road from '../server/learner-road.mjs';
import * as memberPlayRules from '../server/member-play.mjs';
import { playRound } from '../server/play.mjs';
import { allowedOrigins } from '../server/environment.mjs';
import { isStatusRequest, maintenanceGate } from '../server/maintenance.mjs';
import * as registration from '../server/account-registration.mjs';
import * as players from '../server/account-players.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const server=read('supabase/functions/learner-account/index.mjs');
const owner='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const session='33333333-3333-4333-8333-333333333333';
function harness(initial=[1],options={}){
 const rows=initial.map(slot=>({user_id:owner,slot,id:'44444444-4444-4444-8444-00000000000'+slot,nickname:'既存',grade:'e1',start_grade:'e1',relation:'child',state:'active'}));
 rows.push({user_id:other,slot:1,id:'55555555-5555-4555-8555-000000000001',nickname:'他人',grade:'e2',start_grade:'e2',relation:'child',state:'active'});
 const calls=[];let handler;let permit=null;const account={kind:options.kind??'family',kind_pending:false,delete_requested_at:options.closingSince??null};const devices=new Map();const marks=new Map();
 const inTime=at=>!at||Date.now()-new Date(at).getTime()<30*86400000;
 const query=async(sql,args=[])=>{
   calls.push({sql,args});
   const own=()=>rows.find(r=>r.user_id===args[0]&&r.id===args[1]);
   if(sql.startsWith('select learner_accounts.purge_deletions()'))return {rows:[]};
   if(sql.startsWith('update learner_accounts.players set delete_requested_at=coalesce')){own().delete_requested_at??=new Date().toISOString();return {rowCount:1};}
   if(sql.startsWith('update learner_accounts.players set delete_requested_at=null')){const p=own();if(!p||!inTime(p.delete_requested_at))return {rowCount:0};p.delete_requested_at=null;return {rowCount:1};}
   if(sql.startsWith('update learner_accounts.accounts set delete_requested_at=coalesce')){account.delete_requested_at??=new Date().toISOString();return {rowCount:1};}
   if(sql.startsWith('update learner_accounts.accounts set delete_requested_at=null')){if(!inTime(account.delete_requested_at))return {rowCount:0};account.delete_requested_at=null;return {rowCount:1};}
   if(sql.startsWith('select delete_requested_at from learner_accounts.accounts'))return {rows:[account]};
   if(sql.startsWith('select kind,kind_pending,delete_requested_at'))return {rows:[account]};
   if(sql.startsWith("update learner_accounts.accounts set kind='family'")){Object.assign(account,{kind:'family',kind_pending:false});return {rowCount:1};}
   if(sql.startsWith('select delete_requested_at from learner_accounts.players'))return {rows:own()?[own()]:[]};
   if(sql.startsWith('select id,learner_id from learner_accounts.players'))return {rows:rows.filter(r=>r.user_id===args[0])};
   if(sql.startsWith('delete from learner_accounts.enrollment_permits where user_id=$1')&&args.length===1){permit=null;return {rowCount:1};}
   if(sql.startsWith('select 1 from auth.sessions'))return {rowCount:options.revoked?0:1};
   if(sql.startsWith('select 1 from learner_accounts.agreements'))return {rowCount:1,rows:[{}]};
   if(sql.startsWith('select learner_accounts.new_learner()'))return {rows:[{id:'learner'}]};
   // The password re-check itself is covered in accountPlayers.test.mjs.
   if(sql.startsWith('insert into learner_accounts.device_marks')){marks.set(args[0]+':'+args[1],args[2]);return {rowCount:1,rows:[]};}
  if(sql.startsWith('delete from learner_accounts.device_marks where user_id=$1 and mark_hash=$2')){marks.delete(args[0]+':'+args[1]);return {rowCount:1,rows:[]};}
  if(sql.startsWith('update learner_accounts.sessions s set device_kind=m.mode')){const mode=marks.get(args[1]+':'+args[2]);if(mode&&!devices.has(args[0]))devices.set(args[0],mode);return {rowCount:mode?1:0,rows:[]};}
  if(sql.startsWith("update learner_accounts.sessions set device_kind='shared'")){if(!devices.has(args[0]))devices.set(args[0],'shared');return {rowCount:1,rows:[]};}
  if(sql.startsWith('select device_kind from learner_accounts.sessions'))return {rows:devices.has(args[0])?[{device_kind:devices.get(args[0])}]:[]};
   if(sql.startsWith('insert into learner_accounts.sessions(session_id,user_id,device_kind)')){devices.set(args[0],args[2]);return {rowCount:1,rows:[]};}
   if(sql.startsWith('update learner_accounts.reauth_proofs'))return {rowCount:1,rows:[{}]};
   if(sql.startsWith('select relation from learner_accounts.players')||sql.startsWith('select relation,state from learner_accounts.players')){
     const p=rows.find(r=>r.user_id===args[0]&&r.id===args[1]);return {rowCount:p?1:0,rows:p?[p]:[]};
   }
   if(sql.startsWith('select q.id,q.stage_id,q.fingerprint,q.exact,v.payload')){
     const eligible=(options.prepRows??[]).filter(r=>r.active!==false&&(r.status==='ready'||(args[1]===true&&options.membership==='test'&&['unreviewed','verified'].includes(r.status)))&&args[0].includes(r.stage_id)&&(args.length===2||r.id===args[2]));
     return {rows:eligible};
   }
   if(sql.startsWith('select user_id,membership'))return {rows:options.noAccount?[]:[{user_id:owner,membership:options.membership??'free',...account}]};
   if(sql.startsWith('select membership,kind,kind_pending,delete_requested_at'))return {rows:[{membership:options.membership??'free',...account}]};
   if(sql.startsWith('select membership,delete_requested_at'))return {rows:[{membership:options.membership??'free',delete_requested_at:account.delete_requested_at}]};
   if(sql.startsWith('insert into learner_accounts.enrollment_permits')){
     permit={user_id:args[0],session_id:args[1],hash:args[2],mode:args[3],consumed_player_id:null};return {rowCount:1};
   }
   if(sql.startsWith('select mode,consumed_player_id from learner_accounts.enrollment_permits')){
     return {rows:permit&&permit.user_id===args[0]&&permit.session_id===args[1]&&permit.hash===args[2]&&!options.permitExpired?[permit]:[]};
   }
   if(sql.startsWith('update learner_accounts.enrollment_permits set consumed_player_id=')){
     if(!permit||permit.user_id!==args[0]||permit.session_id!==args[1]||permit.hash!==args[2]||permit.consumed_player_id)return {rowCount:0};
     permit.consumed_player_id=args[3];return {rowCount:1};
   }
   if(sql.startsWith('delete from learner_accounts.enrollment_permits')){
     if(permit&&permit.user_id===args[0]&&permit.session_id===args[1]&&permit.hash===args[2])permit=null;
     return {rowCount:1};
   }
   if(sql.startsWith('select slot,delete_requested_at from learner_accounts.players'))return {rows:rows.filter(r=>r.user_id===args[0]).map(r=>({slot:r.slot,delete_requested_at:r.delete_requested_at}))};
   if(sql.startsWith('select 1 from learner_accounts.players'))return {rowCount:rows.filter(r=>r.user_id===args[0]).length};
   if(sql.startsWith('insert into learner_accounts.players')){
      const [user_id,slot,nickname,grade,start_grade,relation]=args;
      assert.equal(user_id,owner);
      assert.ok((relation==='self'?slot===0:slot>=1&&slot<=3)&&!rows.some(r=>r.user_id===user_id&&r.slot===slot&&!r.delete_requested_at));
      rows.push({user_id,slot,id:'own-'+slot,nickname,grade,start_grade,relation,state:'active'});
      return {rowCount:1,rows:[{id:'own-'+slot}]};
   }
   if(sql.startsWith('select start_grade,grade,created_at,grade_updated_at,relation,birth_date::text as birth_date from learner_accounts.players')){
     const player=rows.find(r=>r.user_id===args[0]&&r.id===args[1]);
     return {rowCount:player?1:0,rows:player?[{start_grade:player.start_grade,grade:player.grade,created_at:player.created_at,grade_updated_at:player.grade_updated_at,relation:player.relation,birth_date:player.birth_date}]:[]};
   }
   if(sql.startsWith('select learner_accounts.restart_adventure')){const p=rows.find(r=>r.id===args[0]);Object.assign(p,{start_pending:args[1]===null,record_epoch:(p.record_epoch??0)+1,...(args[1]?{start_grade:args[1]}:{})});return {rowCount:1,rows:[{done:true}]};}
   if(sql.startsWith('select grade,grade_updated_at,created_at from learner_accounts.players')){const p=rows.find(r=>r.user_id===args[0]&&r.id===args[1]);return {rowCount:p?1:0,rows:p?[p]:[]};}
   if(sql.startsWith('select record_epoch,start_grade,start_pending,pin_hash,pin_version,relation,state,learner_id,delete_requested_at from learner_accounts.players')){
     const p=rows.find(r=>r.user_id===args[0]&&r.id===args[1]);return {rowCount:p?1:0,rows:p?[p]:[]};
   }
   if(sql.startsWith('update learner_accounts.players set pin_hash=')){
     const p=rows.find(r=>r.user_id===args[0]&&r.id===args[1]);if(!p)return {rowCount:0,rows:[]};
     Object.assign(p,{pin_hash:args[2],pin_version:args[3],pin_failures:0,pin_locked_until:null});return {rowCount:1,rows:[{id:p.id}]};
   }
   if(sql.startsWith('update learner_accounts.players set pin_failures=')){
     const p=rows.find(r=>r.user_id===args[0]&&r.id===args[1]);if(!p)return {rowCount:0};
     Object.assign(p,{pin_failures:args[2]??0,pin_locked_until:args[3]??null});return {rowCount:1};
   }
   if(sql.startsWith('select id,slot,nickname')&&sql.includes('and id=$2')){
     const p=rows.find(r=>r.user_id===args[0]&&r.id===args[1]);return {rowCount:p?1:0,rows:p?[p]:[]};
   }
   if(sql.startsWith('update learner_accounts.players set nickname=')){
     const [user_id,id,nickname,grade]=args;
     assert.equal(args.length,sql.includes('grade_updated_at=now()')?4:3);
     const player=rows.find(r=>r.user_id===user_id&&r.id===id);
     if(!player)return {rowCount:0,rows:[]};
     Object.assign(player,{nickname});
     if(sql.includes('grade_updated_at=now()'))Object.assign(player,{grade,grade_updated_at:new Date().toISOString()});
     return {rowCount:1,rows:[{id}]};
   }
   if(sql.startsWith('delete from learner_accounts.players')){
     assert.equal(args.length,2);
     const i=rows.findIndex(r=>r.user_id===args[0]&&r.id===args[1]);
     if(i<0)return {rowCount:0,rows:[]};
     const [deleted]=rows.splice(i,1);return {rowCount:1,rows:[{id:deleted.id}]};
   }
   if(sql.startsWith('select id,slot,nickname'))return {rows:rows.filter(r=>r.user_id===args[0]).sort((a,b)=>a.slot-b.slot)};
   return {rows:[],rowCount:0};
 };
 const context={Deno:{env:{get:key=>key==='SUPABASE_URL'?'https://auth.test':key==='SUPABASE_ANON_KEY'?'public-test':key==='KAZU_GUARDIAN_SIGNING_SECRET'?'mock-signing-secret-not-for-production':undefined},serve:fn=>{handler=fn;}},pg:{Pool:class{on(){}async connect(){return {query,release(){}}}}},fetch:async(url,opts)=>{
   if(url.includes('/auth/v1/token')){
     const data=JSON.parse(opts.body);
     return data.password==='guardian-password'?new Response(JSON.stringify({user:{id:owner},access_token:'temporary-token'})):new Response('{}',{status:400});
   }
   if(url.includes('/auth/v1/logout'))return new Response('{}');
   return new Response(JSON.stringify({id:owner,email:'guardian@example.test',email_confirmed_at:'confirmed',is_anonymous:false}));
 },Response,TextDecoder,TextEncoder,crypto:globalThis.crypto,AbortSignal,atob,console};
 context.allowedOrigins = allowedOrigins;
 Object.assign(context,{isStatusRequest,maintenanceGate,URL,...registration,...players,...memberPlayRules,...road,playRound});
 runInNewContext(server.replace(/^(?:import |assertOwnProject)[^\n]*\n/gm,''),context);
 const bearer=(sid=session)=>'header.'+Buffer.from(JSON.stringify({sub:owner,session_id:sid,amr:[{method:'password',timestamp:Math.floor(Date.now()/1000)-(options.recent?0:3600)}]})).toString('base64url')+'.signature';
 const sendRaw=(data,authenticated=true,sid=session)=>handler(new Request('https://auth.test/functions/v1/learner-account',{method:'POST',headers:{origin:'https://game.kazu-no-tobira.com',apikey:'public-test',...(authenticated?{authorization:'Bearer '+bearer(sid)}:{})},body:JSON.stringify(data)}));
 const unlock=async()=>{const r=await sendRaw({action:'parent-unlock',password:'guardian-password'});return (await r.json()).grant;};
 const enroll=async(data,parent_grant,authenticated=true)=>{
   const begun=await sendRaw({action:'enrollment-begin',mode:data.action,...(parent_grant?{parent_grant}:{})},authenticated);
   if(begun.status!==200)return begun;
   const {enrollment_grant}=await begun.json();
   return sendRaw({...asChild(data),enrollment_grant},authenticated);
 };
 const send=async(data,authenticated=true)=>data.action==='add-player'
   ?enroll(data,authenticated&&!options.revoked&&!options.noAccount?await unlock():undefined,authenticated):sendRaw(data,authenticated);
 return {send,sendRaw,enroll,unlock,rows,calls};
}
const input={action:'add-player',nickname:'二人目',grade:'e2',start_grade:'e2'};
const proof={proof_id:'77777777-7777-4777-8777-777777777777',operation_id:'88888888-8888-4888-8888-888888888888'};
const asChild=data=>({relation:'child',birth_date:'2018-05-01',consent_version:players.CONSENT_VERSION,...proof,...data});
test('parent-verified family may add two players; fourth is rejected',async()=>{
 const h=harness();
 const response=await h.send({...input,user_id:other,slot:99});
 assert.equal(response.status,200);
 assert.equal((await response.json()).players.length,2);
 assert.equal((await h.send({...input,nickname:'三人目'})).status,200);
 assert.equal((await h.send(input)).status,409);
 assert.deepEqual(h.rows.filter(r=>r.user_id===owner).map(r=>r.slot),[1,2,3]);
 assert.equal(h.rows.find(r=>r.user_id===other).nickname,'他人');
 assert.ok(h.calls.findIndex(c=>c.sql.includes('pg_advisory_xact_lock'))<h.calls.findIndex(c=>c.sql.startsWith('select slot')));
});
test('first available slot reused; invalid data, missing account and revoked sessions rejected',async()=>{
 const h=harness([1,3]);assert.equal((await h.send(input)).status,200);
 assert.equal(h.rows.find(r=>r.nickname==='二人目').slot,2);
 for(const patch of [{nickname:''},{nickname:'a'.repeat(25)},{grade:'bad'},{start_grade:'adult'}])assert.equal((await harness().send({...input,...patch})).status,400);
 assert.equal((await harness().send(input,false)).status,401);
 assert.equal((await harness([1],{revoked:true}).sendRaw({action:'parent-unlock',password:'guardian-password'})).status,401);
 assert.equal((await harness([1],{noAccount:true}).send(input)).status,403);
 assert.equal((await harness([]).send(input)).status,200);
});
test('separate popup displays available slots, avoids duplicate writes after failure and never stores learning data',()=>{
 const html=read('account/index.html'),screen=read('account/screen.mjs'),client=read('src/domain/learnerAccount.web.ts');
 assert.match(html,/id="add-player-form"/);
 assert.match(html,/id="cancel-add-player"/);
 assert.match(screen,/byId\('open-add-player'\).hidden=children>=3&&hasSelf/);
 assert.match(screen,/\['players','kid-exit','parent-auth','parent-menu','change-password','add-player','edit-player','delete-player','restart-adventure','delete-account'\].includes\(id\)/);
 assert.match(screen,/await finishLearnerEnrollment\(mode,/);
 assert.match(screen,/await showAccount\(result,false\);\s*try\{await launchPlayer\(created\)/);
 assert.match(client,/action:mode,\.\.\.player,[^]*?enrollment_grant:grant/);
 assert.doesNotMatch(screen,/localStorage|sessionStorage|innerHTML/);
});

test('parent grant requires correct password and cannot be forged',async()=>{
 const h=harness();
 assert.equal((await h.sendRaw(input)).status,403);
 assert.equal((await h.sendRaw({action:'parent-unlock',password:'wrong'})).status,403);
 const grant=await h.unlock();assert.match(grant,/^\d{10}\.[0-9a-f]{64}$/);
 const begin={action:'enrollment-begin',mode:'add-player'};
 assert.equal((await h.sendRaw({...begin,parent_grant:grant.slice(0,-1)+(grant.endsWith('0')?'1':'0')})).status,403);
 assert.equal((await h.sendRaw({...begin,parent_grant:'1000000000.'+grant.split('.')[1]})).status,403);
 // Naming a parent grant is no longer enough to create a player.
 assert.equal((await h.sendRaw({...asChild(input),parent_grant:grant})).status,403);
 assert.equal((await h.enroll(input,grant)).status,200);
});

test('guardian can update only own profile fields, preserving IDs, slots and progress',async()=>{
 const h=harness([1,2,3]),grant=await h.unlock();
 const player=h.rows[0],id=player.id;
 const input={action:'update-player',player_id:id,nickname:'変更後'};
 assert.equal((await h.sendRaw(input)).status,403);
 assert.equal((await h.sendRaw({...input,parent_grant:grant,player_id:h.rows.at(-1).id})).status,404);
 for(const patch of [{nickname:''},{grade:'bad'},{start_grade:'adult'},{player_id:'invalid'}])assert.equal((await h.sendRaw({...input,parent_grant:grant,...patch})).status,400);
 assert.equal((await h.sendRaw({...input,parent_grant:grant,start_grade:'j1'})).status,400);
 assert.equal((await h.sendRaw({...input,parent_grant:grant,grade:'graduated'})).status,400);
 assert.equal(player.start_grade,'e1');assert.equal(player.nickname,'既存');
 assert.equal((await h.sendRaw({...input,parent_grant:grant,grade:'e1'})).status,200);
 assert.equal((await h.sendRaw({...input,parent_grant:grant,start_grade:'e1'})).status,200);
 const response=await h.sendRaw({...input,parent_grant:grant,user_id:other,slot:99});
 assert.equal(response.status,200);
 assert.equal((await response.json()).players.length,3);
 assert.equal(player.id,id);assert.equal(player.slot,1);assert.equal(player.user_id,owner);
 assert.equal(player.nickname,'変更後');assert.equal(player.grade,'e1');assert.equal(player.start_grade,'e1');
 assert.equal((await h.sendRaw({...input,parent_grant:grant,grade:'e2'})).status,200);
 assert.equal(player.grade,'e2');assert.equal(player.start_grade,'e1');assert.ok(player.grade_updated_at);
 const adjusted=player.grade_updated_at;
 assert.equal((await h.sendRaw({...input,nickname:'再変更',parent_grant:grant})).status,200);
 assert.equal(player.grade_updated_at,adjusted);assert.equal(player.grade,'e2');
 assert.equal(h.rows.at(-1).nickname,'他人');
 assert.ok(!h.calls.some(c=>/stage_progress|delete from/i.test(c.sql)));
});
test('profile editor is guardian-only and keeps the start grade independent of the school grade',()=>{
 const screen=read('account/screen.mjs'),html=read('account/index.html'),client=read('src/domain/learnerAccount.web.ts');
 assert.match(html,/id="edit-player-form"/);assert.match(html,/開始学年はプレイヤー登録時に決まり、あとから変更できません/);
 const edit=html.split('<form id="edit-player-form">')[1].split('</form>')[0];
 assert.doesNotMatch(edit,/name="start_grade"/);assert.match(edit,/id="edit-start-grade"/);assert.match(edit,/select name="grade"/);
 assert.match(screen,/function openEditPlayer\(id\)[\s\S]*?if\(!hasParentGrant\(\)\)/);
 assert.match(screen,/const enrollmentForms=\[byId\('player-form'\),byId\('add-player-form'\)\]/);
 assert.match(screen,/if\(profileNeedsReload\(player\)\)void run\(\(\)=>launchPlayer\(player\)\)/);
 assert.match(client,/action:'update-player',nickname:player.nickname,\.\.\.\(player.grade===undefined\?\{\}:\{grade:player.grade\}\),player_id:id,parent_grant:parentGrant/);
 const migration=read('supabase/migrations/20261202082010_learner_player_profile_update.sql');
 assert.match(migration,/grant update\(nickname,grade,start_grade\)/);
 assert.match(migration,/using \(user_id::text = current_setting[\s\S]*with check \(user_id::text = current_setting/);
});

test('database role cannot update the fixed start grade after enrollment',()=>{
 const sql=read('supabase/migrations/20261202094407_learner_start_grade_immutable.sql');
 assert.match(sql,/revoke update\(start_grade\) on learner_accounts.players from kazu_learner_api/);
 assert.match(server,/update learner_accounts.players set nickname=\$3 where user_id=\$1 and id=\$2/);
});

test('school promotion uses April 1 JST, catches missed years and does not alter start grades',()=>{
 const code=readFileSync(new URL('../server/learner-road.mjs',import.meta.url),'utf8').replace(/^export /gm,'')+server.slice(server.indexOf('function schoolYear'),server.indexOf('function learnerResultAllowed'));
 const grade=runInNewContext(code+';currentLearnerGrade',{Date,Number});
 const enrollment='2026-12-02T09:00:00Z';
 assert.equal(grade('e1',enrollment,'2027-03-31T14:59:59Z'),'e1');
 assert.equal(grade('e1',enrollment,'2027-03-31T15:00:00Z'),'e2');
 assert.equal(grade('e1',enrollment,'2030-04-01T00:00:00Z'),'e5');
 assert.equal(grade('e6',enrollment,'2027-04-01T00:00:00Z'),'j1');
 assert.equal(grade('j3',enrollment,'2027-04-01T00:00:00Z'),'h1');
 assert.equal(grade('h3',enrollment,'2027-04-01T00:00:00Z'),'graduated');
 for(const fixed of ['preschool','adult','other'])assert.equal(grade(fixed,enrollment,'2030-04-01T00:00:00Z'),fixed);
 assert.equal(grade('e1','2027-03-31T15:00:00Z','2027-04-01T00:00:00Z'),'e1');
 assert.equal(grade('e1',enrollment,'2025-04-01T00:00:00Z'),'e1');
});

test('manual correction resets only the school-grade baseline',()=>{
 const code=readFileSync(new URL('../server/learner-road.mjs',import.meta.url),'utf8').replace(/^export /gm,'')+server.slice(server.indexOf('function schoolYear'),server.indexOf('function learnerResultAllowed'));
 const grade=runInNewContext(code+';currentLearnerGrade',{Date,Number});
 const correction='2027-04-01T00:00:00Z';
 assert.equal(grade('h1',correction,'2027-12-02T00:00:00Z'),'h1');
 assert.equal(grade('h1',correction,'2028-03-31T15:00:00Z'),'h2');
 const sql=read('supabase/migrations/20261202095131_learner_grade_promotion_baseline.sql');
 assert.match(sql,/grant update\(grade_updated_at\)/);
 assert.match(server,/grade_updated_at\?\?player.created_at/);
});

test('deleting a child is only booked: it stops playing, frees its place and cannot be taken back',async()=>{
 const h=harness([1,2,3]),grant=await h.unlock(),id=h.rows[1].id;
 const input={action:'delete-player',player_id:id,confirm:true,...proof};
 assert.equal((await h.sendRaw(input)).status,403);
 assert.equal((await h.sendRaw({...input,parent_grant:grant,confirm:false})).status,400);
 assert.equal((await h.sendRaw({...input,parent_grant:grant,player_id:'invalid'})).status,400);
 assert.equal((await h.sendRaw({...input,parent_grant:grant,player_id:h.rows.at(-1).id})).status,404);
 const r=await h.sendRaw({...input,parent_grant:grant,user_id:other});
 assert.equal(r.status,200);
 // Gone from the screen at once, while its row stays for 30 days.
 const body=await r.json();assert.ok(!body.players.some(p=>p.id===id));assert.equal(body.account.removed_children,1);
 assert.equal(h.rows.length,4);assert.ok(h.rows.find(x=>x.id===id).delete_requested_at);
 assert.ok(!h.calls.some(c=>/delete from learner_accounts.players/.test(c.sql)));
 const refused=await h.sendRaw({action:'select-player',player_id:id});
 assert.equal(refused.status,403);assert.equal((await refused.json()).code,'player_deleting');
 assert.equal((await h.sendRaw({action:'load-progress',player_id:id})).status,403);
 assert.equal((await h.sendRaw({action:'set-player-pin',player_id:id,pin:'1234',parent_grant:grant})).status,409);
 assert.equal((await h.sendRaw({action:'update-player',player_id:id,nickname:'変更',parent_grant:grant})).status,409);
 // Its place is free at once: the next child takes the same number, and three is still the limit.
 const next={action:'add-player',nickname:'つぎの子',grade:'e2',start_grade:'e2'};
 const added=await h.send(next);assert.equal(added.status,200);
 const after=await added.json();assert.equal(after.players.length,3);assert.equal(after.account.removed_children,1);
 assert.equal(h.rows.find(x=>x.nickname==='つぎの子').slot,2);assert.ok(h.rows.find(x=>x.id===id).delete_requested_at);
 assert.equal((await h.send({...next,nickname:'四人目'})).status,409);
 // A brother or sister plays on.
 assert.equal((await h.sendRaw({action:'select-player',player_id:h.rows[0].id})).status,200);
 // Nobody can take a deletion back.
 const back=await h.sendRaw({action:'restore-player',player_id:id,parent_grant:grant});
 assert.equal(back.status,400);assert.ok(h.rows.find(x=>x.id===id).delete_requested_at);
});
test('a closing account shows its date and can be taken back, and does nothing else',async()=>{
 const h=harness([1]),grant=await h.unlock(),id=h.rows[0].id;
 const close={action:'delete-account',confirm:true,parent_grant:grant,...proof};
 assert.equal((await h.sendRaw({...close,parent_grant:undefined})).status,403);
 assert.equal((await h.sendRaw({...close,confirm:false})).status,400);
 const r=await h.sendRaw(close);assert.equal(r.status,200);
 assert.ok((await r.json()).account.delete_at);
 for(const blocked of [{action:'select-player',player_id:id},{action:'load-progress',player_id:id},{action:'delete-player',player_id:id,confirm:true,parent_grant:grant,...proof},{action:'enrollment-begin',mode:'add-player',parent_grant:grant},{action:'preparation-ready'},{action:'deletion-preview',parent_grant:grant}]){
  const res=await h.sendRaw(blocked);assert.equal(res.status,403,blocked.action);assert.equal((await res.json()).code,'account_deleting',blocked.action);
 }
 const seen=await h.sendRaw({action:'initialize'});assert.equal(seen.status,200);assert.ok((await seen.json()).account.delete_at);
 const back=await h.sendRaw({action:'cancel-withdrawal',parent_grant:grant});
 assert.equal(back.status,200);assert.equal((await back.json()).account.delete_at,null);
 assert.equal((await h.sendRaw({action:'select-player',player_id:id})).status,200);
 assert.ok(h.calls.some(c=>c.sql==='select learner_accounts.purge_deletions()'));
 assert.equal((await h.sendRaw(close)).status,200);
 for(const blocked of [{action:'revoke-sessions',parent_grant:grant},{action:'reauth',password:'guardian-password',operation:'delete-player',target:id,content:{},operation_id:proof.operation_id},{action:'change-password',current_password:'guardian-password',password:'another-password'}]){
  const res=await h.sendRaw(blocked);assert.equal(res.status,403,blocked.action);assert.equal((await res.json()).code,'account_deleting',blocked.action);
 }
});
test('what would be lost is listed before the password is asked for',async()=>{
 const h=harness([1,2]),grant=await h.unlock();
 assert.equal((await h.sendRaw({action:'deletion-preview'})).status,403);
 const r=await h.sendRaw({action:'deletion-preview',parent_grant:grant});assert.equal(r.status,200);
 const body=await r.json();assert.equal(body.records.length,2);assert.ok(body.records.every(x=>x.stages===0));assert.ok(body.delete_at);
});
test('the deletion screens show the date and the way back and stop only the deleted player',()=>{
 const html=read('account/index.html'),screen=read('account/screen.mjs'),client=read('src/domain/learnerAccount.web.ts');
 for(const id of ['delete-player-summary','delete-account-list','delete-account-date','withdrawing-date'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(html,/id="delete-player-form">\s*<label>アカウントのパスワード/);
 assert.match(screen,/function openDeletePlayer\(id\)[\s\S]*?if\(!hasParentGrant\(\)\)[\s\S]*?previewLearnerDeletion[\s\S]*?show\('delete-player'\)/);
 assert.match(screen,/function detachDeletedPlayer\(id\)[\s\S]*?if\(activePlayer===id\)[\s\S]*?replaceChildren\(\)/);
 assert.match(client,/reauthLearner\(password,'delete-player',id,\{\}\);\s*return playerOperation\('delete-player',\{player_id:id,parent_grant:parentGrant,confirm:true,\.\.\.proof\}\)/);
 const migration=read('supabase/migrations/20270101200000_account_deletion.sql');
 assert.equal((migration.match(/interval '30 days'/g)||[]).length,2);
 assert.match(migration,/exists \(select 1 from question_catalog\.administrators/);
 assert.match(migration,/revoke all on function learner_accounts\.purge_deletions\(\) from public, anon, authenticated, service_role/);
});

test('optional PIN requires guardian, accepts leading zero, never exposes hash, and gates progress',async()=>{
 const h=harness([1,2]),id=h.rows[0].id,otherId=h.rows[1].id,grant=await h.unlock();
 const set={action:'set-player-pin',player_id:id,pin:'0123'};
 const select={action:'select-player',player_id:id};
 const progress={action:'load-progress',player_id:id};
 assert.equal((await h.sendRaw(select)).status,200);
 assert.equal((await h.sendRaw(set)).status,403);
 assert.equal((await h.sendRaw({...set,pin:'123',parent_grant:grant})).status,400);
 assert.equal((await h.sendRaw({...set,player_id:h.rows.at(-1).id,parent_grant:grant})).status,404);
 const r=await h.sendRaw({...set,parent_grant:grant});assert.equal(r.status,200);
 const data=await r.json();assert.equal(data.players[0].pin_required,true);assert.equal(data.players[1].pin_required,false);
 assert.equal(Object.hasOwn(data.players[0],'pin_hash'),false);
 assert.notEqual(h.rows[0].pin_hash,'0123');assert.match(h.rows[0].pin_hash,/^[a-f0-9]{64}$/);
 assert.equal((await h.sendRaw(select)).status,403);
 assert.equal((await h.sendRaw(progress)).status,403);
 assert.equal((await h.sendRaw({...progress,action:'save-progress',stage_id:'e3.n01',correct:8,perfect:false})).status,403);
 assert.equal((await h.sendRaw({...select,pin:'9999'})).status,403);
 const unlocked=await h.sendRaw({...select,pin:'0123'});assert.equal(unlocked.status,200);
 const access=(await unlocked.json()).player_grant;assert.match(access,/^\d{10}\.[a-f0-9]{64}$/);
 assert.equal((await h.sendRaw({...progress,player_grant:access})).status,200);
 assert.equal((await h.sendRaw({...progress,player_grant:access.slice(0,-1)+(access.endsWith('0')?'1':'0')})).status,403);
 assert.equal((await h.sendRaw({action:'set-player-pin',player_id:otherId,pin:'4567',parent_grant:grant})).status,200);
 assert.equal((await h.sendRaw({...progress,player_id:otherId,player_grant:access})).status,403);
 assert.equal((await h.sendRaw({...set,pin:'5678',parent_grant:grant})).status,200);
 assert.equal((await h.sendRaw({...progress,player_grant:access})).status,403);
 assert.equal((await h.sendRaw({...select,pin:'5678'})).status,200);
 assert.equal((await h.sendRaw({...set,pin:null,parent_grant:grant})).status,200);
 assert.equal((await h.sendRaw(progress)).status,200);
 assert.equal((await h.sendRaw(select)).status,200);
});
test('five bad PINs lock the player across requests and guardian reset clears lock',async()=>{
 const h=harness(),id=h.rows[0].id,grant=await h.unlock(),set={action:'set-player-pin',player_id:id,pin:'0123',parent_grant:grant};
 assert.equal((await h.sendRaw(set)).status,200);
 for(let i=0;i<5;i++)assert.equal((await h.sendRaw({action:'select-player',player_id:id,pin:'1111'})).status,i===4?429:403);
 assert.equal((await h.sendRaw({action:'select-player',player_id:id,pin:'0123'})).status,429);
 assert.equal(h.rows[0].pin_failures,5);assert.ok(h.rows[0].pin_locked_until);
 assert.equal((await h.sendRaw(set)).status,200);
 assert.equal((await h.sendRaw({action:'select-player',player_id:id,pin:'0123'})).status,200);
});
test('PIN UI keeps credentials out of storage and requires four digits',()=>{
 const html=read('account/index.html'),screen=read('account/screen.mjs'),client=read('src/domain/learnerAccount.web.ts');
 assert.match(html,/id="pin-entry-form"/);assert.match(html,/id="player-pin-form"/);
 assert.match(html,/inputmode="numeric" pattern="\[0-9\]\{4\}"/);
 assert.match(screen,/if\(!hasParentGrant\(\)\)\{show\('parent-auth'\);return;\}/);
 assert.match(screen,/await loadLearnerProgress\(player,activeGrant\)/);
 assert.match(client,/action:'set-player-pin'/);
 assert.match(client,/action:'select-player'/);
 assert.doesNotMatch(screen,/localStorage|sessionStorage|innerHTML/);
});

const prepGrades=['preschool','e1','e2','e3','e4','e5','e6','j1','j2','j3','h1','h2','h3'];
const prepRows=()=>prepGrades.flatMap((g,i)=>Array.from({length:7},(_,j)=>({id:g+'-fixture-'+j,stage_id:g==='e1'?'e1.n04':g+'.n01',fingerprint:(i*10+j+1).toString(16).padStart(64,'0'),exact:g+'-fixture-'+j,status:'ready',active:true,payload:g==='preschool'?{type:'choice',prompt:'かぞえてね',question:'まるは いくつ？',choices:['1','2','3'],answer:'2',diagram:{kind:'countingBoard',rows:[{tokens:['dot','dot']}],guide:true}}:{type:'number',prompt:'数字で答えてね',question:'2+3',answer:'5'}})));
test('preparation readiness fails closed on missing, duplicate, inactive and unsupported questions',async()=>{
 for(const rows of [[],prepRows().slice(1),prepRows().map((r,i)=>i===0?{...r,status:'verified'}:r),prepRows().map((r,i)=>i===0?{...r,active:false}:r),prepRows().map((r,i,a)=>i===0?{...r,exact:a[1].exact}:r),prepRows().map((r,i)=>i===0?{...r,payload:{...r.payload,diagram:{kind:'unsupported'}}}:r)]){
   const h=harness([1],{prepRows:rows});
   const r=await h.sendRaw({action:'preparation-ready'});assert.equal(r.status,200);assert.equal((await r.json()).available,false);
   assert.equal((await h.sendRaw({action:'preparation-start',grade:'preschool'})).status,409);
 }
});
test('approved preparation decks contain no solutions, grade server-side, and never write learner data',async()=>{
 const h=harness([1],{prepRows:prepRows()});
 assert.equal((await h.sendRaw({action:'preparation-ready'},false)).status,401);
 assert.equal((await(await h.sendRaw({action:'preparation-ready'})).json()).available,true);
 const response=await h.sendRaw({action:'preparation-start',grade:'preschool'});assert.equal(response.status,200);
 const deck=await response.json();assert.equal(deck.grade,'preschool');assert.equal(deck.questions.length,7);
 assert.equal(new Set(deck.questions.map(q=>q.id)).size,7);
 const card=deck.questions[0];assert.deepEqual(card.tokens,['dot','dot']);
 assert.equal(Object.hasOwn(card,'answer'),false);assert.equal(Object.hasOwn(card,'payload'),false);
 assert.equal(Object.hasOwn(card,'fingerprint'),false);
 const answer={action:'preparation-answer',question_id:card.id,question_token:card.question_token,answer:'2'};
 assert.equal((await(await h.sendRaw(answer)).json()).correct,true);
 assert.equal((await(await h.sendRaw({...answer,answer:'1'})).json()).correct,false);
 assert.equal((await h.sendRaw({...answer,answer:'xyz'})).status,400);
 assert.equal((await h.sendRaw({...answer,question_id:deck.questions[1].id})).status,409);
 const n=(await(await h.sendRaw({action:'preparation-start',grade:'h3'})).json()).questions[0];
 assert.equal((await(await h.sendRaw({action:'preparation-answer',question_id:n.id,question_token:n.question_token,answer:'５'})).json()).correct,true);
 assert.equal((await h.sendRaw({action:'preparation-start',grade:'sage'})).status,400);
 assert.equal(h.rows.length,2);
 assert.ok(!h.calls.some(x=>/^(insert|update|delete) /i.test(x.sql)));
 assert.equal((await harness([1],{prepRows:prepRows(),revoked:true}).sendRaw({action:'preparation-ready'})).status,401);
});

test('long enrollment can obtain a fresh guardian grant without weakening first-player or add-player authorization',async()=>{
 const h=harness([]);
 const first={action:'first-player',nickname:'初回',grade:'e2',start_grade:'e2'};
 const stale=await h.enroll(first);assert.equal(stale.status,403);assert.equal((await stale.json()).code,'enrollment_parent_required');
 const grant=await h.unlock();
 const registered=await h.enroll(first,grant);assert.equal(registered.status,200);
 assert.equal((await registered.json()).players[0].start_grade,'e2');
 assert.equal((await h.enroll(first,grant)).status,409);
 const added={action:'add-player',nickname:'追加',grade:'e2',start_grade:'e2'};
 for(const direct of [added,{...added,parent_grant:grant}]){
   const denied=await h.sendRaw(direct);assert.equal(denied.status,403);assert.equal((await denied.json()).code,'enrollment_parent_required');
 }
 assert.equal((await h.enroll(added,grant)).status,200);
});

test('only server-assigned test membership can try unreviewed stage-01 questions',async()=>{
 const drafts=prepRows().map(r=>({...r,status:'unreviewed'}));
 const ordinary=harness([1],{prepRows:drafts});
 assert.deepEqual(await(await ordinary.sendRaw({action:'preparation-ready',preview:true,membership:'test'})).json(),{available:false,preview:false});
 assert.equal((await ordinary.sendRaw({action:'preparation-start',grade:'preschool',preview:true,membership:'test'})).status,409);
 const tester=harness([1],{membership:'test',prepRows:drafts});
 assert.deepEqual(await(await tester.sendRaw({action:'preparation-ready'})).json(),{available:true,preview:true});
 const response=await tester.sendRaw({action:'preparation-start',grade:'preschool'});
 assert.equal(response.status,200);const result=await response.json();assert.equal(result.preview,true);
 const card=result.questions[0];assert.deepEqual([...card.choices].sort(),['1','2','3']);assert.equal(Object.hasOwn(card,'answer'),false);
 const payload={action:'preparation-answer',question_id:card.id,question_token:card.question_token,answer:'2'};
 assert.equal((await(await tester.sendRaw(payload)).json()).correct,true);
 assert.equal((await ordinary.sendRaw({...payload,preview:true,membership:'test'})).status,409);
 for(const status of ['needs_work','rejected']){
  const h=harness([1],{membership:'test',prepRows:drafts.map((r,i)=>i===0?{...r,status}:r)});
  assert.equal((await(await h.sendRaw({action:'preparation-ready'})).json()).available,false);
 }
 assert.ok(!tester.calls.some(x=>/^(insert|update|delete) /i.test(x.sql)));
});

test('one-time enrollment permit survives the general guardian grant expiry and is not reusable for another creation',async()=>{
 const h=harness(),grant=await h.unlock();
 const started=await h.sendRaw({action:'enrollment-begin',mode:'add-player',parent_grant:grant});
 assert.equal(started.status,200);
 const {enrollment_grant}=await started.json();
 assert.match(enrollment_grant,/^[0-9a-f]{64}$/);
 const expired='1000000000.'+grant.split('.')[1];
 const draft={...asChild(input),enrollment_grant,parent_grant:expired};
 const first=await h.sendRaw(draft);assert.equal(first.status,200);
 const registered=await first.json();assert.equal(registered.created_player_id,'own-2');
 const repeated=await h.sendRaw({...draft,nickname:'再送'});assert.equal(repeated.status,200);
 assert.equal((await repeated.json()).created_player_id,registered.created_player_id);
 assert.equal(h.rows.filter(p=>p.user_id===owner).length,2);
 assert.equal(h.rows.find(p=>p.id==='own-2').nickname,input.nickname);
 assert.equal(h.calls.filter(c=>c.sql.startsWith('insert into learner_accounts.players')).length,1);
 assert.ok(h.calls.findIndex(c=>c.sql.includes('pg_advisory_xact_lock'))<h.calls.findIndex(c=>c.sql.startsWith('insert into learner_accounts.enrollment_permits')));
 assert.equal((await h.sendRaw({action:'update-player',player_id:h.rows[0].id,nickname:'変更',parent_grant:enrollment_grant})).status,403);
 assert.equal((await h.sendRaw({action:'delete-player',player_id:h.rows[0].id,confirm:true,parent_grant:enrollment_grant})).status,403);
 assert.equal((await h.sendRaw({action:'set-player-pin',player_id:h.rows[0].id,pin:'1234',parent_grant:enrollment_grant})).status,403);
 assert.equal((await h.sendRaw({action:'enrollment-begin',mode:'add-player',parent_grant:enrollment_grant})).status,403);
 assert.equal((await h.sendRaw({...draft,action:'first-player'})).status,403);
 assert.equal((await h.sendRaw(draft,true,'66666666-6666-4666-8666-666666666666')).status,403);
 assert.equal((await h.sendRaw({...draft,enrollment_grant:'0'.repeat(64)})).status,403);
 const cancelled=await h.sendRaw({action:'enrollment-cancel',enrollment_grant});assert.equal(cancelled.status,200);
 assert.equal((await h.sendRaw(draft)).status,403);
});
test('initial enrollment is authorized at entry, expires safely, and a replacement permit invalidates the old one',async()=>{
 const fresh=harness([],{recent:true});
 const begun=await fresh.sendRaw({action:'enrollment-begin',mode:'first-player'});
 assert.equal(begun.status,200);
 const {enrollment_grant}=await begun.json();
 assert.equal((await fresh.sendRaw({...asChild(input),action:'first-player',enrollment_grant})).status,200);
 assert.equal((await fresh.sendRaw({action:'enrollment-begin',mode:'first-player'})).status,409);
 const h=harness([]),grant=await h.unlock();
 assert.equal((await h.sendRaw({action:'enrollment-begin',mode:'first-player'})).status,403);
 const a=await(await h.sendRaw({action:'enrollment-begin',mode:'first-player',parent_grant:grant})).json();
 const b=await(await h.sendRaw({action:'enrollment-begin',mode:'first-player',parent_grant:grant})).json();
 assert.notEqual(a.enrollment_grant,b.enrollment_grant);
 assert.equal((await h.sendRaw({...asChild(input),action:'first-player',enrollment_grant:a.enrollment_grant})).status,403);
 assert.equal((await h.sendRaw({...asChild(input),action:'first-player',enrollment_grant:b.enrollment_grant})).status,200);
 const e=harness([1],{permitExpired:true});const expired=await(await e.sendRaw({action:'enrollment-begin',mode:'add-player',parent_grant:await e.unlock()})).json();
 assert.equal((await e.sendRaw({...asChild(input),enrollment_grant:expired.enrollment_grant})).status,403);
 const full=harness([1,2,3]);full.rows.push({user_id:owner,slot:0,id:'own-self',nickname:'おや',grade:'adult',start_grade:'e1',relation:'self',state:'active'});assert.equal((await full.sendRaw({action:'enrollment-begin',mode:'add-player',parent_grant:await full.unlock()})).status,409);
});
test('child enrollment holds no general parent grant and launches the exact registered player',()=>{
 const s=read('account/screen.mjs');
 assert.match(s,/async function startEnrollment\(mode,grant\)\{[\s\S]*?enrollmentPermit=\{mode,grant:await beginLearnerEnrollment\(mode,grant\)\};\s*lockParent\(\)/);
 assert.match(s,/if\(enrollmentPermit\?\.mode!==mode\)\{needsParent\(\);return;\}/);
 assert.match(s,/result.players\?\.find\(p=>p.id===result.created_player_id\)/);
 assert.match(s,/await showAccount\(result,false\);\s*try\{await launchPlayer\(created\)/);
 assert.match(s,/discardEnrollmentPermit\(\);[\s\S]*?resetEnrollment\(byId\('add-player-form'\)\);\s*leaveParent\(\)/);
 const complete=s.slice(s.indexOf('async function completeEnrollment('),s.indexOf('function lockParent('));
 assert.doesNotMatch(complete,/hasParentGrant\(\)|parentGrant\)|show\('parent-menu'/);
});

test('controller hands off registration without management grant, preserves the draft on connection failure, and launches the new ID',async()=>{
 const s=read('account/screen.mjs');
 const code=s.slice(s.indexOf('function discardEnrollmentPermit('),s.indexOf('function lockParent('));
 const calls=[],form={id:'add-player-form'},draft=new Map([['nickname','新規'],['grade','j1'],['start_grade','e1']]);
 const created={id:'new',nickname:'新規',grade:'j1',start_grade:'e1'};
 let fail=true;
 const context={enrollmentPermit:null,progressPending:false,currentAccount:{players:[{id:'old'}]},learnerSignedIn:()=>true,byId:()=>form,
  beginLearnerEnrollment:async(mode,grant)=>{calls.push(['begin',mode,grant]);return 'limited-token';},
  cancelLearnerEnrollment:async token=>{calls.push(['cancel',token]);},lockParent:()=>calls.push(['lock']),
  resetEnrollment:f=>calls.push(['reset',f.id]),show:(...args)=>calls.push(['show',...args]),LearnerEnrollmentReauth:class extends Error{},LearnerRefusal:class extends Error{},
  finishLearnerEnrollment:async(mode,p,token)=>{calls.push(['finish',mode,p.start_grade,token]);if(fail){fail=false;throw Error('offline');}return {players:[{id:'old'},created],created_player_id:'new'};},
  showAccount:async(result,auto)=>calls.push(['account',auto]),launchPlayer:async p=>calls.push(['launch',p.id])};
 const api=runInNewContext(code+';({start:startEnrollment,finish:completeEnrollment,discard:discardEnrollmentPermit})',context);
 await api.start('add-player','guardian-token');
 assert.deepEqual(calls,[['begin','add-player','guardian-token'],['lock']]);
 await assert.rejects(api.finish('add-player',draft),/とうろくを/);
 assert.equal(context.enrollmentPermit.grant,'limited-token');
 assert.equal(calls.some(c=>c[0]==='reset'||c[0]==='show'),false);
 await api.finish('add-player',draft);
 assert.equal(context.enrollmentPermit,null);
 assert.deepEqual(calls.slice(-4),[['reset','add-player-form'],['lock'],['account',false],['launch','new']]);
 assert.deepEqual(calls.filter(c=>c[0]==='finish'),[['finish','add-player','e1','limited-token'],['finish','add-player','e1','limited-token']]);
 assert.equal(calls.some(c=>c[0]==='show'),false);
});

test('PIN API accepts only exactly four ASCII digits including leading zeros; invalid input does not change stored credentials',async()=>{
 const h=harness(),id=h.rows[0].id,grant=await h.unlock();
 const set={action:'set-player-pin',player_id:id,parent_grant:grant};
 const select={action:'select-player',player_id:id};
 for(const pin of ['','1','12','123','12345','abcd','12a4','１２３４','١٢٣٤','1234\n',' 1234','1234 ','12 4','1.23','-123',1234,[],{},true]){
  assert.equal((await h.sendRaw({...set,pin})).status,400,JSON.stringify(pin));
  assert.equal((await h.sendRaw({...select,pin})).status,400,JSON.stringify(pin));
 }
 assert.equal(h.rows[0].pin_hash??null,null);
 for(const pin of ['0000','0123','9999']){
  assert.equal((await h.sendRaw({...set,pin})).status,200,pin);
  assert.equal((await h.sendRaw({...select,pin})).status,200,pin);
 }
 const previous=h.rows[0].pin_hash;
 assert.equal((await h.sendRaw({...set,pin:'99999'})).status,400);
 assert.equal(h.rows[0].pin_hash,previous);
 assert.equal((await h.sendRaw({...set,pin:null})).status,200);
});

test('an island above the grade opens only by passing its whole deck within the same enrollment',async()=>{
 const h=harness([],{prepRows:prepRows()}),grant=await h.unlock();
 const begin=async()=>(await(await h.sendRaw({action:'enrollment-begin',mode:'first-player',parent_grant:grant})).json()).enrollment_grant;
 const quest=async(enrollment_grant,answers)=>{
   const {questions}=await(await h.sendRaw({action:'preparation-start',grade:'e3'})).json();
   let trail,pass;
   for(const [i,answer] of answers.entries()){
     const card=questions[i];
     const body=await(await h.sendRaw({action:'preparation-answer',question_id:card.id,question_token:card.question_token,answer,enrollment_grant,...(trail?{trail}:{})})).json();
     trail=body.trail;pass=body.pass??pass;
   }
   return pass?.signature;
 };
 const first={action:'first-player',nickname:'上の島',grade:'e2',start_grade:'e3',relation:'child',birth_date:'2018-05-01',consent_version:players.CONSENT_VERSION};
 const other=await begin();
 const elsewhere=await quest(other,['5','5','5']);
 assert.match(elsewhere,/^[0-9a-f]{64}$/);
 const enrollment_grant=await begin();
 // Failed on the seventh with three right, and skipped answers count as wrong.
 assert.equal(await quest(enrollment_grant,['5','1','5','1',null,'5','1']),undefined);
 assert.equal(await quest(enrollment_grant,['5',null,null,null,null,'5','5']),undefined);
 for(const preparation_pass of [undefined,'0'.repeat(64),elsewhere]){
   const denied=await h.sendRaw({...first,enrollment_grant,preparation_pass});
   assert.equal(denied.status,400);assert.equal((await denied.json()).code,'island_above');
 }
 const preparation_pass=await quest(enrollment_grant,['5','1','5','1','5']);
 assert.equal((await h.sendRaw({...first,start_grade:'e4',enrollment_grant,preparation_pass})).status,400);
 const opened=await h.sendRaw({...first,enrollment_grant,preparation_pass});
 assert.equal(opened.status,200,await opened.clone().text());
});

test('only the server record of this sign-in opens the parent menu without a password, and dangerous operations still ask',async()=>{
 const h=harness([1]);const id=h.rows[0].id;
 const open=extra=>h.sendRaw({action:'parent-unlock',...extra});
 assert.equal((await(await h.sendRaw({action:'initialize'})).json()).account.device_kind,'shared');
 // A screen cannot claim to be the guardian's.
 assert.equal((await open({})).status,403);
 assert.equal((await open({device_kind:'guardian'})).status,403);
 const grant=await h.unlock();
 const change={action:'set-device-kind',device_kind:'guardian',parent_grant:grant};
 assert.equal((await h.sendRaw(change)).status,403);
 assert.equal((await h.sendRaw({...change,...proof,parent_grant:'1000000000.'+grant.split('.')[1]})).status,403);
 assert.equal((await h.sendRaw({...change,...proof,device_kind:'other'})).status,400);
 assert.equal((await open({})).status,403);
 const changed=await h.sendRaw({...change,...proof});
 assert.equal(changed.status,200);assert.equal((await changed.json()).account.device_kind,'guardian');
 const own=await(await open({})).json();assert.match(own.grant,/^\d{10}\.[0-9a-f]{64}$/);
 assert.equal((await open({password:'wrong'})).status,403,'a password that is sent is still checked');
 assert.equal((await open({password:null})).status,403);
 // Another sign-in of the same account stays as a device children use.
 assert.equal((await h.sendRaw({action:'parent-unlock'},true,'99999999-9999-4999-8999-999999999999')).status!==200,true);
 for(const action of ['delete-player','delete-account'])assert.equal((await h.sendRaw({action,player_id:id,confirm:true,parent_grant:own.grant})).status,403,action);
 // Going back to asking needs no password.
 const off=await h.sendRaw({action:'set-device-kind',device_kind:'shared',parent_grant:own.grant});
 assert.equal(off.status,200);assert.equal((await off.json()).account.device_kind,'shared');
 assert.equal((await open({})).status,403);
});

test('on a device opened without a password a child can still be added and a birth date corrected',async()=>{
 const h=harness([1]);
 assert.equal((await h.sendRaw({action:'set-device-kind',device_kind:'guardian',parent_grant:await h.unlock(),...proof})).status,200);
 const grant=(await(await h.sendRaw({action:'parent-unlock'})).json()).grant;
 assert.equal((await h.sendRaw({action:'enrollment-begin',mode:'add-player',parent_grant:grant})).status,200);
 assert.notEqual((await h.sendRaw({action:'correct-birth-date',player_id:h.rows[0].id,birth_date:'2019-05-01',parent_grant:grant})).status,403);
});

test('a still valid grant is renewed, and a closing account is not opened without the password',async()=>{
 const h=harness([1]);const grant=await h.unlock();
 const renewed=await h.sendRaw({action:'parent-renew',parent_grant:grant});
 assert.equal(renewed.status,200);assert.match((await renewed.json()).grant,/^\d{10}\.[0-9a-f]{64}$/);
 assert.equal((await h.sendRaw({action:'parent-renew',parent_grant:'1000000000.'+grant.split('.')[1]})).status,403);
 assert.equal((await h.sendRaw({action:'parent-renew'})).status,403);
 assert.equal((await h.sendRaw({action:'set-device-kind',device_kind:'guardian',parent_grant:grant,...proof})).status,200);
 assert.equal((await h.sendRaw({action:'delete-account',confirm:true,parent_grant:grant,...proof})).status,200);
 assert.equal((await h.sendRaw({action:'parent-unlock'})).status,403);
 assert.equal((await h.sendRaw({action:'parent-unlock',password:'guardian-password'})).status,200);
 assert.equal((await h.sendRaw({action:'parent-renew',parent_grant:grant})).status,403,'no renewal while closing');
});

test('a browser keeps its setting across sign-ins, and a child device is left only with the password',async()=>{
 const h=harness([1]),device_mark='m'.repeat(43);
 const kind=async body=>(await(await h.sendRaw(body,true,body.session)).json()).account.device_kind;
 const again='99999999-9999-4999-8999-999999999999';
 const init=(session,mark=device_mark)=>h.sendRaw({action:'initialize',device_mark:mark},true,session).then(r=>r.json()).then(b=>b.account.device_kind);
 const on=await h.sendRaw({action:'set-device-kind',device_kind:'guardian',parent_grant:await h.unlock(),device_mark,...proof});
 assert.equal(on.status,200);
 assert.equal(await init(again),'guardian','the next sign-in of the same browser');
 assert.equal(await init('aaaaaaaa-9999-4999-8999-999999999999','n'.repeat(43)),'shared','another browser');
 const grant=await h.unlock();
 const set=await h.sendRaw({action:'set-device-kind',device_kind:'kid',parent_grant:grant,device_mark});
 assert.equal((await set.json()).account.device_kind,'kid');
 assert.equal((await h.sendRaw({action:'parent-unlock'})).status,403,'a child device is not a guardian device');
 for(const device_kind of ['shared','guardian'])assert.equal((await h.sendRaw({action:'set-device-kind',device_kind,parent_grant:grant,device_mark})).status,403,device_kind);
 assert.equal(await init('cccccccc-9999-4999-8999-999999999999'),'kid','a fresh sign-in of a child device');
 // Nothing of the guardian's runs here, even with a grant another tab still holds.
 for(const action of ['parent-renew','update-player','delete-player','set-player-pin','enrollment-begin','revoke-sessions','deletion-preview']){
   const no=await h.sendRaw({action,player_id:h.rows[0].id,nickname:'変更',mode:'add-player',pin:'1234',confirm:true,parent_grant:grant,...proof});
   assert.equal(no.status,403,action);assert.equal((await no.json()).code,'kid_device',action);
 }
 const off=await h.sendRaw({action:'set-device-kind',device_kind:'shared',parent_grant:grant,device_mark,...proof});
 assert.equal((await off.json()).account.device_kind,'shared');
 assert.equal(await init('bbbbbbbb-9999-4999-8999-999999999999'),'shared');
});

test('each player begins again with the password, its start chosen as at registration, and older results stay out',async()=>{
 const h=harness([1,2]),child=h.rows[0],grant=await h.unlock();
 const input={action:'restart-adventure',player_id:child.id,confirm:true,start:'departure',...proof};
 assert.equal((await h.sendRaw(input)).status,403);
 assert.equal((await h.sendRaw({...input,parent_grant:grant,confirm:false})).status,400);
 assert.equal((await h.sendRaw({...input,parent_grant:grant,start:'h3'})).status,400);
 assert.ok(!h.calls.some(c=>c.sql.includes('restart_adventure')));
 const done=await h.sendRaw({...input,parent_grant:grant});
 assert.equal(done.status,200);
 const player=(await done.json()).players.find(p=>p.id===child.id);
 assert.equal(player.start_pending,true);assert.equal(player.record_epoch,1);
 assert.deepEqual(h.calls.find(c=>c.sql.includes('restart_adventure')).args,[child.id,null]);
 // A result kept from before, without the new count, is not written.
 child.start_pending=false;
 const old=await h.sendRaw({action:'save-progress',player_id:child.id,stage_id:'cosmos.n01',correct:10,perfect:true});
 const answer=await old.json();assert.equal(old.status,409,JSON.stringify(answer));assert.equal(answer.code,'record_restarted');
 // The present grade's island is decided by the server.
 assert.equal((await h.sendRaw({...input,parent_grant:grant,start:'own',island:'h3'})).status,200);
 assert.equal(h.calls.filter(c=>c.sql.includes('restart_adventure')).at(-1).args[1],'e1');
});

test('a chosen start is written to the listed player, and results carry the count the game began with',()=>{
 const source=read('account/screen.mjs');
 assert.match(source,/const chosen=currentAccount\?\.players\.find\(row=>row\.id===player\);/);
 assert.doesNotMatch(source,/player\.start_pending=false/);
 assert.match(source,/epoch:launchedProfile\?\.id===player\?launchedProfile\.record_epoch:undefined/);
});

test('one person\'s account takes no child until it is made a family, and keeps the records (U06, U12)',async()=>{
 const h=harness([1],{kind:'individual'}),grant=await h.unlock(),kept=h.rows[0].id;
 const begin={action:'enrollment-begin',mode:'add-player',parent_grant:grant};
 assert.equal((await h.sendRaw(begin)).status,403);
 for(const data of [{action:'set-device-kind',device_kind:'kid'},{action:'set-player-pin',player_id:kept,pin:'1234'}])assert.equal((await h.sendRaw({...data,parent_grant:grant})).status,403);
 assert.equal((await h.sendRaw({action:'make-family'})).status,403);
 assert.equal((await h.sendRaw({action:'make-family',parent_grant:grant})).status,200);
 assert.equal((await h.sendRaw(begin)).status,200);
 assert.equal(h.rows[0].id,kept);
});

test('choosing what an old account is takes the parent check, and making a family drops hidden settings (C79 review)',async()=>{
 const h=harness([1],{kind:'individual'});
 assert.equal((await h.sendRaw({action:'choose-kind',kind:'individual'})).status,403);
 assert.equal((await h.sendRaw({action:'make-family',parent_grant:await h.unlock()})).status,200);
 for(const start of ["update learner_accounts.sessions set device_kind='shared' where user_id",'delete from learner_accounts.device_marks where user_id=$1','update learner_accounts.players set pin_hash=null'])
   assert.ok(h.calls.some(c=>c.sql.startsWith(start)),start);
});
