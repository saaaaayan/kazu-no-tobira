import {acceptLearnerCallback,parseLearnerCallback,requestLearnerRegistration,resendLearnerConfirmation,requestLearnerRecovery,finishLearnerPassword,loginLearner,firstLearnerPlayer,logoutLearner,validPassword,selectLearnerPlayer,learnerTrialURL} from './client.mjs';
const ids=['login','signup','recover','resend','sent','confirmed','password','player','players','adventure'];
const byId=id=>document.getElementById(id);
const notice=byId('notice');
let busy=false;
let currentAccount=null;
function show(id,message=''){
  document.body.classList.toggle('playing',id==='adventure');
  if(id!=='adventure')byId('adventure-frame').replaceChildren();
  if(id==='login'){currentAccount=null;byId('player-list').replaceChildren();byId('adventure-title').textContent='ぼうけん';}
  for(const name of ids)byId(name).hidden=name!==id;
  notice.textContent=message;
  if(message)notice.focus();
}
function setBusy(value){
  busy=value;
  for(const el of document.querySelectorAll('button,input,select'))el.disabled=value;
}
function report(error){notice.textContent=error instanceof Error?error.message:'手続きに失敗しました。もう一度お試しください。';notice.focus();}
async function run(fn){
  if(busy)return;
  setBusy(true);notice.textContent='';
  try{await fn();}catch(error){report(error);}finally{setBusy(false);}
}
function password(fields){
  const p=String(fields.get('password')??'');
  if(p!==fields.get('confirm'))throw new Error('確認用のパスワードが一致していません。');
  if(!validPassword(p))throw new Error('パスワードは8文字以上、UTF-8で72バイト以内にしてください。');
  return p;
}
function bind(id,fn){
  const form=byId(id);
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if(busy||!form.reportValidity())return;
    const fields=new FormData(form);
    // Never keep passwords in hidden forms after submission.
    for(const el of form.querySelectorAll('input[type=password]'))el.value='';
    void run(()=>fn(fields));
  });
}
const grades=[['preschool','幼児'],...Array.from({length:6},(_,i)=>['e'+(i+1),'小学'+(i+1)+'年生']),...Array.from({length:3},(_,i)=>['j'+(i+1),'中学'+(i+1)+'年生']),...Array.from({length:3},(_,i)=>['h'+(i+1),'高校'+(i+1)+'年生'])];
const gradeField=document.querySelector('[name=grade]');
const startField=document.querySelector('[name=start_grade]');
for(const [key,label] of grades){gradeField.add(new Option(label,key));startField.add(new Option(label,key));}
gradeField.add(new Option('成人','adult'));gradeField.add(new Option('その他','other'));
gradeField.addEventListener('change',()=>{if(grades.some(([key])=>key===gradeField.value))startField.value=gradeField.value;});
async function launchPlayer(player){
      const verified=await selectLearnerPlayer(player.id);
      const frame=document.createElement('iframe');
      frame.title='数のトビラの冒険（記録なし）';
      frame.referrerPolicy='no-referrer';
      frame.setAttribute('sandbox','allow-scripts allow-same-origin');
      frame.src=learnerTrialURL(verified.start_grade);
      byId('adventure-title').textContent=verified.nickname+' の ぼうけん';
      byId('adventure-frame').replaceChildren(frame);
      show('adventure');
}
async function showAccount(result,autoLaunch=true){
  if(!result.account||!Array.isArray(result.players))throw new Error('アカウント情報を確認できませんでした。');
  currentAccount=result;
  if(result.players.length===0){show('player');return;}
  const list=byId('player-list');list.replaceChildren();
  for(const player of result.players){
    const li=document.createElement('li');
    const button=document.createElement('button');
    button.type='button';
    button.textContent=player.nickname+'（'+(grades.find(([id])=>id===player.start_grade)?.[1]??'学年未設定')+'から） ▶';
    button.addEventListener('click',()=>void run(()=>launchPlayer(player)));
    li.append(button);list.append(li);
  }
  show('players');
  if(autoLaunch&&result.players.length===1)await launchPlayer(result.players[0]);
}
byId('back-to-players').addEventListener('click',()=>{if(!busy&&currentAccount)void run(()=>showAccount(currentAccount,false));});
for(const button of document.querySelectorAll('[data-screen]'))button.addEventListener('click',()=>{if(!busy){for(const el of document.querySelectorAll('input[type=password]'))el.value='';show(button.dataset.screen);}});
for(const button of document.querySelectorAll('[data-logout],#cancel-recovery'))button.addEventListener('click',()=>void run(async()=>{try{await logoutLearner();}finally{show('login');}}));
bind('signup-form',async fields=>{await requestLearnerRegistration(String(fields.get('email')).trim(),password(fields));show('sent');});
bind('login-form',async fields=>showAccount(await loginLearner(String(fields.get('email')).trim(),String(fields.get('password')))));
bind('recover-form',async fields=>{await requestLearnerRecovery(String(fields.get('email')).trim());show('sent');});
bind('resend-form',async fields=>{await resendLearnerConfirmation(String(fields.get('email')).trim());show('sent');});
bind('password-form',async fields=>{await finishLearnerPassword(password(fields));show('login','パスワードを設定しました。新しいパスワードでログインしてください。');});
bind('player-form',async fields=>{
  const nickname=String(fields.get('nickname')).trim();
  if(!nickname)throw new Error('ニックネームを入力してください。');
  await showAccount(await firstLearnerPlayer({nickname,grade:String(fields.get('grade')),start_grade:String(fields.get('start_grade'))}));
});
window.addEventListener('message',event=>{
  const frame=byId('adventure-frame').querySelector('iframe');
  if(event.origin!==location.origin||event.source!==frame?.contentWindow||event.data?.type!=='kazu-learner-players'||!currentAccount)return;
  void run(()=>showAccount(currentAccount,false));
});
const callback=parseLearnerCallback(location.hash,location.search);
// Remove all authentication data before any network operation. No persistent storage.
if(location.hash||location.search)history.replaceState(null,'',location.pathname);
show('login');
if(callback.type!=='none')void run(async()=>{
  const next=await acceptLearnerCallback(callback);
  if(next==='recovery'||next==='invite')show('password');
  else if(next==='confirmed')show('confirmed');
  else show('login');
});
