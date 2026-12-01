// Web account client. The public sample does not import or publish this module.
const backend = 'https://jxitjcfgavemddlbygzx.supabase.co';
const publicKey = 'sb_publishable_RS7TMRvjDnDhUpxlKBJ3sA_-hmDryOT';
export const accountURL = 'https://game.kazu-no-tobira.com/account/';
export type LearnerPlayer = {id:string;slot:number;nickname:string;grade:string;start_grade:string};
export type LearnerAccount = {account:{user_id:string;membership:'test'|'free'}|null;players:LearnerPlayer[]};
export type NewLearnerPlayer = {nickname:string;grade:string;start_grade:string};
type SessionKind = 'login'|'recovery'|'invite';
let token: string | undefined;
let kind: SessionKind | undefined;
function clear(){token=undefined;kind=undefined;}
export function validPassword(password:string){
  return [...password].length>=8 && new TextEncoder().encode(password).length<=72;
}
function checkPassword(password:string){
  if(!validPassword(password))throw new Error('パスワードは8文字以上、UTF-8で72バイト以内にしてください。');
}
async function request(path:string, body?:unknown, authenticated=false, method?:string) {
  const headers:Record<string,string>={apikey:publicKey};
  if(authenticated){
    if(!token)throw new Error('もう一度ログインしてください。');
    headers.Authorization='Bearer '+token;
  }
  if(body!==undefined)headers['Content-Type']='application/json';
  let response:Response;
  try{
    response=await fetch(backend+path,{method:method??(body===undefined?'GET':'POST'),headers,body:body===undefined?undefined:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
  }catch{throw new Error('通信できませんでした。接続を確認して、もう一度お試しください。');}
  if(response.status===429)throw new Error('少し時間をおいて、もう一度お試しください。');
  if(response.status===401&&authenticated){clear();throw new Error('有効期限が切れました。もう一度ログインしてください。');}
  if(response.status>=500)throw new Error('サーバーで一時的なエラーが発生しました。時間をおいて、もう一度お試しください。');
  if(!response.ok)throw new Error('手続きができませんでした。入力内容を確認して、もう一度お試しください。');
  return response;
}
const redirect = '?redirect_to='+encodeURIComponent(accountURL);
export async function requestLearnerRegistration(email:string,password:string) {
  checkPassword(password);
  const result:{access_token?:string}=await(await request('/auth/v1/signup'+redirect,{email,password})).json();
  // Registration must not establish a session until email ownership is verified.
  if(result.access_token){
    token=result.access_token;kind='login';
    try{await logoutLearner();}catch{clear();}
    throw new Error('メール確認の設定に問題があります。運営事務局へお問い合わせください。');
  }
}
export async function resendLearnerConfirmation(email:string){
  await request('/auth/v1/resend'+redirect,{type:'signup',email});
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
export async function acceptLearnerCallback(callback:Callback):Promise<'confirmed'|'recovery'|'invite'|'login'|'none'> {
  clear();
  if(callback.type==='none')return 'none';
  if(callback.type==='error'||!('accessToken' in callback))throw new Error('リンクが無効か、有効期限が切れています。メールを送り直してください。');
  token=callback.accessToken;
  try{
    const user:{id?:string;email_confirmed_at?:string;is_anonymous?:boolean}=await(await request('/auth/v1/user',undefined,true)).json();
    if(!user.id||!user.email_confirmed_at||user.is_anonymous)throw new Error('メールアドレスを確認できませんでした。');
    if(callback.type==='recovery'||callback.type==='invite'){kind=callback.type;return callback.type;}
    // Do not automatically enroll or sign in from an unsolicited link.
    kind='login';
    await logoutLearner();
    return callback.type==='signup'||callback.type==='email_change'?'confirmed':'login';
  }catch(e){clear();throw e;}
}
export async function finishLearnerPassword(password:string){
  if(kind!=='recovery'&&kind!=='invite')throw new Error('メールのリンクを開き直してください。');
  checkPassword(password);
  await request('/auth/v1/user',{password},true,'PUT');
  // Password change succeeded even if the local logout request fails.
  try{await logoutLearner();}catch{clear();}
}
export async function loginLearner(email:string,password:string):Promise<LearnerAccount> {
  clear();
  const result:{access_token?:string}=await (await request('/auth/v1/token?grant_type=password',{email,password})).json();
  if(!result.access_token)throw new Error('認証できませんでした。');
  token=result.access_token;kind='login';
  try{return await initializeLearner();}catch(error){try{await logoutLearner();}catch{clear();}throw error;}
}
function requireLogin(){if(kind!=='login'||!token)throw new Error('ログインしてください。');}
// A normal account password change requires proof of the current password,
// independently of optional Auth dashboard reauthentication settings.
export function learnerSignedIn(){return kind==='login'&&Boolean(token);}
export async function changeLearnerPassword(currentPassword:string,newPassword:string):Promise<{signedOutEverywhere:boolean}>{
  requireLogin();
  checkPassword(newPassword);
  if(!currentPassword)throw new Error('現在のパスワードを入力してください。');
  if(currentPassword===newPassword)throw new Error('現在と異なるパスワードを設定してください。');
  const previousToken=token;
  const user:{id?:string;email?:string;email_confirmed_at?:string;is_anonymous?:boolean}=await(await request('/auth/v1/user',undefined,true)).json();
  if(!user.id||!user.email||!user.email_confirmed_at||user.is_anonymous)throw new Error('アカウントを確認できませんでした。もう一度ログインしてください。');
  // A fresh password-authenticated session verifies the old secret on Auth,
  // even if requiring current_password is not enabled in project settings.
  const verified:{access_token?:string;user?:{id?:string}}=await(await request('/auth/v1/token?grant_type=password',{email:user.email,password:currentPassword})).json();
  if(!verified.access_token||verified.user?.id!==user.id)throw new Error('現在のパスワードを確認できませんでした。');
  token=verified.access_token;kind='login';
  try{
    await request('/auth/v1/user',{password:newPassword,current_password:currentPassword},true,'PUT');
  }catch(error){
    // Dispose of the extra authentication session on failure; resume the
    // original session if still valid. Never log or persist either password.
    try{await logoutLearner();}catch{clear();}
    token=previousToken;kind=previousToken?'login':undefined;
    throw error;
  }
  // Revoke other sessions as well as the fresh one after a successful update.
  let signedOutEverywhere=false;
  try{await request('/auth/v1/logout?scope=global',{},true);signedOutEverywhere=true;}
  catch{/* The password update already succeeded; do not claim it failed. */}
  finally{clear();}
  return {signedOutEverywhere};
}

export async function initializeLearner():Promise<LearnerAccount>{
  requireLogin();
  return (await request('/functions/v1/learner-account',{action:'initialize'},true)).json();
}
export async function firstLearnerPlayer(player:NewLearnerPlayer):Promise<LearnerAccount>{
  requireLogin();
  return (await request('/functions/v1/learner-account',{action:'first-player',...player},true)).json();
}
// Re-read the server-owned list; the caller cannot choose a foreign player ID.
export async function selectLearnerPlayer(id:string):Promise<LearnerPlayer>{
  requireLogin();
  const result:LearnerAccount=await(await request('/functions/v1/learner-account',undefined,true)).json();
  const player=result.account&&Array.isArray(result.players)?result.players.find(p=>p.id===id):undefined;
  if(!player||!/^(preschool|e[1-6]|j[1-3]|h[1-3])$/.test(player.start_grade))throw new Error('プレイヤーを確認できませんでした。もう一度ログインしてください。');
  return player;
}
export function learnerTrialURL(grade:string){
  if(!/^(preschool|e[1-6]|j[1-3]|h[1-3])$/.test(grade))throw new Error('開始学年を確認してください。');
  // Only a non-identifying grade, never a token, name, player ID or email.
  return '/?learner_trial_grade='+encodeURIComponent(grade);
}
export async function logoutLearner(){
  try{if(token)await request('/auth/v1/logout?scope=local',{},true);}finally{clear();}
}

export async function loadLearnerProgress(playerId:string){
  requireLogin();
  return (await request('/functions/v1/learner-account',{action:'load-progress',player_id:playerId},true)).json();
}
export async function saveLearnerProgress(playerId:string,stageId:string,correct:number,perfect:boolean){
  requireLogin();
  return (await request('/functions/v1/learner-account',{action:'save-progress',player_id:playerId,stage_id:stageId,correct,perfect},true)).json();
}
