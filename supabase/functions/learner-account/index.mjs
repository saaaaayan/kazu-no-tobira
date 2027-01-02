import { learnerGradeOrder, learnerStageIds, checkpointGrades } from '../../../server/learner-road.mjs';
import { allowedOrigins, assertOwnProject } from '../../../server/environment.mjs';
import pg from 'npm:pg@8.23.1';
import { isStatusRequest, maintenanceGate } from '../../../server/maintenance.mjs';
import { COMPLETE_LIMIT, LINK_LIMIT, completionProblem, createAccount, noteSelectedPlayer, noteSession, overLimit, purgeUnfinishedSignups, touchSignup, register, revokeOtherSessions, gradeAbove, needsQuest, questPassed } from '../../../server/account-registration.mjs';
import { asMember, guestKeyHash, mapStageId, mergeProgress, roundAllowed, servedStage, serverResults } from '../../../server/member-play.mjs';
import { playRound, touchLearner } from '../../../server/play.mjs';
import { growth } from '../../../server/growth.mjs';
import { departure } from '../../../server/departure.mjs';
import { REAUTH_LIMIT, Refused, chooseKind, forgetSingleSettings, makeFamily, confirmPlayers, correctBirthDate, createPlayer, cutOffSessions, deletePlayer,restartAdventure, cancelWithdrawal, deletionDate, requestWithdrawal,deviceKindOf,deviceKinds,setDeviceKind, applyDeviceMark, issueProof, listPlayers, needsConfirmation, playRefusal, reauthProblem } from '../../../server/account-players.mjs';
assertOwnProject(Deno.env);
const origins = allowedOrigins(Deno.env.get('KAZU_WEB_ORIGIN'), new Set(['https://saaaaayan.github.io','https://game.kazu-no-tobira.com']));
const backend=Deno.env.get('SUPABASE_URL');
const key=JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')??'{}').default??Deno.env.get('SUPABASE_ANON_KEY');
const pool=new pg.Pool({connectionString:Deno.env.get('SUPABASE_DB_URL'),max:2,connectionTimeoutMillis:4000,idleTimeoutMillis:10000});
pool.on('error',()=>console.error('Learner DB idle connection closed'));
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const school=/^(preschool|e[1-6]|j[1-3]|h[1-3])$/;
// Japan's school year changes at midnight JST on April 1. Compute on read
// from the enrollment or manual correction baseline, so skipped years and inactive users catch up
// without a batch job or changes to adventure progress.
function schoolYear(value){
  const date=new Date(value);
  if(!Number.isFinite(date.getTime()))return null;
  const tokyo=new Date(date.getTime()+9*60*60*1000);
  return tokyo.getUTCFullYear()-(tokyo.getUTCMonth()<3?1:0);
}
function currentLearnerGrade(grade,createdAt,now=new Date()){
  const grades=learnerGradeOrder.slice(1);
  const index=grades.indexOf(grade);
  if(index<0||!createdAt)return grade;
  const enrolled=schoolYear(createdAt),current=schoolYear(now);
  if(enrolled===null||current===null)return grade;
  return grades[index+Math.max(0,current-enrolled)]??'graduated';
}
// One person's account (13.1.1): no guardian, so no password for the menu, no child's device
// and no PIN. Whatever was set before is ignored.
const single=account=>account?.kind==='individual'&&!account.kind_pending;
const familyOnly={status:403,body:{code:'family_only',error:'家族アカウントで使えます。'}};
const kindRequired={status:409,body:{code:'kind_required',error:'画面を読み込み直してから、使い方を選んでください。'}};
const accountKind=(c,userId)=>c.query('select kind,kind_pending,delete_requested_at from learner_accounts.accounts where user_id=$1',[userId]).then(r=>r.rows[0]);
// A player the administrator lets play everything (only an administrator can set it).
const allOpenPlayer=async(c,playerId)=>(await c.query('select 1 from learner_accounts.all_open_players where player_id=$1',[playerId])).rowCount>0;
// allOpen skips only the order of the road: which places can be recorded at all stays the same.
function learnerResultAllowed(startGrade,stageId,rows,allOpen=false){
  const [grade,part]=stageId.split('.');
  const start=learnerGradeOrder.indexOf(startGrade),target=learnerGradeOrder.indexOf(grade);
  if(start<0||target<0)return false;
  const scores=new Map(rows.map(row=>[row.stage_id,row]));
  const cleared=id=>(scores.get(id)?.best_correct??0)>=8;
  // Grade two's rounds are all the server's own, which waives tests a player was already past.
  const checksPassed=(id,order)=>!checkpointGrades.includes(id)||id==='e2'||Array.from({length:Math.min(10,Math.floor(order/5))},(_,i)=>id+'.checkpoint'+(i+1)).every(cleared);
  if(!allOpen&&target>start&&!learnerGradeOrder.slice(start,target).every(id=>learnerStageIds(id).slice(0,50).every(cleared)&&checksPassed(id,50)))return false;
  const route=learnerStageIds(grade);
  if(/^checkpoint(?:[1-9]|10)$/.test(part)){
    if(!checkpointGrades.includes(grade))return false;
    if(allOpen)return true;
    const end=Number(part.slice(10))*5;
    return route.slice(0,end).every(cleared)&&checksPassed(grade,end-1);
  }
  const index=route.indexOf(stageId);
  if(index<0||(index>=50&&grade!=='preschool'))return false;
  if(allOpen)return true;
  // Legends open together once the road before them is cleared.
  const legends=route.findIndex(id=>id.includes('.s0'));
  return route.slice(0,Math.min(index,legends)).every(cleared)&&checksPassed(grade,index);
}

