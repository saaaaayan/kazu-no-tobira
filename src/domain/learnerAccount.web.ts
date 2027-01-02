// Web account client. The public sample does not import or publish this module.
const backend = 'https://jxitjcfgavemddlbygzx.supabase.co';
const publicKey = 'sb_publishable_RS7TMRvjDnDhUpxlKBJ3sA_-hmDryOT';
export const accountURL = 'https://game.kazu-no-tobira.com/account/';
export const maintenanceAccess = {statusURL:backend+'/functions/v1/learner-account?status=maintenance',apikey:publicKey,authURL:backend+'/auth/v1'};
let unavailable:(()=>void)|undefined;
export function onLearnerUnavailable(listener:()=>void){unavailable=listener;}
export class LearnerRequestError extends Error{
  status:number;
  constructor(status:number,message:string){super(message);this.status=status;}
}
export type LearnerPlayer = {id:string;slot:number;nickname:string;grade:string;start_grade:string;record_epoch?:number;pin_required?:boolean;
  relation?:'self'|'child'|null;state?:'active'|'held'};
export type LearnerAccount = {account:{user_id:string;membership:'test'|'free';needs_confirmation?:boolean;delete_at?:string|null;removed_children?:number;device_kind?:'guardian'|'kid'|'shared';kind?:'individual'|'family';kind_pending?:boolean}|null;players:LearnerPlayer[]};
export type NewLearnerPlayer = {nickname:string;grade:string;start_grade:string;relation?:'self'|'child';birth_date?:string;consent_version?:string;departure?:boolean};
// One password re-check for one operation; sent back with that operation.
export type LearnerProof = {proof_id:string;operation_id:string};
export type ReauthOperation = 'confirm-players'|'delete-player'|'delete-account'|'set-device-kind'|'restart-adventure';
// The consent text a child's guardian is shown. The server holds the same value.
export const consentVersion='draft-2026-12-31-2';
// A player the guardian has not answered about, or one left stopped, cannot play.
export function playableLearnerPlayer(p:LearnerPlayer){return p.relation!==null&&p.state!=='held';}
type SessionKind = 'login'|'recovery'|'invite'|'register';
let mailAddress = '';
let token: string | undefined;
let kind: SessionKind | undefined;
type SavedLogin={generation:string;refreshToken:string};
type LiveLogin=SavedLogin&{expiresAt:number;persistent:boolean};
type TokenResponse={access_token?:string;refresh_token?:string;expires_in?:number;user?:{id?:string}};
const storageKey='kazu.learner.login.v1';
const lastPlayerKey='kazu.learner.last-player.v1';
let loginSession:LiveLogin|undefined;
let refreshPending:Promise<void>|undefined;
function clear(){token=undefined;kind=undefined;loginSession=undefined;mailAddress='';}
export class LearnerEnrollmentReauth extends Error{constructor(){super('登録するには保護者の確認が必要です。');}}
export class PreparationUnavailable extends Error{constructor(){super('じゅんびクエストの もんだいを じゅんびちゅうだよ。');}}
export class LearnerRegistrationIncomplete extends Error{
  constructor(){super('登録が終わっていません。「パスワードを忘れた方」からメールを送ると、登録の続きができます。');}
}
export class LearnerPinRequired extends Error{
  constructor(){super('ひみつのパスワードを いれてね。');}
}
// A refusal whose message was written for the person at the screen.
export class LearnerRefusal extends Error{}
export class LearnerSessionEnded extends Error{
  constructor(){super('ログインの有効期限が切れました。保護者の方がログインしてください。');}
}
// Store the rotating refresh credential separately from the last-player preference.
// Never store passwords, emails, access tokens, player names or learning records.
function storage():Storage|undefined{
  try{return typeof window!=='undefined'&&typeof navigator!=='undefined'&&navigator.locks?window.localStorage:undefined;}catch{return undefined;}
}
function savedLogin():SavedLogin|undefined{
  try{
    const raw=storage()?.getItem(storageKey);if(!raw)return;
    const v=JSON.parse(raw);
    if(typeof v.generation==='string'&&/^[a-f0-9-]{36}$/.test(v.generation)&&typeof v.refreshToken==='string'&&v.refreshToken.length>0&&v.refreshToken.length<=4096)return {generation:v.generation,refreshToken:v.refreshToken};
  }catch{}
}
export function hasSavedLearnerLogin(){return Boolean(savedLogin());}
function storeLogin(value:SavedLogin):boolean{
  try{const st=storage();if(!st)return false;st.setItem(storageKey,JSON.stringify({generation:value.generation,refreshToken:value.refreshToken}));return true;}catch{return false;}
}
function forgetLogin(generation?:string){
  try{
    if(generation&&savedLogin()?.generation===generation){
      const st=storage();
      st?.removeItem(storageKey);
      st?.removeItem(lastPlayerKey);
    }
  }catch{}
}
// A player preference is not an authorization credential. Bind it to the current
// persistent login and resolve it only against the server-owned player list.
function currentPersistentGeneration():string|undefined{
  const session=loginSession;
  return session?.persistent&&learnerSignedIn()&&savedLogin()?.generation===session.generation?session.generation:undefined;
}
export function rememberLearnerPlayer(account:LearnerAccount,id:string){
  const generation=currentPersistentGeneration();
  if(!generation||!account.account||!account.players.some(p=>p.id===id))return;
  try{storage()?.setItem(lastPlayerKey,JSON.stringify({generation,playerId:id}));}catch{}
}
export function forgetLearnerPlayer(id:string){
  try{const st=storage();const saved=JSON.parse(st?.getItem(lastPlayerKey)??'null');if(saved?.generation===currentPersistentGeneration()&&saved?.playerId===id)st?.removeItem(lastPlayerKey);}catch{}
}
export function resumeLearnerPlayer(account:LearnerAccount):LearnerPlayer|undefined{
  if(!learnerSignedIn()||!account.account)return;
  const generation=currentPersistentGeneration();
  if(generation){
    try{
      const raw=storage()?.getItem(lastPlayerKey);
      if(raw){
        const saved=JSON.parse(raw);
        if(saved?.generation===generation&&typeof saved.playerId==='string'){
          const player=account.players.find(p=>p.id===saved.playerId&&playableLearnerPlayer(p));
          if(player)return player;
        }
      }
    }catch{}
  }
  return account.players.length===1&&playableLearnerPlayer(account.players[0])?account.players[0]:undefined;
}
function locked<T>(fn:()=>Promise<T>):Promise<T>{
  return typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request(storageKey,fn):fn();
}
export function learnerSessionWasReplaced(){return Boolean(loginSession?.persistent&&savedLogin()?.generation!==loginSession.generation);}
export function discardReplacedLearnerLogin(){if(learnerSessionWasReplaced())clear();}
function validateGeneration(){
  if(learnerSessionWasReplaced()){clear();throw new LearnerSessionEnded();}
}
function installLogin(result:TokenResponse,generation:string,persist:boolean){
  if(!result.access_token)throw new Error('認証できませんでした。');
  token=result.access_token;kind='login';
  loginSession=result.refresh_token?{
    generation,refreshToken:result.refresh_token,
    expiresAt:Date.now()+Math.max(1,Number(result.expires_in)||3600)*1000,
    persistent:persist&&storeLogin({generation,refreshToken:result.refresh_token}),
  }:undefined;
}
async function transport(path:string,body?:unknown,authToken?:string,method?:string){
  const headers:Record<string,string>={apikey:publicKey};
  if(authToken)headers.Authorization='Bearer '+authToken;
  if(body!==undefined)headers['Content-Type']='application/json';
  try{
    const response=await fetch(backend+path,{method:method??(body===undefined?'GET':'POST'),headers,body:body===undefined?undefined:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
    if(response.status===503)unavailable?.();
    return response;
  }catch{throw new Error('通信できませんでした。接続を確認して、もう一度お試しください。');}
}
function checkResponse(response:Response){
  if(response.status===429)throw new LearnerRequestError(429,'少し時間をおいて、もう一度お試しください。');
  if(response.status>=500)throw new LearnerRequestError(response.status,'サーバーで一時的なエラーが発生しました。時間をおいて、もう一度お試しください。');
  if(!response.ok)throw new LearnerRequestError(response.status,'手続きができませんでした。入力内容を確認して、もう一度お試しください。');
  return response;
}
async function refreshLogin(force=false){
  if(refreshPending)return refreshPending;
  if(!loginSession)return;
  const previous=loginSession;
  if(!force&&token&&previous.expiresAt>Date.now()+60000){validateGeneration();return;}
  const work=locked(async()=>{
    if(loginSession?.generation!==previous.generation)throw new LearnerSessionEnded();
    validateGeneration();
    const latest=previous.persistent?savedLogin():previous;
    if(!latest||latest.generation!==previous.generation)throw new LearnerSessionEnded();
    const response=await transport('/auth/v1/token?grant_type=refresh_token',{refresh_token:latest.refreshToken});
    if(!response.ok){
      // Do not discard the credential on an outage, rate limit or unknown error.
      const detail=await response.json().catch(()=>({}));
      const terminal=['refresh_token_not_found','refresh_token_already_used','session_not_found','session_expired','user_not_found','user_banned','invalid_grant'];
      if([400,401,403].includes(response.status)&&terminal.includes(detail.error_code??detail.code??detail.error)){
        forgetLogin(previous.generation);clear();throw new LearnerSessionEnded();
      }
      checkResponse(response);
    }
    const next:TokenResponse=await response.json();
    if(!next.access_token||!next.refresh_token)throw new Error('ログインの更新ができませんでした。もう一度お試しください。');
    validateGeneration();
    installLogin(next,previous.generation,previous.persistent);
    // If storage became unavailable, avoid leaving a stale rotating token.
    if(previous.persistent&&!loginSession?.persistent)forgetLogin(previous.generation);
  });
  refreshPending=work;
  try{await work;}finally{if(refreshPending===work)refreshPending=undefined;}
}
export async function restoreLearner():Promise<LearnerAccount|null>{
  const saved=savedLogin();
  if(learnerSessionWasReplaced()){clear();return null;}
  if(!loginSession&&!saved){if(learnerSignedIn())return await initializeLearner();return null;}
  if(!loginSession&&saved){loginSession={...saved,expiresAt:0,persistent:true};kind='login';}
  try{await refreshLogin();return await initializeLearner();}
  catch(error){if(error instanceof LearnerSessionEnded)return null;throw error;}
}
export async function keepLearnerLoginAlive(){
  if(kind==='login'&&loginSession)await refreshLogin();
}

export function validPassword(password:string){
  return [...password].length>=8 && new TextEncoder().encode(password).length<=72;
}
function checkPassword(password:string){
  if(!validPassword(password))throw new Error('パスワードは8文字以上、UTF-8で72バイト以内にしてください。');
}
// Our server ended this sign-in (a password change). Auth may still refresh it, so drop it here.
async function dropRevokedLogin(response:Response){
  if(response.status!==401||(await response.clone?.().json().catch(()=>null))?.code!=='session_revoked')return;
  if(kind==='login')forgetLogin(loginSession?.generation??savedLogin()?.generation);
  clear();throw new LearnerSessionEnded();
}
async function request(path:string,body?:unknown,authenticated=false,method?:string){
  if(authenticated&&kind==='login'&&loginSession)await refreshLogin();
  if(authenticated&&!token)throw new LearnerSessionEnded();
  let response=await transport(path,body,authenticated?token:undefined,method);
  if(authenticated)await dropRevokedLogin(response);
  if(response.status===401&&authenticated){
    if(kind==='login'&&loginSession){
      await refreshLogin(true);
      response=await transport(path,body,token,method);
      await dropRevokedLogin(response);
      // If a freshly refreshed token is still rejected, retain the session
      // unless Auth itself explicitly invalidated it.
      if(response.status===401)throw new Error('認証を確認できませんでした。もう一度お試しください。');
    }else{clear();throw new LearnerSessionEnded();}
  }
  // The existing learner API distinguishes password rejection from other
  // forbidden requests. Only that exact response receives a password message.
  if(path==='/functions/v1/learner-account'&&typeof body==='object'&&body!==null&&'action' in body&&body.action==='parent-unlock'&&response.status===403){
    const detail=await response.json().catch(()=>null);
    if(detail?.error==='保護者の認証ができませんでした。')throw new Error('パスワードが正しくありません。');
  }
  if(path==='/functions/v1/learner-account'&&typeof body==='object'&&body!==null&&'action' in body&&['select-player','load-progress','save-progress'].includes(String(body.action))&&[403,429].includes(response.status)){
    const detail=await response.clone().json().catch(()=>null);
    if(detail?.code==='pin_required')throw new LearnerPinRequired();
    if(detail?.code==='pin_wrong')throw new Error('ひみつのパスワードが ちがうよ。もういちど いれてね。');
    if(detail?.code==='pin_locked')throw new Error('5分ほど まってから もういちど ためしてね。');
  }
  if(path==='/functions/v1/learner-account'&&typeof body==='object'&&body!==null&&'action' in body){
    // These refusals carry a message written for the person at the screen.
    if([400,403,409,429].includes(response.status)&&!response.bodyUsed){
      const detail=await response.clone().json().catch(()=>null);
      if(typeof detail?.error==='string'&&shownRefusals.includes(detail.code)){
        // The server ended every sign-in without knowing whether the password changed.
        const signedOut=detail.code==='password_unknown';
        if(signedOut){forgetLogin(loginSession?.generation??savedLogin()?.generation);clear();}
        throw Object.assign(new LearnerRefusal(detail.error),{signedOut,code:detail.code});
      }
    }
    if(body.action==='initialize'&&await incompleteRegistration(response)){
      forgetLogin(loginSession?.generation??savedLogin()?.generation);clear();
      throw new LearnerRegistrationIncomplete();
    }
    if(body.action==='register'&&[400,403,409].includes(response.status)){
      const detail=await response.json().catch(()=>null);
      if(typeof detail?.error==='string'&&detail.code)throw new Error(detail.error);
    }
    if(['first-player','add-player','enrollment-begin'].includes(String(body.action))&&response.status===403){
      const detail=await response.json().catch(()=>null);
      if(detail?.code==='enrollment_parent_required')throw new LearnerEnrollmentReauth();
    }
    if(String(body.action).startsWith('preparation-')&&[400,409].includes(response.status)){
      const detail=await response.json().catch(()=>null);
      if(detail?.code==='preparation_unavailable')throw new PreparationUnavailable();
      if(detail?.code==='preparation_invalid_answer')throw new Error('こたえの かきかたを たしかめてね。');
    }
  }
  return checkResponse(response);
}
const shownRefusals=['reauth_failed','proof_required','invalid_birth_date','consent_outdated','relation_required',
  'limit','already_done','confirm_required','under_age','outdated_documents','agreement_required','invalid_players','player_missing','self_player','not_child',
  'player_held','player_unconfirmed','grade_above','island_above','invalid_password','password_refused','password_unknown','link_expired',
  'deletion_due','record_restarted','account_deleting','player_deleting','already_registered','email_change_pending','registration_retry','finish_first','adult_required','signup_refused','handover_unavailable'];
const redirect = '?redirect_to='+encodeURIComponent(accountURL);
// The documents the sign-up screen shows. The server holds the same values.
export const documentVersions={terms:'draft-2026-12-31',privacy:'draft-2026-12-31'};
// Age in full years on today's date in Japan; null if this is not a real past date.
// The screen uses it so that nobody under 18 is asked for anything else.
// The same rule as the server's: the school grade for a date of birth, and no choice above it.
export const childGradeOrder=['preschool','e1','e2','e3','e4','e5','e6','j1','j2','j3','h1','h2','h3','adult'];
export function standardGrade(birthDate:string,now=new Date()):string|null{
  if(ageInJapan(birthDate,now)===null)return null;
  const [year,month,day]=birthDate.split('-').map(Number);
  const cohort=month>4||(month===4&&day>1)?year:year-1;
  const today=new Date(now.getTime()+9*60*60*1000);
  const school=today.getUTCFullYear()-(today.getUTCMonth()<3?1:0);
  return childGradeOrder[Math.min(Math.max(school-cohort-6,0),childGradeOrder.length-1)];
}
export function ageInJapan(birthDate:string,now=new Date()):number|null{
  const match=birthDate.match(/^(\d{4})-(\d\d)-(\d\d)$/);
  if(!match)return null;
  const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
  const born=new Date(Date.UTC(year,month-1,day));
  if(born.getUTCFullYear()!==year||born.getUTCMonth()!==month-1||born.getUTCDate()!==day)return null;
  const today=new Date(now.getTime()+9*60*60*1000);
  const before=today.getUTCMonth()+1<month||(today.getUTCMonth()+1===month&&today.getUTCDate()<day);
  const age=today.getUTCFullYear()-year-(before?1:0);
  return age>=0&&age<=130?age:null;
}
// Only the address is sent. The password and the kind of account are chosen later,
// on the page the mail links to.
export async function requestLearnerRegistration({email}:{email:string}){
  await request('/functions/v1/learner-account',{action:'register',email});
}
// Ends the sign-in on every other device, for a lost or shared device.
export async function revokeOtherLearnerSessions(parentGrant:string):Promise<void>{
  requireLogin();
  const result=await(await request('/functions/v1/learner-account',{action:'revoke-sessions',parent_grant:parentGrant},true)).json();
  if(result.revoked!==true)throw new Error('ほかの端末のログアウトを確認できませんでした。');
}
export async function requestLearnerRecovery(email:string){
  await request('/auth/v1/recover'+redirect,{email});
}
export type Callback = {type:'none'|'error'}|{type:'signup'|'recovery'|'invite'|'magiclink'|'email_change';accessToken:string};
export function parseLearnerCallback(hash:string,search=''):Callback {
  const p=new URLSearchParams(hash.replace(/^#/,''));
  const q=new URLSearchParams(search);
  if(p.has('error')||p.has('error_code')||q.has('error')||q.has('error_code'))return {type:'error'};
  if(!p.has('access_token')&&!p.has('refresh_token')&&!p.has('type'))return {type:'none'};
  const accessToken=p.get('access_token')??'';
  const type=p.get('type');
  if(!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(accessToken)||accessToken.length>8192)return {type:'error'};
  if(type==='signup'||type==='recovery'||type==='invite'||type==='magiclink'||type==='email_change')return {type,accessToken};
  return {type:'error'};
}
// On a page opened from a mail link, an ended sign-in means the link is too old.
async function onLink<T>(work:()=>Promise<T>):Promise<T>{
  try{return await work();}
  catch(error){
    if(error instanceof LearnerSessionEnded)throw new LearnerRefusal('リンクの期限が切れています。メールをもう一度送ってください。');
    throw error;
  }
}
export async function acceptLearnerCallback(callback:Callback):Promise<'confirmed'|'recovery'|'invite'|'register'|'login'|'none'> {
  clear();
  if(callback.type==='none')return 'none';
  const expired='リンクが無効か、有効期限が切れています。メールをもう一度送ってください。';
  if(callback.type==='error'||!('accessToken' in callback))throw new Error(expired);
  token=callback.accessToken;
  try{
    const response=await transport('/auth/v1/user',undefined,token);
    if([401,403].includes(response.status))throw new Error(expired);
    const user:{id?:string;email?:string;email_confirmed_at?:string;is_anonymous?:boolean}=await checkResponse(response).json();
    if(!user.id||!user.email_confirmed_at||user.is_anonymous)throw new Error('メールアドレスを確認できませんでした。');
    if(callback.type==='signup'||callback.type==='recovery'||callback.type==='invite'){
      // Someone who has no account yet finishes registering, whichever mail brought them.
      const status=await(await onLink(()=>request('/functions/v1/learner-account',{action:'link-status'},true))).json();
      if(status.account===false&&status.administrator===false){
        kind='register';mailAddress=user.email??'';
        return 'register';
      }
      if(status.account!==true&&status.administrator!==true)throw new Error('登録の状態を確認できませんでした。');
      if(callback.type!=='signup'){kind=callback.type;return callback.type;}
    }
    // Do not automatically enroll or sign in from an unsolicited link.
    kind='login';
    await logoutTemporary();
    return callback.type==='signup'||callback.type==='email_change'?'confirmed':'login';
  }catch(e){clear();throw e;}
}
// The address the mail link was sent to, shown before anything is agreed to.
export function learnerLinkAddress(){return kind==='register'?mailAddress:'';}
// Leaving the page without registering ends the link's sign-in.
export function discardLearnerLink(){
  if(kind!=='register')return;
  const linkToken=token;
  clear();
  if(linkToken)void transport('/auth/v1/logout?scope=local',{},linkToken).catch(()=>{});
}
// Refusals after which this link can do nothing more.
const linkSpent=['already_registered','registration_retry','email_change_pending','link_expired','outdated_documents'];
// Sets the password and records the agreements in one request. The link's own
// sign-in ends; the screen then signs in with the password just typed.
export type AccountKind='individual'|'family';
export async function completeLearnerRegistration(password:string,accountKind:AccountKind):Promise<{email:string}>{
  if(kind!=='register')throw new Error('メールのリンクを開き直してください。');
  checkPassword(password);
  const email=mailAddress;
  let result:{registered?:boolean};
  try{
    result=await(await onLink(()=>request('/functions/v1/learner-account',{action:'complete-registration',password,kind:accountKind,
      terms_version:documentVersions.terms,privacy_version:documentVersions.privacy,agree_terms:true,confirm_privacy:true},true))).json();
  }catch(error){
    if(linkSpent.includes((error as {code?:string}).code??''))discardLearnerLink();
    throw error;
  }
  if(result.registered!==true)throw new Error('登録できませんでした。メールをもう一度送ってください。');
  clear();
  return {email};
}
export async function finishLearnerPassword(password:string){
  if(kind!=='recovery'&&kind!=='invite')throw new Error('メールのリンクを開き直してください。');
  checkPassword(password);
  // The server changes the password and ends every sign-in, this one included.
  const result=await(await onLink(()=>request('/functions/v1/learner-account',{action:'set-password',password},true))).json();
  if(result.changed!==true)throw new Error('パスワードを設定できませんでした。');
  forgetLogin(savedLogin()?.generation);clear();
  return {signedOutEverywhere:result.signed_out_everywhere===true};
}
async function incompleteRegistration(response:Response){
  if(response.status!==403)return false;
  const detail=await response.clone().json().catch(()=>null);
  return detail?.code==='registration_incomplete';
}
export async function loginLearner(email:string,password:string):Promise<LearnerAccount>{
  return locked(async()=>{
    const result:TokenResponse=await(await request('/auth/v1/token?grant_type=password',{email,password})).json();
    if(!result.access_token)throw new Error('認証できませんでした。');
    const previous=savedLogin();
    clear();
    forgetLogin(previous?.generation);
    installLogin(result,globalThis.crypto.randomUUID(),Boolean(storage()));
    // Do not log out for a transient failure fetching the account.
    const response=await transport('/functions/v1/learner-account',{action:'initialize',...deviceMarkField()},token);
    await dropRevokedLogin(response);
    if(await incompleteRegistration(response)){
      // Nothing can be done with this user, so do not keep it signed in.
      const generation=loginSession?.generation;
      try{await logoutTemporary();}catch{clear();}
      forgetLogin(generation);
      throw new LearnerRegistrationIncomplete();
    }
    return checkResponse(response).json();
  });
}
function requireLogin(){if(kind!=='login'||(!token&&!loginSession))throw new Error('ログインしてください。');}
// A normal account password change requires proof of the current password,
// independently of optional Auth dashboard reauthentication settings.
export function learnerSignedIn(){return kind==='login'&&Boolean(token||loginSession)&&!learnerSessionWasReplaced();}
export async function changeLearnerPassword(currentPassword:string,newPassword:string):Promise<{signedOutEverywhere:boolean}>{
  requireLogin();
  checkPassword(newPassword);
  if(!currentPassword)throw new Error('現在のパスワードを入力してください。');
  if(currentPassword===newPassword)throw new Error('現在と異なるパスワードを設定してください。');
  const previousSession=loginSession;
  // The server checks the current password, changes it and ends every sign-in.
  const result=await(await request('/functions/v1/learner-account',{action:'change-password',current_password:currentPassword,password:newPassword},true)).json();
  if(result.changed!==true)throw new Error('パスワードを変更できませんでした。');
  forgetLogin(previousSession?.generation);clear();
  return {signedOutEverywhere:result.signed_out_everywhere===true};
}

// A random value of this browser, kept through logouts. The server decides what it means, and
// only for the account that is signed in.
const deviceMarkKey='kazu.device.mark.v1';
function deviceMarkField():{device_mark?:string}{
  try{
    const st=window.localStorage;
    let mark=st.getItem(deviceMarkKey);
    if(!mark||!/^[A-Za-z0-9_-]{43}$/.test(mark)){
      mark=btoa(String.fromCharCode(...globalThis.crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
      st.setItem(deviceMarkKey,mark);
    }
    return {device_mark:mark};
  }catch{return {};}
}
// Whether to hide the guardian's things. Before the server has answered, as it was last time.
const kidDeviceKey='kazu.device.kid.v1';
export function kidDeviceShown(account?:LearnerAccount['account']):boolean{
  try{
    const st=window.localStorage;
    if(!account)return st.getItem(kidDeviceKey)==='1';
    if(account.device_kind==='kid')st.setItem(kidDeviceKey,'1');else st.removeItem(kidDeviceKey);
  }catch{}
  return account?.device_kind==='kid';
}
export async function initializeLearner():Promise<LearnerAccount>{
  requireLogin();
  return (await request('/functions/v1/learner-account',{action:'initialize',...deviceMarkField()},true)).json();
}
export type EnrollmentMode='first-player'|'add-player';
export async function beginLearnerEnrollment(mode:EnrollmentMode,parentGrant?:string):Promise<string>{
  requireLogin();
  const result=await(await request('/functions/v1/learner-account',{action:'enrollment-begin',mode,...(parentGrant?{parent_grant:parentGrant}:{})},true)).json();
  if(typeof result.enrollment_grant!=='string'||!/^[0-9a-f]{64}$/.test(result.enrollment_grant))throw new Error('登録の準備ができませんでした。');
  resetPreparationPasses();questGrant=result.enrollment_grant;
  return result.enrollment_grant;
}
export async function cancelLearnerEnrollment(grant:string):Promise<void>{
  requireLogin();
  await request('/functions/v1/learner-account',{action:'enrollment-cancel',enrollment_grant:grant},true);
}
// The quest's signed answers and passes, kept only for the enrollment in progress.
type QuestTrail={results:[string,boolean][];signature:string};
let questGrant='',questTrail:QuestTrail|undefined;
const questPasses=new Map<string,string>();
export function resetPreparationPasses(){questPasses.clear();questTrail=undefined;}
export async function finishLearnerEnrollment(mode:EnrollmentMode,player:NewLearnerPlayer,grant:string):Promise<LearnerAccount&{created_player_id:string}>{
  requireLogin();
  return (await request('/functions/v1/learner-account',{action:mode,...player,...(questPasses.has(player.start_grade)?{preparation_pass:questPasses.get(player.start_grade)}:{}),enrollment_grant:grant},true)).json();
}
// The password goes to our server only, which answers with a single-use proof.
export async function reauthLearner(password:string,operation:ReauthOperation,target:string,content:object):Promise<LearnerProof>{
  requireLogin();
  if(!password)throw new Error('パスワードを入力してください。');
  const operation_id=globalThis.crypto.randomUUID();
  const result=await(await request('/functions/v1/learner-account',{action:'reauth',password,operation,target,content,operation_id},true)).json();
  if(typeof result.proof_id!=='string')throw new Error('保護者の認証ができませんでした。');
  return {proof_id:result.proof_id,operation_id};
}
async function playerOperation(action:string,fields:object):Promise<LearnerAccount>{
  requireLogin();
  return (await request('/functions/v1/learner-account',{action,...fields},true)).json();
}
export type PlayerAnswer={id:string;relation:'self'|'child';birth_date?:string;consent_version?:string};
export type PlayerConfirmation={players:PlayerAnswer[];password:string};
export async function chooseLearnerKind(accountKind:AccountKind,parentGrant:string):Promise<LearnerAccount>{
  return playerOperation('choose-kind',{kind:accountKind,parent_grant:parentGrant});
}
export async function makeLearnerFamily(parentGrant:string):Promise<LearnerAccount>{
  return playerOperation('make-family',{parent_grant:parentGrant});
}
export async function confirmLearnerPlayers({players,password}:PlayerConfirmation):Promise<LearnerAccount>{
  const content={terms_version:documentVersions.terms,privacy_version:documentVersions.privacy,agree_terms:true,confirm_privacy:true,players};
  return playerOperation('confirm-players',{...content,...await reauthLearner(password,'confirm-players','',content)});
}
export async function correctLearnerBirthDate(id:string,birthDate:string,parentGrant:string):Promise<LearnerAccount>{
  return playerOperation('correct-birth-date',{player_id:id,birth_date:birthDate,parent_grant:parentGrant});
}
export type PreparationCard={id:string;type:'number'|'choice';prompt:string;question:string;choices?:string[];tokens?:string[];question_token:string};
export async function preparationReady():Promise<{available:boolean;preview:boolean}>{
  requireLogin();
  const result=await(await request('/functions/v1/learner-account',{action:'preparation-ready'},true)).json();
  return {available:result.available===true,preview:result.preview===true};
}
export async function loadPreparationDeck(grade:string):Promise<PreparationCard[]>{
  requireLogin();
  // Every deck is judged on its own answers, also when the same island is tried again.
  questTrail=undefined;
  const result=await(await request('/functions/v1/learner-account',{action:'preparation-start',grade},true)).json();
  if(result.grade!==grade||!Array.isArray(result.questions)||result.questions.length!==7||new Set(result.questions.map((q:PreparationCard)=>q.id)).size!==7||
     result.questions.some((q:PreparationCard)=>typeof q.id!=='string'||!['number','choice'].includes(q.type)||typeof q.prompt!=='string'||typeof q.question!=='string'||!/^[0-9a-f]{64}$/.test(q.question_token)|| (q.type==='choice'&&(!Array.isArray(q.choices)||q.choices.length<2))))throw new PreparationUnavailable();
  return result.questions;
}
export async function gradePreparationAnswer(card:PreparationCard,answer:string|null):Promise<boolean>{
  requireLogin();
  const result=await(await request('/functions/v1/learner-account',{action:'preparation-answer',question_id:card.id,question_token:card.question_token,answer,enrollment_grant:questGrant,...(questTrail?{trail:questTrail}:{})},true)).json();
  if(typeof result.correct!=='boolean')throw new Error('こたえを かくにんできなかったよ。');
  questTrail=result.trail;
  if(result.pass)questPasses.set(result.pass.grade,result.pass.signature);
  return result.correct;
}
// Without a password only a guardian's own device is let in: the server decides.
export async function unlockLearnerParent(password?:string):Promise<string>{
  requireLogin();
  return parentGrantFrom({action:'parent-unlock',...(password===undefined?{}:{password})});
}
export async function renewLearnerParent(parentGrant:string):Promise<string>{
  requireLogin();
  return parentGrantFrom({action:'parent-renew',parent_grant:parentGrant});
}
async function parentGrantFrom(body:object):Promise<string>{
  const result:{grant?:string}=await(await request('/functions/v1/learner-account',body,true)).json();
  if(typeof result.grant!=='string'||!/^\d{10}\.[0-9a-f]{64}$/.test(result.grant))throw new Error('保護者の認証ができませんでした。');
  return result.grant;
}
// The password is given to turn the switch on and to leave a child's device.
export async function setLearnerDeviceKind(parentGrant:string,deviceKind:'guardian'|'shared'|'kid',password?:string):Promise<LearnerAccount>{
  const proof=deviceKind==='guardian'||password!==undefined?await reauthLearner(password??'','set-device-kind','',{device_kind:deviceKind}):{};
  return playerOperation('set-device-kind',{device_kind:deviceKind,parent_grant:parentGrant,...proof,...deviceMarkField()});
}
export async function updateLearnerPlayer(id:string,player:Pick<NewLearnerPlayer,'nickname'>&Partial<Pick<NewLearnerPlayer,'grade'>>,parentGrant:string):Promise<LearnerAccount>{
  requireLogin();
  return (await request('/functions/v1/learner-account',{action:'update-player',nickname:player.nickname,...(player.grade===undefined?{}:{grade:player.grade}),player_id:id,parent_grant:parentGrant},true)).json();
}
export async function restartLearnerAdventure(id:string,parentGrant:string,password:string,start:'departure'|'own'):Promise<LearnerAccount>{
  const proof=await reauthLearner(password,'restart-adventure',id,{start});
  return playerOperation('restart-adventure',{player_id:id,parent_grant:parentGrant,confirm:true,start,...proof});
}
export async function deleteLearnerPlayer(id:string,parentGrant:string,password:string):Promise<LearnerAccount>{
  const proof=await reauthLearner(password,'delete-player',id,{});
  return playerOperation('delete-player',{player_id:id,parent_grant:parentGrant,confirm:true,...proof});
}
// Deleting is booked: until the date shown it can be taken back.
export type LearnerDeletionPreview={records:{id:string;stages:number}[];delete_at:string};
export async function previewLearnerDeletion(parentGrant:string):Promise<LearnerDeletionPreview>{
  requireLogin();
  return (await request('/functions/v1/learner-account',{action:'deletion-preview',parent_grant:parentGrant},true)).json();
}
export async function requestLearnerWithdrawal(parentGrant:string,password:string):Promise<LearnerAccount>{
  const proof=await reauthLearner(password,'delete-account','',{});
  return playerOperation('delete-account',{parent_grant:parentGrant,confirm:true,...proof});
}
export async function cancelLearnerWithdrawal(parentGrant:string):Promise<LearnerAccount>{
  return playerOperation('cancel-withdrawal',{parent_grant:parentGrant});
}
export async function setLearnerPlayerPin(id:string,pin:string|null,parentGrant:string):Promise<LearnerAccount>{
  requireLogin();
  if(pin!==null&&!/^[0-9]{4}$/.test(pin))throw new Error('ひみつのパスワードは数字4桁で入力してください。');
  return (await request('/functions/v1/learner-account',{action:'set-player-pin',player_id:id,pin,parent_grant:parentGrant},true)).json();
}
// The server verifies ownership, PIN and lockout before issuing a player-bound grant.
export async function selectLearnerPlayer(id:string,pin?:string):Promise<LearnerPlayer&{player_grant?:string}>{
  requireLogin();
  const result:{player?:LearnerPlayer;player_grant?:string}=await(await request('/functions/v1/learner-account',{action:'select-player',player_id:id,...(pin===undefined?{}:{pin})},true)).json();
  const player=result.player;
  if(!player||player.id!==id||!/^(preschool|e[1-6]|j[1-3]|h[1-3])$/.test(player.start_grade)|| (player.pin_required&&(typeof result.player_grant!=='string'||!/^\d{10}\.[0-9a-f]{64}$/.test(result.player_grant))))throw new Error('プレイヤーを確認できませんでした。');
  return {...player,player_grant:result.player_grant};
}
export function learnerTrialURL(grade:string){
  if(!/^(preschool|e[1-6]|j[1-3]|h[1-3])$/.test(grade))throw new Error('開始学年を確認してください。');
  // Only a non-identifying grade, never a token, name, player ID or email.
  return '/?learner_trial_grade='+encodeURIComponent(grade);
}
async function logoutTemporary(){
  try{if(token)checkResponse(await transport('/auth/v1/logout?scope=local',{},token));}finally{clear();}
}
export async function logoutLearner(){
  const generation=loginSession?.generation??savedLogin()?.generation;
  try{
    if(loginSession)await refreshLogin();
    await locked(async()=>{
      validateGeneration();
      if(token)checkResponse(await transport('/auth/v1/logout?scope=local',{},token));
      forgetLogin(generation);
    });
  }finally{forgetLogin(generation);clear();}
}

// One step of a round for a registered player. The status and body come back as they are:
// the game shows the server's message, and asks about an unfinished round itself.
export async function playLearnerRound(action:'play-start'|'play-answer'|'play-save'|'play-submit'|'play-report'|'play-departure'|'play-growth',playerId:string,fields:Record<string,unknown>,playerGrant?:string){
  requireLogin();
  const body={action,player_id:playerId,...fields,...(playerGrant?{player_grant:playerGrant}:{})};
  const path='/functions/v1/learner-account';
  if(kind==='login'&&loginSession)await refreshLogin();
  let response=await transport(path,body,token);
  await dropRevokedLogin(response);
  if(response.status===401&&kind==='login'&&loginSession){
    await refreshLogin(true);
    response=await transport(path,body,token);
    await dropRevokedLogin(response);
  }
  return {status:response.status,body:await response.json().catch(()=>null) as Record<string,unknown>|null};
}

// The key of a guest who played on this browser (the game keeps it). Offered to a new account's
// first player, and removed once the server has made the record that player's.
const guestKeyStorage='kazu.playSecret';
export function guestRecordKey():string|undefined{
  try{const value=window.localStorage.getItem(guestKeyStorage);
    // A key made only to show a number holds no record to hand over.
    if(value===window.localStorage.getItem('kazu.playSecret.unplayed'))return undefined;
    return value&&/^[A-Za-z0-9_-]{43}$/.test(value)?value:undefined;}catch{return undefined;}
}
export function forgetGuestKey(handed:string){
  try{if(window.localStorage.getItem(guestKeyStorage)===handed)window.localStorage.removeItem(guestKeyStorage);}catch{}
}

export async function loadLearnerProgress(playerId:string,playerGrant?:string){
  requireLogin();
  return (await request('/functions/v1/learner-account',{action:'load-progress',player_id:playerId,...(playerGrant?{player_grant:playerGrant}:{})},true)).json();
}
export async function saveLearnerProgress(playerId:string,stageId:string,correct:number,perfect:boolean,playerGrant?:string,epoch?:number){
  requireLogin();
  return (await request('/functions/v1/learner-account',{action:'save-progress',player_id:playerId,stage_id:stageId,correct,perfect,...(epoch?{record_epoch:epoch}:{}),...(playerGrant?{player_grant:playerGrant}:{})},true)).json();
}

// Results the server has not confirmed stay on the device until it has. Only
// internal ids and the score are kept. The server keeps the best score, so
// sending the same result again never records it twice.
const pendingKey='kazu.learner.pending.v1';
// epoch: how often the player had begun the adventure again when it was played.
export type PendingResult={user:string;player:string;stage:string;correct:number;perfect:boolean;epoch?:number};
// Kept in localStorage even where the login is not (no navigator.locks): a
// result belongs to an account id and is only sent by that account.
function pendingStorage():Storage|undefined{
  try{return typeof window!=='undefined'?window.localStorage:undefined;}catch{return undefined;}
}
function readPending():PendingResult[]{
  try{
    const list=JSON.parse(pendingStorage()?.getItem(pendingKey)??'[]');
    return Array.isArray(list)?list.filter(v=>v&&typeof v.user==='string'&&typeof v.player==='string'&&typeof v.stage==='string'&&Number.isInteger(v.correct)&&typeof v.perfect==='boolean'):[];
  }catch{return [];}
}
function writePending(list:PendingResult[]){
  try{if(list.length)pendingStorage()?.setItem(pendingKey,JSON.stringify(list.slice(-200)));else pendingStorage()?.removeItem(pendingKey);}catch{}
}
const sameResult=(a:PendingResult,b:PendingResult)=>a.user===b.user&&a.player===b.player&&a.stage===b.stage&&(a.epoch??0)===(b.epoch??0);
export function dropPendingLearnerResults(user:string,player:string){writePending(readPending().filter(v=>v.user!==user||v.player!==player));}
export function pendingLearnerResults(user:string,player:string){return readPending().filter(v=>v.user===user&&v.player===player);}
function keepResult(result:PendingResult){
  const list=readPending(),old=list.find(v=>sameResult(v,result));
  if(old){old.correct=Math.max(old.correct,result.correct);old.perfect=old.perfect||result.perfect;}
  else list.push({...result});
  writePending(list);
}
function dropResult(sent:PendingResult){
  // A better score queued while this one was in flight stays for the next send.
  writePending(readPending().filter(v=>!sameResult(v,sent)||v.correct>sent.correct||(v.perfect&&!sent.perfect)));
}
// Refusals that sending again cannot change: a result this version does not
// accept (400), for example after resuming on the previous version, or a player
// that no longer exists (404). Everything else, a 403 asking to log in again
// included, is kept and sent later.
function refusedForGood(error:unknown){return error instanceof LearnerRequestError&&[400,404].includes(error.status)||(error as {code?:string})?.code==='record_restarted';}
export async function saveLearnerResult(result:PendingResult,playerGrant?:string){
  keepResult(result);
  try{
    const saved=await saveLearnerProgress(result.player,result.stage,result.correct,result.perfect,playerGrant,result.epoch);
    dropResult(result);
    return saved;
  }catch(error){
    if(refusedForGood(error))dropResult(result);
    throw error;
  }
}
let sendingPending:Promise<unknown>|undefined;
export async function sendPendingLearnerResults(user:string,player:string,playerGrant?:string):Promise<{sent:number;refused:number}>{
  // One sender at a time: a second caller waits, then only sends what is left.
  while(sendingPending)await sendingPending.catch(()=>{});
  const run=sendPendingNow(user,player,playerGrant);
  sendingPending=run;
  try{return await run;}finally{sendingPending=undefined;}
}
async function sendPendingNow(user:string,player:string,playerGrant?:string){
  let sent=0,refused=0;
  for(const result of pendingLearnerResults(user,player)){
    try{await saveLearnerProgress(player,result.stage,result.correct,result.perfect,playerGrant,result.epoch);dropResult(result);sent++;}
    catch(error){
      if(!refusedForGood(error))break;
      dropResult(result);
      // A result from before the adventure was begun again is gone by choice: nothing to report.
      if((error as {code?:string})?.code!=='record_restarted')refused++;
    }
  }
  return {sent,refused};
}
export function learnerResultWasRefused(error:unknown){return refusedForGood(error);}
