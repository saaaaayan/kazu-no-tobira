// Web account enrollment candidate. Do not include in the recordless public sample.
const backend = 'https://jxitjcfgavemddlbygzx.supabase.co';
const publicKey = 'sb_publishable_RS7TMRvjDnDhUpxlKBJ3sA_-hmDryOT';
export type LearnerPlayer = {id:string;slot:number;nickname:string;grade:string;start_grade:string};
export type LearnerAccount = {account:{user_id:string;membership:'test'|'free'}|null;players:LearnerPlayer[]};
export type NewLearnerPlayer = {nickname:string;grade:string;start_grade:string};
let token: string | undefined;
async function request(path:string, body?:unknown, authenticated=false) {
  const headers:Record<string,string>={apikey:publicKey};
  if(authenticated){
    if(!token)throw new Error('ログインしてください。');
    headers.Authorization='Bearer '+token;
  }
  if(body!==undefined)headers['Content-Type']='application/json';
  const response=await fetch(backend+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
  if(response.status===429)throw new Error('時間をおいて、もう一度お試しください。');
  if(response.status===401&&authenticated){token=undefined;throw new Error('もう一度ログインしてください。');}
  if(!response.ok)throw new Error('手続きができませんでした。入力内容を確認してください。');
  return response;
}
export async function requestLearnerRegistration(email:string,password:string) {
  // Email/password is a provisional provider. Verify SMTP, confirmation,
  // redirect allowlist and consent before enabling real public enrollment.
  await request('/auth/v1/signup',{email,password});
}
export async function loginLearner(email:string,password:string):Promise<LearnerAccount> {
  token=undefined;
  const result:{access_token?:string}=await (await request('/auth/v1/token?grant_type=password',{email,password})).json();
  if(!result.access_token)throw new Error('認証できませんでした。');
  token=result.access_token;
  try{return await initializeLearner();}catch(error){token=undefined;throw error;}
}
export async function initializeLearner():Promise<LearnerAccount>{
  return (await request('/functions/v1/learner-account',{action:'initialize'},true)).json();
}
export async function firstLearnerPlayer(player:NewLearnerPlayer):Promise<LearnerAccount>{
  return (await request('/functions/v1/learner-account',{action:'first-player',...player},true)).json();
}
export async function logoutLearner(){
  try{if(token)await request('/auth/v1/logout?scope=local',{},true);}finally{token=undefined;}
}