async function body(req){
  const reader=req.body?.getReader(); if(!reader)return null;
  const d=new TextDecoder();let size=0,s='';
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>24576){await reader.cancel();return null;}s+=d.decode(value,{stream:true});}return JSON.parse(s+d.decode());}catch{return null;}
}
async function authenticate(req){
  const bearer=req.headers.get('authorization');
  if(!bearer||!/^Bearer [\w.-]{1,8192}$/.test(bearer))return null;
  const res=await fetch(backend+'/auth/v1/user',{headers:{apikey:key,Authorization:bearer},signal:AbortSignal.timeout(5000)});
  if(!res.ok)return null;
  const user=await res.json();
  if(!uuid.test(user.id??'')||user.is_anonymous||!user.email_confirmed_at)return null;
  // Only parse claims AFTER the Auth server has validated this exact token.
  const p=bearer.slice(7).split('.')[1];
  if(!p)return null;
  const claims=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(p.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(p.length/4)*4,'=')),x=>x.charCodeAt(0))));
  if(claims.sub!==user.id||!uuid.test(claims.session_id??''))return null;
  const now=Math.floor(Date.now()/1000);
  const recent=Array.isArray(claims.amr)&&claims.amr.some(a=>['password','otp','oauth','sso'].includes(a.method)&&Number.isFinite(a.timestamp)&&a.timestamp<=now+10&&a.timestamp>=now-300);
  // A reset or invitation link proves the mailbox rather than the old password.
  const mailed=Array.isArray(claims.amr)&&claims.amr.some(a=>['recovery','otp','invite','magiclink'].includes(a.method)&&Number.isFinite(a.timestamp)&&a.timestamp<=now+10&&a.timestamp>=now-3600);
  return {id:user.id,session:claims.session_id,recent,mailed,email:user.email,claimedEmail:claims.email};
}
// Parent grants are short-lived, scoped to the exact signed-in session, and
// never stored by the browser. Use a distinct derivation context, not an API key as a token.
async function parentKey(purpose='parent-management-grant'){
  const secret=Deno.env.get('KAZU_GUARDIAN_SIGNING_SECRET')??JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')??'{}').default??Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!secret)throw new Error('Guardian signing unavailable');
  const enc=new TextEncoder();
  const material=await crypto.subtle.importKey('raw',enc.encode(secret),'HKDF',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode('kazu-guardian-v1'),info:enc.encode(purpose)},material,{name:'HMAC',hash:'SHA-256',length:256},false,['sign','verify']);
}
function hex(bytes){return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');}
function grantMessage(identity,expires){return new TextEncoder().encode('guardian-v1:'+identity.id+':'+identity.session+':'+expires);}
async function issueParentGrant(identity){
  const expires=Math.floor(Date.now()/1000)+300;
  return expires+'.'+hex(await crypto.subtle.sign('HMAC',await parentKey(),grantMessage(identity,expires)));
}
async function validParentGrant(identity,grant){
  if(typeof grant!=='string'||!/^\d{10}\.[0-9a-f]{64}$/.test(grant))return false;
  const [expires,signature]=grant.split('.');
  const now=Math.floor(Date.now()/1000);
  if(Number(expires)<=now||Number(expires)>now+300)return false;
  return crypto.subtle.verify('HMAC',await parentKey(),Uint8Array.from(signature.match(/../g),x=>parseInt(x,16)),grantMessage(identity,expires));
}
// An enrollment permit is a random bearer secret held only by the enrollment
// screen, with a hashed server record. It is never a general guardian grant.
const enrollmentModes=['first-player','add-player'];
// What a child's device may not do, whatever a screen or another tab still holds. Leaving it
// takes the password (set-device-kind).
const guardianActions=['parent-renew','revoke-sessions','first-player','add-player','enrollment-begin','update-player','delete-player','restart-adventure','delete-account','deletion-preview','set-player-pin','correct-birth-date','confirm-players','choose-kind','make-family'];
const childDeviceRefusal={code:'kid_device',error:'お子さん用の端末では使えません。'};
const enrollmentTokenPattern=/^[0-9a-f]{64}$/;
const enrollmentDenied=()=>({status:403,body:{code:'enrollment_parent_required',error:'登録するには保護者の確認が必要です。'}});
const enrollmentHash=async token=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)));
async function enrollmentRequest(c,identity,account,data){
  if(data.action==='enrollment-begin'){
    if(!enrollmentModes.includes(data.mode))return {status:400,body:{error:'Invalid enrollment mode'}};
    if(account.kind_pending)return kindRequired;
    if(data.mode==='add-player'&&account.kind!=='family')return familyOnly;
    if(!(data.mode==='first-player'&&identity.recent)&&!await validParentGrant(identity,data.parent_grant))return enrollmentDenied();
    const occupied=(await c.query('select slot,delete_requested_at from learner_accounts.players where user_id=$1 order by slot',[identity.id])).rows;
    // One person whose own player was deleted registers again; a family adds from the menu.
    if(data.mode==='first-player'&&(single(account)?occupied.some(row=>!row.delete_requested_at):occupied.length))return {status:409,body:{error:'追加プレイヤーは管理画面から登録してください。'}};
    const live=occupied.filter(row=>!row.delete_requested_at);
    if(live.filter(row=>row.slot>0).length>=3&&live.some(row=>row.slot===0))return {status:409,body:{error:'登録できるプレイヤーの枠を確認してください。'}};
    if(await needsConfirmation(c,identity.id,await listPlayers(c,identity.id)))return {status:409,body:{code:'confirm_required',error:'先に保護者の確認をしてください。'}};
    const token=hex(crypto.getRandomValues(new Uint8Array(32)));
    await c.query(`insert into learner_accounts.enrollment_permits(user_id,session_id,token_hash,mode,expires_at,consumed_player_id)
      values($1,$2,$3,$4,now()+interval '24 hours',null)
      on conflict(user_id) do update set session_id=excluded.session_id,token_hash=excluded.token_hash,mode=excluded.mode,expires_at=excluded.expires_at,consumed_player_id=null`,
      [identity.id,identity.session,await enrollmentHash(token),data.mode]);
    return {status:200,body:{enrollment_grant:token}};
  }
  if(typeof data.enrollment_grant!=='string'||!enrollmentTokenPattern.test(data.enrollment_grant))return enrollmentDenied();
  const hash=await enrollmentHash(data.enrollment_grant);
  if(data.action==='enrollment-cancel'){
    await c.query('delete from learner_accounts.enrollment_permits where user_id=$1 and session_id=$2 and token_hash=$3',[identity.id,identity.session,hash]);
    return {status:200,body:{cancelled:true}};
  }
  const permit=(await c.query('select mode,consumed_player_id from learner_accounts.enrollment_permits where user_id=$1 and session_id=$2 and token_hash=$3 and expires_at>now()',[identity.id,identity.session,hash])).rows[0];
  if(!permit||permit.mode!==data.action)return enrollmentDenied();
  let created=permit.consumed_player_id;
  if(!created){
    if(account.kind_pending)return kindRequired;
    // A permit outlives a change of rules: check again before creating.
    if(await needsConfirmation(c,identity.id,await listPlayers(c,identity.id)))return {status:409,body:{code:'confirm_required',error:'先に保護者の確認をしてください。'}};
    const occupied=(await c.query('select slot,delete_requested_at from learner_accounts.players where user_id=$1 order by slot',[identity.id])).rows;
    if(data.action==='first-player'&&occupied.length)return {status:409,body:{error:'追加プレイヤーは管理画面から登録してください。'}};
    // The departure door is taken after the player is made; until then the present island holds the place.
    if(data.departure===true&&data.start_grade!==(learnerGradeOrder.includes(data.grade)?data.grade:'preschool'))return {status:400,body:{error:'Invalid request'}};
    if(needsQuest(data.start_grade,data.grade)&&!await preparationVerify(identity,['passed',hash,data.start_grade],data.preparation_pass))
      return {status:400,body:{code:'island_above',error:'はじめる場所は、今の学年のステージか、じゅんびクエストの おすすめから えらんでください。'}};
    let guestKey;
    if(Object.hasOwn(data,'guest_secret')){
      guestKey=guestKeyHash(data.guest_secret);
      if(!guestKey||data.action!=='first-player')return {status:400,body:{error:'Invalid request'}};
    }
    created=await createPlayer(c,identity,data,occupied,guestKey,account.kind);
    const consumed=await c.query('update learner_accounts.enrollment_permits set consumed_player_id=$4 where user_id=$1 and session_id=$2 and token_hash=$3 and consumed_player_id is null',[identity.id,identity.session,hash,created]);
    if(consumed.rowCount!==1)throw new Error('Enrollment consume failed');
  }
  // Lost response: the same permit returns the existing player, never inserts
  // again. The account lock serializes creation, consumption, replacement,
  // cancellation and deletion; the two writes commit or roll back together.
  const result=await accountBody(c,identity,account);
  if(!result.body.players.some(p=>p.id===created))return {status:409,body:{error:'登録したプレイヤーを確認できません。'}};
  return {status:200,body:{...result.body,created_player_id:created}};
}
// A four-digit PIN is a sibling/accidental-access guard, not an account password.
// Derive independent server-secret keys for the salted verifier and access grant.
const pinPattern=/^[0-9]{4}$/;
// The PIN is asked when a player is chosen, not again while playing (C79). The grant is held
// only by the open screen and is bound to the sign-in and the PIN in use.
const pinGrantSeconds=365*24*60*60;
// Only a new account's first player is offered the device's guest record, and only this many tries.
const HANDOVER_LIMIT=20;
function pinMessage(id,version,pin){return new TextEncoder().encode('player-pin-v1:'+id+':'+version+':'+pin);}
function signatureBytes(value){return Uint8Array.from(value.match(/../g),x=>parseInt(x,16));}
function playerGrantMessage(identity,id,version,expires){return new TextEncoder().encode('player-access-v1:'+identity.id+':'+identity.session+':'+id+':'+version+':'+expires);}
async function issuePlayerGrant(identity,id,version){
  const expires=Math.floor(Date.now()/1000)+pinGrantSeconds;
  return expires+'.'+hex(await crypto.subtle.sign('HMAC',await parentKey('player-access-grant-v1'),playerGrantMessage(identity,id,version,expires)));
}
async function validPlayerGrant(identity,id,version,grant){
  if(typeof grant!=='string'||!/^\d{10}\.[0-9a-f]{64}$/.test(grant))return false;
  const [expires,signature]=grant.split('.');
  const now=Math.floor(Date.now()/1000);
  if(Number(expires)<=now||Number(expires)>now+pinGrantSeconds)return false;
  return crypto.subtle.verify('HMAC',await parentKey('player-access-grant-v1'),signatureBytes(signature),playerGrantMessage(identity,id,version,expires));
}
function publicPlayer(p){
  // The date of birth is never sent back to a screen.
  return {id:p.id,slot:p.slot,nickname:p.nickname,grade:currentLearnerGrade(p.grade,p.grade_updated_at??p.created_at),start_grade:p.start_grade,created_at:p.created_at,pin_required:Boolean(p.pin_required??p.pin_hash),relation:p.relation??null,start_pending:Boolean(p.start_pending),record_epoch:p.record_epoch??0,state:p.state??'held'};
}
async function accountBody(c,identity,account){
  const {kind,kind_pending,delete_requested_at,...shown}=account;
  const alone=single(account);
  // A deleted player is not sent to any screen; only how many there are, so that it is not taken for a first registration.
  const all=await listPlayers(c,identity.id);
  const players=all.filter(p=>!p.delete_requested_at);
  return {status:200,body:{account:{...shown,kind,kind_pending:Boolean(kind_pending),removed_children:all.length-players.length,device_kind:alone?'shared':await deviceKindOf(c,identity),delete_at:deletionDate(delete_requested_at),needs_confirmation:await needsConfirmation(c,identity.id,players)},players:players.map(publicPlayer).map(p=>alone?{...p,pin_required:false}:p)}};
}
// Preparation is a read-only, voluntary recommendation. Neither this API nor
// the question tokens can create players, set start_grade or write progress.
const preparationStages=learnerGradeOrder.map(grade=>learnerStageIds(grade)[0]);
const preparationTokens=new Set(['bear','dot','triangle','square','star','heart','cat','dog','rabbit','chick','frog','fish','turtle','butterfly','ladybug','bird','flower','clover','apple','strawberry','banana','grape','cherry','orange','cookie','donut','candy','car','train','plane','rocket','balloon','gift','moon']);
const preparationSelect="select q.id,q.stage_id,q.fingerprint,q.exact,v.payload from question_catalog.questions q join question_catalog.versions v on v.fingerprint=q.fingerprint where q.active and (q.status='ready' or ($2::boolean and q.status in ('unreviewed','verified'))) and q.stage_id=any($1::text[])";
const prepText=(v,max=1000)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const normalizePreparationNumber=v=>v.normalize('NFKC').trim().replaceAll('−','-');
const validPreparationNumber=v=>typeof v==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalizePreparationNumber(v))&&Number.isFinite(Number(normalizePreparationNumber(v)));
function preparationPayload(row){
  const q=row.payload;
  if(!prepText(row.id,250)||!/^[0-9a-f]{64}$/.test(row.fingerprint??'')||!prepText(row.exact,8000)||!q||!prepText(q.question)||!prepText(q.prompt)||!prepText(q.answer,250))return null;
  if(q.figure||q.clock||q.preschoolTrace||q.preschoolNumberActivity||q.preschoolNumeral||q.preschoolNumberMatch||q.preschoolTwoRules||q.preschoolSequenceFill)return null;
  if(q.type==='number'){
    if(!validPreparationNumber(q.answer))return null;
  }else if(q.type==='choice'){
    if(!Array.isArray(q.choices)||q.choices.length<2||q.choices.length>8||q.choices.some(x=>!prepText(x,250))||new Set(q.choices).size!==q.choices.length||!q.choices.includes(q.answer))return null;
  }else return null;
  const card={id:row.id,type:q.type,prompt:q.prompt,question:q.question,...(q.type==='choice'?{choices:q.choices}:{})};
  if(row.stage_id==='preschool.n01'){
    const d=q.diagram;
    if(!d||d.kind!=='countingBoard'||!Array.isArray(d.rows)||d.rows.length!==1||d.targetToken||d.layoutComparison||d.arrangement)return null;
    const tokens=d.rows[0]?.tokens;
    if(!Array.isArray(tokens)||tokens.length<1||tokens.length>10||tokens.some(t=>!preparationTokens.has(t))||d.rows[0].label)return null;
    card.tokens=tokens;
  }else if(q.diagram)return null;
  return card;
}
function preparationGradeAnswer(q,answer){
  if(q.type==='choice')return q.choices.includes(answer)?answer===q.answer:null;
  if(!validPreparationNumber(answer))return null;
  return Math.abs(Number(normalizePreparationNumber(answer))-Number(q.answer))<0.000001;
}
async function preparationDecks(c,preview){
  // RLS independently restricts ordinary accounts to ready stage-01 versions.
  // Only the server-assigned test membership can see unreviewed/verified drafts.
  // Random ordering followed by exact-content/fingerprint deduplication.
  const {rows}=await c.query(preparationSelect+' order by random()',[preparationStages,preview]);
  const decks=new Map(preparationStages.map(stage=>[stage,[]]));
  for(const row of rows){
    const deck=decks.get(row.stage_id);
    if(!deck||deck.length>=7||deck.some(x=>x.id===row.id||x.exact===row.exact||x.fingerprint===row.fingerprint))continue;
    if(preparationPayload(row))deck.push(row);
  }
  return decks;
}
function preparationTokenMessage(identity,row){
  return new TextEncoder().encode(JSON.stringify(['preparation-question-v1',identity.id,identity.session,row.id,row.fingerprint]));
}
async function preparationCard(identity,row){
  const card=preparationPayload(row);
  // Shuffle only the presentation copy; the answer is still checked by value.
  if(card.choices){
    card.choices=[...card.choices];
    for(let i=card.choices.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[card.choices[i],card.choices[j]]=[card.choices[j],card.choices[i]];}
  }
  return {...card,question_token:hex(await crypto.subtle.sign('HMAC',await parentKey('preparation-question-v1'),preparationTokenMessage(identity,row)))};
}
// The answers given on one island travel with the screen, signed, so that only a deck
// passed as a whole opens it. Both are bound to one enrollment and cannot serve another.
async function preparationSign(identity,parts){
  return hex(await crypto.subtle.sign('HMAC',await parentKey('preparation-pass-v1'),new TextEncoder().encode(JSON.stringify([identity.id,identity.session,...parts]))));
}
async function preparationVerify(identity,parts,signature){
  if(typeof signature!=='string'||!/^[0-9a-f]{64}$/.test(signature))return false;
  return crypto.subtle.verify('HMAC',await parentKey('preparation-pass-v1'),signatureBytes(signature),new TextEncoder().encode(JSON.stringify([identity.id,identity.session,...parts])));
}
async function preparationRecord(identity,data,stage,question,correct){
  const grant=data.enrollment_grant;
  if(typeof grant!=='string'||!enrollmentTokenPattern.test(grant))return {};
  const bound=await enrollmentHash(grant),grade=stage.split('.')[0];
  let results=[];
  const trail=data.trail;
  if(Array.isArray(trail?.results)&&trail.results.length<7&&await preparationVerify(identity,['trail',bound,grade,trail.results],trail.signature))results=trail.results;
  if(!results.some(r=>r[0]===question))results=[...results,[question,correct]];
  return {trail:{results,signature:await preparationSign(identity,['trail',bound,grade,results])},
    ...(questPassed(results.map(r=>r[1]))?{pass:{grade,signature:await preparationSign(identity,['passed',bound,grade])}}:{})};
}
const preparationUnavailable=()=>({status:409,body:{code:'preparation_unavailable',error:'準備クエストの問題を準備中です。'}});
async function preparationRequest(c,identity,data,preview){
  if(data.action==='preparation-answer'){
    if(!prepText(data.question_id,250)||typeof data.question_token!=='string'||!/^[0-9a-f]{64}$/.test(data.question_token)||(data.answer!==null&&(typeof data.answer!=='string'||data.answer.length>250)))return {status:400,body:{error:'こたえを たしかめてね。'}};
    const row=(await c.query(preparationSelect+' and q.id=$3',[preparationStages,preview,data.question_id])).rows[0];
    if(!row||!preparationPayload(row)||!await crypto.subtle.verify('HMAC',await parentKey('preparation-question-v1'),signatureBytes(data.question_token),preparationTokenMessage(identity,row)))return preparationUnavailable();
    const correct=data.answer===null?false:preparationGradeAnswer(row.payload,data.answer);
    if(correct===null)return {status:400,body:{code:'preparation_invalid_answer',error:'こたえの かきかたを たしかめてね。'}};
    return {status:200,body:{correct,...await preparationRecord(identity,data,row.stage_id,row.id,correct)}};
  }
  if(data.action==='preparation-start'&&!learnerGradeOrder.includes(data.grade))return {status:400,body:{error:'はじめる場所を確認してください。'}};
  const decks=await preparationDecks(c,preview);
  const available=preparationStages.every(stage=>decks.get(stage)?.length===7);
  if(data.action==='preparation-ready')return {status:200,body:{available,preview}};
  if(!available)return preparationUnavailable();
  const deck=decks.get(learnerStageIds(data.grade)[0]);
  return {status:200,body:{grade:data.grade,preview,questions:await Promise.all(deck.map(row=>preparationCard(identity,row)))}};
}

async function verifyParentPassword(identity,password){
  if(typeof identity.email!=='string'||typeof password!=='string'||!password||new TextEncoder().encode(password).length>72)return 403;
  // Auth applies its password verification and rate limits. Do not log credentials.
  const response=await fetch(backend+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email:identity.email,password}),signal:AbortSignal.timeout(5000)});
  if(!response.ok)return response.status===429?429:response.status>=500?503:403;
  const verified=await response.json();
  if(typeof verified.access_token!=='string')return 403;
  try{
    if(verified.user?.id!==identity.id)return 403;
    return 200;
  }finally{
    // Dispose only of this temporary session, never the ongoing learner session.
    const ended=await fetch(backend+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+verified.access_token},signal:AbortSignal.timeout(5000)});
    if(!ended.ok)throw new Error('Temporary guardian session not revoked');
  }
}
// Keyed, so the stored counters cannot be turned back into an address or an email.
async function rateHash(value){
  return hex(await crypto.subtle.sign('HMAC',await parentKey('signup-rate-v1'),new TextEncoder().encode(value)));
}
function callerAddress(req){
  // Only the entry a proxy wrote: earlier X-Forwarded-For entries come from the caller.
  return req.headers.get('cf-connecting-ip')?.trim()||req.headers.get('x-forwarded-for')?.split(',').at(-1).trim()||'unknown';
}
async function transaction(identity,work){
  const c=await pool.connect();let broken=false;
  try{
    await c.query('begin');
    await c.query("set local statement_timeout = '5s'");
    // Supabase owns the auth schema. Check the exact authenticated session
    // with the connection role BEFORE restricting every learner-table operation.
    const active=await c.query('select 1 from auth.sessions s where s.id=$1 and s.user_id=$2 and not exists(select 1 from learner_accounts.accounts a where a.user_id=s.user_id and a.sessions_not_before>=coalesce(s.created_at,\'-infinity\'))',[identity.session,identity.id]);
    if(!active.rowCount){await c.query('rollback');return {status:401,body:{code:'session_revoked',error:'再ログインしてください。'}};}
    const liveSessions=(await c.query('select id from auth.sessions where user_id=$1',[identity.id])).rows?.map(row=>row.id)??[];
    await c.query('set local role kazu_learner_api');
    await c.query("select set_config('kazu.learner_user_id',$1,true)",[identity.id]);
    const r=await work(c,liveSessions);await c.query('commit');return r;
  }catch(e){
    try{await c.query('rollback');}catch{broken=true;}
    if(e instanceof Refused)return e.result;
    throw e;
  }finally{c.release(broken);}
}
// What a deletion would take, shown before the password is asked for.
async function deletionPreview(c,identity){
  const players=(await c.query('select id,learner_id from learner_accounts.players where user_id=$1 and delete_requested_at is null',[identity.id])).rows;
  const records=[];
  for(const player of players){
    let rows=(await c.query('select stage_id,best_correct,perfect,updated_at from learner_accounts.stage_progress where user_id=$1 and player_id=$2',[identity.id,player.id])).rows;
    if(player.learner_id){
      await asMember(c,player.learner_id);
      rows=mergeProgress(rows,await serverResults(c,player.learner_id),learnerStageIds);
      await c.query('set local role kazu_learner_api');
    }
    records.push({id:player.id,stages:rows.length});
  }
  return {status:200,body:{records,delete_at:deletionDate(new Date())}};
}
// What the departure door needs to know of a registered player (SR-G08). The grade is the
// account's own record, never what the screen says.
async function memberStart(c,learner,own){
  const confirm=async island=>{
    const saved=(await c.query('select learner_accounts.confirm_start($1,$2) as saved',[learner,island])).rows[0]?.saved;
    if(!saved)throw new Error('Start was not saved');
  };
  let confirmed=own.start_pending?undefined:own.start_grade;
  // A start already chosen while playing as a guest stays: a record has one start.
  if(own.start_pending){
    const earlier=(await c.query('select start_grade from learning.learners where id=$1',[learner])).rows[0]?.start_grade;
    if(learnerGradeOrder.includes(earlier)){await confirm(earlier);confirmed=earlier;}
  }
  return {confirmed,confirm,
    grade:(grade=>learnerGradeOrder.includes(grade)?grade:'general')(currentLearnerGrade(own.grade,own.grade_updated_at??own.created_at))};
}
// A registered player's round. Everything is checked again in the transaction that reads or
// writes the record: the account, the player, its PIN and that it is the one this device chose.
async function memberPlay(identity,data,userAgent){
  const refusal=(status,code,error)=>[status,{code,error}];
  // Every registered player may use the growth path during the beta (owner, 2027-01-02).
  const within=async(run,stageId,{chosenStart=Boolean(stageId),progress=false}={})=>{
    const r=await transaction(identity,async c=>{
      const done=tuple=>tuple&&{status:tuple[0],body:tuple[1]};
      await lockOwn(c,identity);
      const account=(await c.query('select membership,kind,kind_pending,delete_requested_at from learner_accounts.accounts where user_id=$1',[identity.id])).rows[0];
      if(!account||!['test','free'].includes(account.membership))return done(refusal(403,undefined,'ログインし直してください。'));
      if(account.delete_requested_at)return done(refusal(403,'account_deleting','退会の手続き中です。'));
      const own=(await c.query('select grade,grade_updated_at,created_at,start_grade,start_pending,pin_hash,pin_version,relation,state,learner_id,delete_requested_at from learner_accounts.players where user_id=$1 and id=$2',[identity.id,data.player_id])).rows[0];
      if(!own)return done(refusal(404,'player_missing','プレイヤーを確認できません。'));
      const refused=playRefusal(own);
      if(refused)return refused;
      if(!single(account)&&own.pin_hash&&!await validPlayerGrant(identity,data.player_id,own.pin_version,data.player_grant))return done(refusal(403,'pin_required','ひみつのパスワードを いれてね。'));
      const current=(await c.query('select player_id from learner_accounts.sessions where session_id=$1 and user_id=$2',[identity.session,identity.id])).rows[0];
      if(current?.player_id!==data.player_id)return done(refusal(409,'player_changed','もういちど プレイヤーを えらんでね。'));
      const allOpen=stageId||progress?await allOpenPlayer(c,data.player_id):false;
      const stored=stageId||progress?(await c.query('select stage_id,best_correct,perfect,updated_at from learner_accounts.stage_progress where user_id=$1 and player_id=$2',[identity.id,data.player_id])).rows:[];
      await asMember(c,own.learner_id);
      const learner=(await c.query('select id from learning.learners where id=$1 for update',[own.learner_id])).rows[0];
      if(!learner)throw new Error('Learning record missing');
      // The departure door or the present island is chosen before the first stage.
      if(chosenStart&&own.start_pending)return done(refusal(409,'departure_pending','さきに はじめる しまを きめてね。'));
      if(stageId){
        const rows=mergeProgress(stored,await serverResults(c,own.learner_id),learnerStageIds);
        // A bank with no place on the map is refused for everyone; allOpen skips only the order.
        const mapId=mapStageId(stageId,learnerStageIds);
        if(!mapId||(!allOpen&&!roundAllowed(own.start_grade,mapId,rows,learnerGradeOrder,learnerStageIds)))return done(refusal(403,'stage_locked','このステージは まだ ひらいていないよ。'));
      }
      await c.query(touchLearner,[own.learner_id]);
      return done(await run(c,own.learner_id,own,{stored,allOpen}))??{status:200,body:null};
    });
    return r.body===null?undefined:[r.status,r.body];
  };
  if(data.action==='play-start'&&!/^toc\.(preschool|e[1-6])\.[ntscmf]\d{2}$/.test(data.stage_id??''))return {status:400,body:{error:'地点の指定を確認してください。'}};
  if(data.action==='play-departure'){
    const [status,result]=await departure(pool,within,{op:data.op,block:data.block,answers:data.answers,island:data.island},memberStart);
    return {status,body:result};
  }
  if(data.action==='play-growth'){
    const [status,result]=await growth(pool,(run,options)=>within(run,undefined,{chosenStart:true,...options}),{op:data.op,unit:data.unit,minutes:data.minutes,teacher:data.teacher,discardAttempt:data.discard_attempt});
    return {status,body:result};
  }
  const [status,result]=await playRound(pool,within,data.action.slice('play-'.length),
    {stageId:data.stage_id,discardAttempt:data.discard_attempt,attempt:data.attempt,seq:data.seq,answer:data.answer,usedHint:data.used_hint,rev:data.rev,position:data.position,
      shown:data.shown,reason:data.reason,note:data.note,app:data.app,screen:data.screen,version:data.version},userAgent,{member:true});
  return {status,body:result};
}
const eligibleAccount=identity=>transaction(identity,async c=>{
  const account=await c.query('select user_id,membership from learner_accounts.accounts where user_id=$1',[identity.id]);
  return {status:['test','free'].includes(account.rows[0]?.membership)?200:403,body:{error:'再ログインしてください。'}};
});
const reauthLimited=async identity=>overLimit(pool,[['reauth:'+await rateHash('reauth:'+identity.id),REAUTH_LIMIT]]);
const tooManyAttempts={code:'rate_limited',error:'少し時間をおいて、もう一度お試しください。'};
const closingRefusal={status:403,body:{code:'account_deleting',error:'退会の手続き中です。'}};
async function closing(identity){
  const state=await transaction(identity,async c=>({status:200,body:{closing:Boolean((await c.query('select delete_requested_at from learner_accounts.accounts where user_id=$1',[identity.id])).rows[0]?.delete_requested_at)}}));
  return state.body.closing===true;
}
async function reauth(identity,data){
  const problem=reauthProblem(data);
  if(problem)return problem;
  const eligible=await eligibleAccount(identity);
  if(eligible.status!==200)return eligible;
  if(data.operation!=='delete-account'&&await closing(identity))return closingRefusal;
  if(await reauthLimited(identity))return {status:429,body:tooManyAttempts};
  const status=await verifyParentPassword(identity,data.password);
  if(status!==200)return {status,body:{code:status===403?'reauth_failed':'rate_limited',error:status===403?'パスワードが正しくありません。':'少し時間をおいて、もう一度お試しください。'}};
  return transaction(identity,c=>issueProof(c,identity,data));
}
const validNewPassword=p=>typeof p==='string'&&[...p].length>=8&&new TextEncoder().encode(p).length<=72;
const authCall=(path,method,authorization,payload)=>fetch(backend+path,{method,headers:{apikey:key,'Content-Type':'application/json',Authorization:authorization},...(payload?{body:JSON.stringify(payload)}:{}),signal:AbortSignal.timeout(5000)});
const lockOwn=(c,identity)=>c.query('select pg_advisory_xact_lock(hashtextextended($1,904217))',[identity.id]);
const linkExpired={status:403,body:{code:'link_expired',error:'リンクの期限が切れています。メールをもう一度送ってください。'}};
const tryAgain={status:409,body:{code:'registration_retry',error:'登録できませんでした。メールをもう一度送って、リンクから開き直してください。'}};
// The same check as the question administration: that screen's people need no learner account.
const isAdministrator=async identity=>(await pool.query('select question_catalog.active_owner_session($1,$2) as allowed',[identity.id,identity.session])).rows[0]?.allowed===true;
const hasAccount=async(c,identity)=>Boolean((await c.query('select 1 from learner_accounts.accounts where user_id=$1',[identity.id])).rows.length);
// What a page opened from a mail link should show.
async function linkStatus(identity){
  if(!identity.mailed)return linkExpired;
  if(await overLimit(pool,[['link:'+await rateHash('link:'+identity.id),LINK_LIMIT]]))return {status:429,body:tooManyAttempts};
  const found=await transaction(identity,async c=>({status:200,body:{account:await hasAccount(c,identity)}}));
  if(found.status!==200)return found;
  // Opening the link restarts the seven days of a sign-up that is not finished.
  if(!found.body.account)await touchSignup(pool,identity.id);
  return {status:200,body:{account:found.body.account,administrator:await isAdministrator(identity)}};
}
// The only way an account is created. The person holding the mail link sets the
// password and agrees in one request: whoever set a password before them is shut out.
async function completeRegistration(req,identity,data){
  if(!identity.mailed)return linkExpired;
  const registered={status:409,body:{code:'already_registered',error:'このメールアドレスは登録が済んでいます。ログインしてください。'}};
  const found=await transaction(identity,async c=>await hasAccount(c,identity)?registered:{status:200});
  if(found.status!==200)return found;
  if(await isAdministrator(identity))return registered;
  const address=value=>typeof value==='string'?value.toLowerCase():'';
  if(!address(identity.email)||address(identity.claimedEmail)!==address(identity.email))return linkExpired;
  const problem=completionProblem(data);
  // Reading the page again would lose the link, so ask for a new mail instead.
  if(problem)return problem.body.code==='outdated_documents'?{status:409,body:{code:'outdated_documents',error:'規約が新しくなりました。メールをもう一度送って、リンクから開き直してください。'}}:problem;
  if(await overLimit(pool,[['complete:'+await rateHash('complete:'+identity.id),COMPLETE_LIMIT]]))return {status:429,body:tooManyAttempts};
  await touchSignup(pool,identity.id);
  const authorization=req.headers.get('authorization');
  const endAll=async()=>{try{return (await authCall('/auth/v1/logout?scope=global','POST',authorization)).ok;}catch{return false;}};
  // A password Auth will not take, the previous one included, creates nothing.
  const changed=await authCall('/auth/v1/user','PUT',authorization,{password:data.password}).catch(()=>null);
  if(!changed){await endAll();return tryAgain;}
  if(!changed.ok){
    // Only a refusal of the password itself may ask for another one.
    if(changed.status===429)return {status:429,body:tooManyAttempts};
    if(changed.status===401||changed.status===403){await endAll();return linkExpired;}
    if(changed.status!==400&&changed.status!==422){await endAll();return tryAgain;}
    return {status:400,body:{code:'password_refused',error:'このパスワードは使えません。別のパスワードにしてください。'}};
  }
  if(!await endAll())return tryAgain;
  // This sign-in has just been ended, so transaction() would refuse it.
  const c=await pool.connect();let broken=false;
  try{
    await c.query('begin');
    await c.query("set local statement_timeout = '5s'");
    await lockOwn(c,identity);
    const now=(await c.query("select email, coalesce(email_change,'')<>'' and email_change_sent_at>now()-interval '24 hours' as changing from auth.users where id=$1",[identity.id])).rows[0];
    if(!now||address(now.email)!==address(identity.email)||now.changing){
      await c.query('rollback');
      return {status:409,body:{code:'email_change_pending',error:'メールアドレスの変更の手続き中です。時間をおいて、もう一度お試しください。'}};
    }
    await c.query('set local role kazu_learner_api');
    await c.query("select set_config('kazu.learner_user_id',$1,true)",[identity.id]);
    if(!await createAccount(c,identity.id,data.kind)){await c.query('rollback');return registered;}
    await cutOffSessions(c,identity.id);
    await c.query('commit');
    return {status:200,body:{registered:true}};
  }catch(e){
    try{await c.query('rollback');}catch{broken=true;}
    console.error('Registration not saved',e?.code??e?.name);
    return tryAgain;
  }finally{c.release(broken);}
}
// The password is changed here rather than by the screen, so that ending the
// other sign-ins never depends on the screen finishing its work.
async function changePassword(req,identity,data){
  if(!validNewPassword(data.password))return {status:400,body:{code:'invalid_password',error:'パスワードは8文字以上、UTF-8で72バイト以内にしてください。'}};
  let authorization=req.headers.get('authorization'),temporary=false;
  if(data.action==='change-password'){
    if(typeof data.current_password!=='string'||!data.current_password||new TextEncoder().encode(data.current_password).length>72||data.current_password===data.password)return {status:400,body:{code:'invalid_password',error:'現在のパスワードと、新しいパスワードを確認してください。'}};
    const eligible=await eligibleAccount(identity);
    if(eligible.status!==200)return eligible;
    if(await reauthLimited(identity))return {status:429,body:tooManyAttempts};
    // A session freshly made with the current password proves it on Auth.
    const response=await fetch(backend+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email:identity.email,password:data.current_password}),signal:AbortSignal.timeout(5000)});
    const verified=response.ok?await response.json():null;
    if(typeof verified?.access_token!=='string'||verified.user?.id!==identity.id)return {status:response.status===429?429:response.status>=500?503:403,body:{code:'reauth_failed',error:'現在のパスワードを確認できませんでした。'}};
    authorization='Bearer '+verified.access_token;temporary=true;
  }else{
    if(!identity.mailed)return linkExpired;
    // A link session that was already cut off cannot set the password again.
    const live=await transaction(identity,async c=>({status:200,body:{account:await hasAccount(c,identity)}}));
    if(live.status!==200)return live;
    // Without an account the person finishes registration instead, which records the agreements.
    if(!live.body.account&&!await isAdministrator(identity))return {status:403,body:{code:'finish_first',error:'登録が終わっていません。メールをもう一度送って、登録の続きをしてください。'}};
    if(await reauthLimited(identity))return {status:429,body:tooManyAttempts};
  }
  // No answer from Auth: the password may have changed, so sign-ins are still ended.
  const changed=await authCall('/auth/v1/user','PUT',authorization,{password:data.password,...(temporary?{current_password:data.current_password}:{})}).catch(()=>null);
  if(changed&&!changed.ok){
    if(temporary)await authCall('/auth/v1/logout?scope=local','POST',authorization).catch(()=>null);
    return {status:changed.status>=500?503:400,body:{code:'password_refused',error:'このパスワードは使えません。別のパスワードにしてください。'}};
  }
  // From here the password is changed, so the answer says so even if ending a sign-in fails.
  let cut=false,ended=false;
  try{
    const c=await pool.connect();let broken=false;
    try{
      await c.query('begin');
      await c.query("set local statement_timeout = '5s'");
      await c.query('set local role kazu_learner_api');
      await c.query("select set_config('kazu.learner_user_id',$1,true)",[identity.id]);
      await cutOffSessions(c,identity.id);
      await c.query('commit');cut=true;
    }catch(e){try{await c.query('rollback');}catch{broken=true;}throw e;}finally{c.release(broken);}
  }catch(e){console.error('Sessions not cut off after password change',e?.code??e?.name);}
  try{ended=(await authCall('/auth/v1/logout?scope=global','POST',authorization)).ok;}catch{}
  if(!changed)return {status:409,body:{code:'password_unknown',error:'パスワードが変わったか確認できませんでした。もう一度ログインして確かめてください。'}};
  return {status:200,body:{changed:true,signed_out_everywhere:cut&&ended}};
}
Deno.serve(async req=>{
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
  const json=(status,body)=>new Response(JSON.stringify(body),{status,headers});
  const origin=req.headers.get('origin');
  if(!origins.has(origin))return json(403,{error:'Forbidden'});
  headers['Access-Control-Allow-Origin']=origin;
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Max-Age':'7200','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'apikey, authorization, content-type'}});
  if(!key||req.headers.get('apikey')!==key)return json(401,{error:'Unauthorized'});
  if(!['GET','POST'].includes(req.method))return json(405,{error:'Method not allowed'});
  // Before authentication and any database work, so it holds during a restore.
  const gate=await maintenanceGate(req,{env:Deno.env,backend,key});
  if(isStatusRequest(req))return json(gate.status,gate.body);
  if(gate.stopped)return json(503,gate.stopped);
  try{
    const data=req.method==='POST'?await body(req):null;
    // Signing up is the one operation without a signed-in user.
    if(data?.action==='register'){
      const result=await register(data,{pool,fetcher:fetch,backend,key,origin,address:callerAddress(req),hash:rateHash});
      return json(result.status,result.body);
    }
    const identity=await authenticate(req);
    if(!identity)return json(401,{error:'確認済みのアカウントでログインしてください。'});
    // Whatever was booked thirty days ago is removed as the service is used, the way
    // unused guest records are. A failure must not stop the request.
    if(data?.action==='initialize')await transaction(identity,async c=>{await c.query('select learner_accounts.purge_deletions()');return {status:200,body:{}};})
      .catch(e=>console.error('Booked deletions were not carried out',e?.code??e?.name));
    // Unfinished sign-ups are removed the same way (and on register, after its limits).
    if(data?.action==='initialize')await purgeUnfinishedSignups(pool);
    if(req.method==='POST'&&(!data||!['initialize','first-player','add-player','load-progress','save-progress','parent-unlock','parent-renew','set-device-kind','update-player','delete-player','restart-adventure','deletion-preview','delete-account','cancel-withdrawal','set-player-pin','select-player','preparation-ready','preparation-start','preparation-answer','enrollment-begin','enrollment-cancel','link-status','complete-registration','revoke-sessions','reauth','change-password','set-password','confirm-players','correct-birth-date','play-start','play-answer','play-report','play-save','play-submit','play-departure','play-growth','choose-kind','make-family'].includes(data.action)))return json(400,{error:'Invalid request'});
    // Closing: nothing new starts, while a round already being played can still be saved.
    // A quest starts at the first island; a later grade continues one already being played.
    if(gate.mode==='closing'&&data?.action==='preparation-start'&&data.grade===learnerGradeOrder[0])return json(409,{code:'maintenance_closing',error:'もうすぐ おやすみの じかんだよ。あたらしい クエストは はじめられないよ。'});
    if(['play-start','play-answer','play-report','play-save','play-submit','play-departure','play-growth'].includes(data?.action)){
      if(!uuid.test(data.player_id??''))return json(400,{error:'Invalid player'});
      // Closing: a round already being played can still be answered.
      if(gate.mode==='closing'&&(data.action==='play-start'||data.action==='play-departure'&&data.op==='start'||data.action==='play-growth'&&['start','check','daily'].includes(data.op)))return json(409,{code:'maintenance_closing',error:'もうすぐ おやすみの じかんだよ。あたらしい ぼうけんは はじめられないよ。'});
      const result=await memberPlay(identity,data,req.headers.get('user-agent'));
      return json(result.status,result.body);
    }
    if(data?.action==='link-status'){
      const result=await linkStatus(identity);
      return json(result.status,result.body);
    }
    if(data?.action==='complete-registration'){
      const result=await completeRegistration(req,identity,data);
      return json(result.status,result.body);
    }
    if(data?.action==='reauth'){
      const result=await reauth(identity,data);
      return json(result.status,result.body);
    }
    // While an account is closing its password is not changed from inside; a reset by
    // mail stays open, or a forgotten password would leave no way to take it back.
    if(data?.action==='change-password'&&await closing(identity))return json(closingRefusal.status,closingRefusal.body);
    if(data?.action==='change-password'||data?.action==='set-password'){
      const result=await changePassword(req,identity,data);
      return json(result.status,result.body);
    }
    if(guardianActions.includes(data?.action)){
      const kind=await transaction(identity,async c=>({status:200,body:{kid:!single(await accountKind(c,identity.id))&&await deviceKindOf(c,identity)==='kid'}}));
      if(kind.status!==200)return json(kind.status,kind.body);
      if(kind.body.kid)return json(403,childDeviceRefusal);
    }
    if(data?.action==='parent-unlock'){
      // Reject revoked original sessions before password verification, then
      // recheck after temporary login/logout before granting management access.
      const eligible=await eligibleAccount(identity);
      if(eligible.status!==200)return json(eligible.status,eligible.body);
      // A guardian's own device opens the menu without a password. The server's record of
      // this sign-in decides it, never the screen. While closing, the password is still asked.
      if(data.password===undefined){
        // So does one person's own account, which has no guardian (13.1.1).
        const own=await transaction(identity,async c=>{const account=await accountKind(c,identity.id);return {status:200,body:{open:(single(account)||await deviceKindOf(c,identity)==='guardian')&&!account?.delete_requested_at}};});
        if(own.status!==200)return json(own.status,own.body);
        if(!own.body.open)return json(403,{error:'保護者の認証ができませんでした。'});
      }else{
        const status=await verifyParentPassword(identity,data.password);
        if(status!==200)return json(status,{error:'保護者の認証ができませんでした。'});
      }
      const grant=await transaction(identity,async()=>({status:200,body:{grant:await issueParentGrant(identity)}}));
      return json(grant.status,grant.body);
    }
    // On a device children use, the menu closes after five minutes without a touch:
    // a grant that is still valid is replaced while its holder keeps using it.
    if(data?.action==='parent-renew'){
      if(!await validParentGrant(identity,data.parent_grant))return json(403,{error:'保護者の認証が必要です。'});
      const grant=await transaction(identity,async c=>{
        const account=(await c.query('select membership,delete_requested_at from learner_accounts.accounts where user_id=$1',[identity.id])).rows[0];
        if(!['test','free'].includes(account?.membership)||account.delete_requested_at)return {status:403,body:{error:'保護者の認証が必要です。'}};
        return {status:200,body:{grant:await issueParentGrant(identity)}};
      });
      return json(grant.status,grant.body);
    }
    if(data?.action==='revoke-sessions'){
      if(!await validParentGrant(identity,data.parent_grant))return json(403,{error:'保護者の認証が必要です。'});
      const allowed=await transaction(identity,async c=>{
        const account=await c.query('select membership,delete_requested_at from learner_accounts.accounts where user_id=$1',[identity.id]);
        if(account.rows[0]?.delete_requested_at)return {status:403,body:{code:'account_deleting',error:'退会の手続き中です。'}};
        return {status:['test','free'].includes(account.rows[0]?.membership)?200:403,body:{}};
      });
      if(allowed.status!==200)return json(allowed.status,allowed.status===401||allowed.body.code?allowed.body:{error:'再ログインしてください。'});
      // Auth ends the other sign-ins; the server then drops what they had been allowed to do.
      const ended=await fetch(backend+'/auth/v1/logout?scope=others',{method:'POST',headers:{apikey:key,Authorization:req.headers.get('authorization')},signal:AbortSignal.timeout(5000)});
      if(!ended.ok)return json(503,{error:'ただいま接続できません。もう一度お試しください。'});
      const revoked=await transaction(identity,async c=>{await c.query('select pg_advisory_xact_lock(hashtextextended($1,904217))',[identity.id]);await revokeOtherSessions(c,identity);return {status:200,body:{revoked:true}};});
      return json(revoked.status,revoked.body);
    }
    // A player is created only through an enrollment permit.
    const enrollmentWrite=enrollmentModes.includes(data?.action);
    if(enrollmentWrite&&!Object.hasOwn(data,'enrollment_grant'))return json(403,{code:'enrollment_parent_required',error:'登録するには保護者の確認が必要です。'});
    if(['update-player','delete-player','restart-adventure','deletion-preview','delete-account','cancel-withdrawal','set-player-pin','correct-birth-date','set-device-kind','make-family','choose-kind'].includes(data?.action)&&!await validParentGrant(identity,data.parent_grant))return json(403,{error:'保護者の認証が必要です。'});
    if(['first-player','add-player','update-player'].includes(data?.action)){
      if(typeof data.nickname!=='string'||data.nickname!==data.nickname.trim()||[...data.nickname].length<1||[...data.nickname].length>24||/[\u0000-\u001f\u007f]/.test(data.nickname)||(data.action!=='update-player'&&(typeof data.grade!=='string'||!(school.test(data.grade)||['adult','other'].includes(data.grade))||typeof data.start_grade!=='string'||!school.test(data.start_grade))))return json(400,{error:'名前と学年を確認してください。'});
    }
    if(['load-progress','save-progress','update-player','delete-player','restart-adventure','set-player-pin','select-player','correct-birth-date'].includes(data?.action)&&!uuid.test(data.player_id??''))return json(400,{error:'Invalid player'});
    if(data?.action==='set-player-pin'&&data.pin!==null&&(typeof data.pin!=='string'||!pinPattern.test(data.pin)))return json(400,{error:'ひみつのパスワードは数字4桁で入力してください。'});
    if(data?.action==='select-player'&&Object.hasOwn(data,'pin')&&(typeof data.pin!=='string'||!pinPattern.test(data.pin)))return json(400,{error:'ひみつのパスワードは数字4桁で入力してください。'});
    if(data?.action==='set-device-kind'&&!deviceKinds.includes(data.device_kind))return json(400,{error:'Invalid request'});
    if(data?.action==='restart-adventure'&&!['departure','own'].includes(data.start))return json(400,{error:'はじめかたを えらんでください。'});
    if(['delete-player','restart-adventure','delete-account'].includes(data?.action)&&data.confirm!==true)return json(400,{error:'削除の確認が必要です。'});
    if(data?.action==='save-progress'&&(
      typeof data.stage_id!=='string'||!/^(?:(?:preschool|e[1-6]|j[1-3]|h[1-3]|sage|champion|cosmos)\.(?:n(?:0[1-9]|[1-4][0-9]|50)|x(?:0[1-9]|1[0-9]|20)|s0[1-5]|checkpoint(?:[1-9]|10))|e1\.(?:forest|bridge|tower))$/.test(data.stage_id)||
      !Number.isInteger(data.correct)||data.correct<0||data.correct>10||typeof data.perfect!=='boolean'||(data.perfect&&data.correct!==10)
    ))return json(400,{error:'Invalid result'});
    if(data&&Object.hasOwn(data,'guest_secret')&&await overLimit(pool,[['handover:'+await rateHash('handover:'+identity.id),HANDOVER_LIMIT]]))return json(429,tooManyAttempts);
    // The server judged these itself: a score sent by a screen is not taken for them.
    if(data?.action==='save-progress'&&servedStage(data.stage_id))return json(400,{code:'server_graded',error:'この ステージの きろくは サーバーが つけています。'});
    const r=await transaction(identity,async(c,liveSessions)=>{
      // Serialize initialization and player creation for this account.
      if(data)await c.query('select pg_advisory_xact_lock(hashtextextended($1,904217))',[identity.id]);
      // An account is made only by complete-registration. Membership is server-assigned;
      // public registration never creates test/admin/premium privileges.
      const account=(await c.query('select user_id,membership,created_at,kind,kind_pending,delete_requested_at from learner_accounts.accounts where user_id=$1',[identity.id])).rows[0];
      if(!account&&data?.action==='initialize')return {status:403,body:{code:'registration_incomplete',error:'登録が終わっていません。'}};
      if(!account||!['test','free'].includes(account.membership))return {status:403,body:{error:'ログインし直してください。'}};
      if(data?.action==='initialize'){await noteSession(c,identity,liveSessions);await applyDeviceMark(c,identity,data.device_mark);}
      // A closing account can be looked at and taken back, and nothing else.
      if(account.delete_requested_at&&data&&!['initialize','delete-account','cancel-withdrawal'].includes(data.action))return {status:403,body:{code:'account_deleting',error:'退会の手続き中です。'}};
      if(['update-player','set-player-pin','correct-birth-date'].includes(data?.action)){
        const booked=(await c.query('select delete_requested_at from learner_accounts.players where user_id=$1 and id=$2',[identity.id,data.player_id])).rows[0];
        if(booked?.delete_requested_at)return {status:409,body:{code:'player_deleting',error:'削除したプレイヤーは変更できません。'}};
      }
      if(data?.action==='deletion-preview')return deletionPreview(c,identity);
      if(single(account)&&['set-device-kind','set-player-pin'].includes(data?.action))return familyOnly;
      // Nothing is restricted or locked before the account has said what it is.
      if(account.kind_pending&&(data?.action==='set-player-pin'||(data?.action==='set-device-kind'&&data.device_kind!=='shared')))return kindRequired;
      if(data?.action==='set-device-kind'){await setDeviceKind(c,identity,data);return accountBody(c,identity,account);}
      if(data?.action==='choose-kind'||data?.action==='make-family'){
        if(data.action==='make-family'){
          if(account.kind_pending)return kindRequired;
          // Device and PIN settings that one person's account hid must not come back.
          if(single(account))await forgetSingleSettings(c,identity);
          await makeFamily(c,identity);
        }else await chooseKind(c,identity,data);
        Object.assign(account,await accountKind(c,identity.id));
        return accountBody(c,identity,account);
      }
      if(enrollmentWrite||['enrollment-begin','enrollment-cancel'].includes(data?.action))return enrollmentRequest(c,identity,account,data);
      if(['preparation-ready','preparation-start','preparation-answer'].includes(data?.action))return preparationRequest(c,identity,data,account.membership==='test');
      if(data?.action==='select-player'){
        const p=(await c.query('select id,slot,nickname,grade,start_grade,created_at,grade_updated_at,pin_hash,pin_version,pin_failures,pin_locked_until,relation,start_pending,state,delete_requested_at,record_epoch from learner_accounts.players where user_id=$1 and id=$2',[identity.id,data.player_id])).rows[0];
        if(!p)return {status:404,body:{error:'プレイヤーを確認できません。'}};
        const refused=playRefusal(p);
        if(refused)return refused;
        if(!p.pin_hash||single(account)){await noteSelectedPlayer(c,identity,p.id);return {status:200,body:{player:publicPlayer(p)}};}
        if(!Object.hasOwn(data,'pin'))return {status:403,body:{code:'pin_required',error:'ひみつのパスワードを いれてね。'}};
        const now=Date.now(),lockedUntil=p.pin_locked_until?new Date(p.pin_locked_until).getTime():0;
        if(lockedUntil>now)return {status:429,body:{code:'pin_locked',error:'5分ほど まってから もういちど ためしてね。'}};
        const valid=await crypto.subtle.verify('HMAC',await parentKey('player-pin-verifier-v1'),signatureBytes(p.pin_hash),pinMessage(p.id,p.pin_version,data.pin));
        if(!valid){
          const failures=(lockedUntil?0:p.pin_failures??0)+1;
          const locked=failures>=5;
          await c.query('update learner_accounts.players set pin_failures=$3,pin_locked_until=$4 where user_id=$1 and id=$2',[identity.id,p.id,Math.min(failures,5),locked?new Date(now+300000).toISOString():null]);
          return {status:locked?429:403,body:{code:locked?'pin_locked':'pin_wrong',error:locked?'5分ほど まってから もういちど ためしてね。':'ひみつのパスワードが ちがうよ。'}};
        }
        await c.query('update learner_accounts.players set pin_failures=0,pin_locked_until=null where user_id=$1 and id=$2',[identity.id,p.id]);
        await noteSelectedPlayer(c,identity,p.id);
        return {status:200,body:{player:publicPlayer(p),player_grant:await issuePlayerGrant(identity,p.id,p.pin_version)}};
      }
      if(['load-progress','save-progress'].includes(data?.action)){
        const own=await c.query('select record_epoch,start_grade,start_pending,pin_hash,pin_version,relation,state,learner_id,delete_requested_at from learner_accounts.players where user_id=$1 and id=$2',[identity.id,data.player_id]);
        if(!own.rowCount)return {status:404,body:{error:'プレイヤーを確認できません。'}};
        const refused=playRefusal(own.rows[0]);
        if(refused)return refused;
        if(!single(account)&&own.rows[0].pin_hash&&!await validPlayerGrant(identity,data.player_id,own.rows[0].pin_version,data.player_grant))return {status:403,body:{code:'pin_required',error:'ひみつのパスワードを いれてね。'}};
        const allOpen=await allOpenPlayer(c,data.player_id);
        if(data.action==='save-progress'){
          // A result from before the adventure was begun again belongs to what was removed.
          if((data.record_epoch??0)!==(own.rows[0].record_epoch??0))return {status:409,body:{code:'record_restarted',error:'ぼうけんは さいしょからに なりました。よみこみなおしてね。'}};
          if(own.rows[0].start_pending)return {status:409,body:{code:'departure_pending',error:'さきに はじめる しまを きめてね。'}};
          const existing=(await c.query('select stage_id,best_correct,perfect from learner_accounts.stage_progress where user_id=$1 and player_id=$2',[identity.id,data.player_id])).rows;
          let seen=existing;
          if(own.rows[0].learner_id){
            await asMember(c,own.rows[0].learner_id);
            seen=mergeProgress(existing,await serverResults(c,own.rows[0].learner_id),learnerStageIds);
            await c.query('set local role kazu_learner_api');
          }
          if(!learnerResultAllowed(own.rows[0].start_grade,data.stage_id,seen,allOpen))return {status:403,body:{error:'このステージはまだ解放されていません。'}};
          await c.query(`insert into learner_accounts.stage_progress as p(user_id,player_id,stage_id,best_correct,perfect)
            values($1,$2,$3,$4,$5) on conflict(player_id,stage_id) do update
            set best_correct=greatest(p.best_correct,excluded.best_correct),perfect=p.perfect or excluded.perfect,updated_at=now()`,
            [identity.id,data.player_id,data.stage_id,data.correct,data.perfect]);
        }
        const rows=(await c.query('select stage_id,best_correct,perfect,updated_at from learner_accounts.stage_progress where user_id=$1 and player_id=$2 order by stage_id',[identity.id,data.player_id])).rows;
        if(!own.rows[0].learner_id)return {status:200,body:{progress:rows,all_open:allOpen}};
        await asMember(c,own.rows[0].learner_id);
        return {status:200,body:{progress:mergeProgress(rows,await serverResults(c,own.rows[0].learner_id),learnerStageIds),all_open:allOpen}};
      }
      if(data?.action==='confirm-players'){await confirmPlayers(c,identity,data);Object.assign(account,await accountKind(c,identity.id));}
      if(data?.action==='correct-birth-date'){
        // Recheck the grant after acquiring the account lock.
        if(!await validParentGrant(identity,data.parent_grant))return {status:403,body:{error:'保護者の認証が必要です。'}};
        // A corrected date must not leave the child in a higher grade than it allows.
        // The grade is never changed silently: the guardian lowers it first.
        const child=(await c.query('select grade,created_at,grade_updated_at,relation from learner_accounts.players where user_id=$1 and id=$2',[identity.id,data.player_id])).rows[0];
        if(child?.relation==='child'&&gradeAbove(currentLearnerGrade(child.grade,child.grade_updated_at??child.created_at),data.birth_date))return {status:400,body:{code:'grade_above',error:'今の学年が、この生年月日の学年より上です。先に学年を下げてから、生年月日を訂正してください。'}};
        await correctBirthDate(c,identity,data);
      }
      if(data?.action==='update-player'){
        // Recheck the grant after acquiring the account lock. Never replace the
        // player or touch stage_progress; the existing UUID and slot stay fixed.
        if(!await validParentGrant(identity,data.parent_grant))return {status:403,body:{error:'保護者の認証が必要です。'}};
        const own=await c.query('select start_grade,grade,created_at,grade_updated_at,relation,birth_date::text as birth_date from learner_accounts.players where user_id=$1 and id=$2',[identity.id,data.player_id]);
        if(!own.rowCount)return {status:404,body:{error:'プレイヤーを確認できません。'}};
        const player=own.rows[0];
        if(Object.hasOwn(data,'start_grade')&&data.start_grade!==player.start_grade)return {status:400,body:{error:'開始学年は変更できません。'}};
        const current=currentLearnerGrade(player.grade,player.grade_updated_at??player.created_at);
        let updated;
        if(Object.hasOwn(data,'grade')&&data.grade!==current){
          if(typeof data.grade!=='string'||!(school.test(data.grade)||['adult','other'].includes(data.grade)))return {status:400,body:{error:'現在の学年を確認してください。'}};
          if(player.relation==='child'&&gradeAbove(data.grade,player.birth_date))return {status:400,body:{code:'grade_above',error:'学年は、生年月日の学年か、それより下を選んでください。'}};
          // Reset only the school-year baseline when explicitly corrected.
          // Never change adventure eligibility, IDs or progress.
          updated=await c.query('update learner_accounts.players set nickname=$3,grade=$4,grade_updated_at=now() where user_id=$1 and id=$2 returning id',[identity.id,data.player_id,data.nickname,data.grade]);
        }else{
          updated=await c.query('update learner_accounts.players set nickname=$3 where user_id=$1 and id=$2 returning id',[identity.id,data.player_id,data.nickname]);
        }
        if(!updated.rowCount)return {status:404,body:{error:'プレイヤーを確認できません。'}};
      }
      if(data?.action==='set-player-pin'){
        if(!await validParentGrant(identity,data.parent_grant))return {status:403,body:{error:'保護者の認証が必要です。'}};
        const version=data.pin===null?null:crypto.randomUUID();
        const hash=version?hex(await crypto.subtle.sign('HMAC',await parentKey('player-pin-verifier-v1'),pinMessage(data.player_id,version,data.pin))):null;
        const updated=await c.query('update learner_accounts.players set pin_hash=$3,pin_version=$4,pin_failures=0,pin_locked_until=null where user_id=$1 and id=$2 returning id',[identity.id,data.player_id,hash,version]);
        if(!updated.rowCount)return {status:404,body:{error:'プレイヤーを確認できません。'}};
      }
      if(data?.action==='delete-player'){
        // The account lock serializes this with all progress writes and enrollment.
        // The password re-check is required on every device.
        if(!await validParentGrant(identity,data.parent_grant))return {status:403,body:{error:'保護者の認証が必要です。'}};
        await deletePlayer(c,identity,data);
      }
      if(data?.action==='restart-adventure'){
        if(!await validParentGrant(identity,data.parent_grant))return {status:403,body:{error:'保護者の認証が必要です。'}};
        const own=(await c.query('select grade,grade_updated_at,created_at from learner_accounts.players where user_id=$1 and id=$2',[identity.id,data.player_id])).rows[0];
        const grade=own&&currentLearnerGrade(own.grade,own.grade_updated_at??own.created_at);
        // The island is decided here, never by what a screen sends.
        await restartAdventure(c,identity,data,data.start==='departure'?null:learnerGradeOrder.includes(grade)?grade:'preschool');
      }
      if(['delete-account','cancel-withdrawal'].includes(data?.action)){
        // Recheck the grant after acquiring the account lock.
        if(!await validParentGrant(identity,data.parent_grant))return {status:403,body:{error:'保護者の認証が必要です。'}};
        if(data.action==='delete-account')await requestWithdrawal(c,identity,data);
        if(data.action==='cancel-withdrawal')await cancelWithdrawal(c,identity);
        account.delete_requested_at=(await c.query('select delete_requested_at from learner_accounts.accounts where user_id=$1',[identity.id])).rows[0]?.delete_requested_at??null;
      }
      return accountBody(c,identity,account);
    });
    return json(r.status,r.body);
  }catch(e){console.error('Learner account error',e?.code??e?.name);return json(503,{error:'ただいま接続できません。もう一度お試しください。'});}
});
