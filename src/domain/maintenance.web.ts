// Maintenance screen for releases that stop the service. This file has no
// imports: the account page concatenates it into its own client module.
// The server decides; this only shows what the server answered.
export type MaintenanceMode='open'|'closing'|'stopped'|'unreachable';
export type MaintenanceStep='stage'|'question';
export type MaintenanceOptions={statusURL:string;apikey:string;authURL?:string};

const maintenanceChannel='kazu-maintenance-v1';
let maintenanceOptions:MaintenanceOptions|undefined;
let maintenanceMode:MaintenanceMode='open';
let maintenanceResume:string|undefined;
let maintenanceCheckedAt=0;
let maintenancePending:Promise<MaintenanceMode>|undefined;
let maintenanceScreen:HTMLDialogElement|undefined;
let maintenanceOwnerEntry=false;
// The owner's proof stays in this frame's memory. Child frames only get the answer.
let maintenanceOwnerToken:string|undefined;
// Set in a child frame once the parent page answers for it, so only one frame asks the server.
let maintenanceParent:boolean|undefined;
let maintenanceAsked=0;
const maintenanceReplies=new Map<number,(state:{mode:MaintenanceMode;resume?:string}|'ack')=>void>();
let maintenanceWaiting:Array<()=>void>=[];
const maintenanceStopListeners:Array<()=>void>=[];

export const maintenanceClosingMessage='もうすぐ おやすみの じかんだよ。あたらしい ステージは はじめられないよ。';
export const maintenanceOfflineMessage='つうしんできないよ。つながってから もういちど おしてね。';

export function maintenanceResumeText(resume?:string):string{
  const time=resume?new Date(resume):undefined;
  if(!time||!Number.isFinite(time.getTime()))return '';
  return 'さいかいの よてい：'+new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'long',day:'numeric',hour:'numeric',minute:'2-digit'}).format(time)+'ごろ';
}
export function readMaintenanceAnswer(status:number,body:unknown):{mode:MaintenanceMode;resume?:string}{
  const value=(typeof body==='object'&&body!==null?body:{}) as {code?:unknown;maintenance?:unknown;resume?:unknown};
  const resume=typeof value.resume==='string'?value.resume:undefined;
  if(status===503&&value.code==='maintenance')return {mode:'stopped',resume};
  if(status===200&&(value.maintenance==='open'||value.maintenance==='closing'))return {mode:value.maintenance,resume};
  // A function from before this switch existed answers with an ordinary refusal.
  if(status===401||(status===403&&(value as {error?:unknown}).error==='管理者権限が必要です。'))return {mode:'open'};
  // Anything else does not confirm that the service is running.
  return {mode:'unreachable'};
}
export function maintenancePermits(mode:MaintenanceMode,step:MaintenanceStep):boolean{
  return mode==='open'||(mode==='closing'&&step==='question');
}
async function askMaintenance(token?:string){
  const options=maintenanceOptions!;
  try{
    const response=await fetch(options.statusURL,{headers:{apikey:options.apikey,...(token?{Authorization:'Bearer '+token}:{})},credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)});
    const body=await response.json().catch(()=>null);
    return {...readMaintenanceAnswer(response.status,body),owner:(body as {owner?:unknown}|null)?.owner===true};
  }catch{return {mode:'unreachable' as MaintenanceMode,resume:undefined,owner:false};}
}
const maintenanceRunning=(mode:MaintenanceMode)=>mode==='open'||mode==='closing';
function applyMaintenance(answer:{mode:MaintenanceMode;resume?:string}):MaintenanceMode{
  maintenanceCheckedAt=Date.now();
  // Losing the connection while stopped is not a sign that service resumed.
  if(answer.mode==='unreachable'&&maintenanceMode==='stopped')return 'stopped';
  const changed=answer.mode!==maintenanceMode||answer.resume!==maintenanceResume;
  maintenanceMode=answer.mode;maintenanceResume=answer.resume;
  if(maintenanceMode==='stopped')for(const mark of maintenanceStopListeners)mark();
  drawMaintenance();
  if(changed){
    for(const frame of Array.from(document.querySelectorAll('iframe'))){
      try{frame.contentWindow?.postMessage({channel:maintenanceChannel,state:{mode:maintenanceMode,resume:maintenanceResume}},window.location.origin);}catch{}
    }
    if(maintenanceRunning(maintenanceMode)){const waiting=maintenanceWaiting;maintenanceWaiting=[];for(const done of waiting)done();}
  }
  return maintenanceMode;
}
// Asks the parent page of the same origin. Resolves undefined when it has no gate.
function askParent(force:boolean):Promise<{mode:MaintenanceMode;resume?:string}|undefined>{
  if(window.parent===window||maintenanceParent===false)return Promise.resolve(undefined);
  return new Promise(resolve=>{
    const id=++maintenanceAsked;
    let timer:ReturnType<typeof setTimeout>;
    const finish=(answer:{mode:MaintenanceMode;resume?:string}|undefined)=>{clearTimeout(timer);maintenanceReplies.delete(id);resolve(answer);};
    timer=setTimeout(()=>{maintenanceParent=false;finish(undefined);},1000);
    maintenanceReplies.set(id,state=>{
      if(state!=='ack'){finish(state);return;}
      // The parent is there and asking the server: wait for its answer.
      clearTimeout(timer);
      timer=setTimeout(()=>finish({mode:'unreachable'}),8000);
    });
    try{window.parent.postMessage({channel:maintenanceChannel,ask:id,force},window.location.origin);}catch{maintenanceParent=false;finish(undefined);}
  });
}
export function checkMaintenance(force=false):Promise<MaintenanceMode>{
  if(!maintenanceOptions)return Promise.resolve('open');
  if(maintenancePending)return maintenancePending;
  if(!force&&maintenanceMode!=='unreachable'&&Date.now()-maintenanceCheckedAt<2000)return Promise.resolve(maintenanceMode);
  maintenancePending=askParent(force).then(shared=>shared??askMaintenance(maintenanceOwnerToken)).then(answer=>{
    maintenancePending=undefined;
    return applyMaintenance(answer);
  });
  return maintenancePending;
}
// Waits until the server has confirmed that the service is running.
export function whenMaintenanceEnds():Promise<void>{
  return checkMaintenance(true).then(mode=>maintenanceRunning(mode)?undefined:new Promise<void>(done=>{maintenanceWaiting.push(done);}));
}
// Calls the listener each time service resumes after a stop seen by this page.
export function onMaintenanceEnd(listener:()=>void){
  if(!maintenanceOptions)return;
  let stopped=maintenanceMode==='stopped';
  maintenanceStopListeners.push(()=>{stopped=true;});
  const again=()=>{maintenanceWaiting.push(()=>{if(stopped){stopped=false;listener();}again();});};
  again();
}
export function announceMaintenance(text:string){
  if(typeof document==='undefined')return;
  const dialog=document.createElement('dialog');
  dialog.setAttribute('data-testid','kazu-maintenance-notice');
  Object.assign(dialog.style,{maxWidth:'min(420px, 90vw)',padding:'20px',border:'2px solid #e7c77e',borderRadius:'14px',background:'#0c2140',color:'#fff0c8',fontSize:'18px',lineHeight:'1.7',textAlign:'center'});
  const message=document.createElement('p');message.textContent=text;
  const close=document.createElement('button');close.type='button';close.textContent='とじる';
  Object.assign(close.style,{minHeight:'44px',padding:'8px 24px',fontSize:'16px'});
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>dialog.remove());
  dialog.append(message,close);document.body.append(dialog);
  if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
}
// Called before a child moves on to a new stage or question.
export async function maintenanceAllows(step:MaintenanceStep):Promise<boolean>{
  // The press that brought us here already started a check. A next question does
  // not wait for it when the service answered as running a moment ago.
  if(step==='question'&&maintenanceRunning(maintenanceMode)&&Date.now()-maintenanceCheckedAt<10000&&navigator.onLine!==false)return true;
  const mode=await checkMaintenance(step==='stage');
  if(maintenancePermits(mode,step))return true;
  if(mode==='closing')announceMaintenance(maintenanceClosingMessage);
  else if(mode==='unreachable')announceMaintenance(maintenanceOfflineMessage);
  return false;
}
function ownerForm():HTMLElement{
  const box=document.createElement('div');
  Object.assign(box.style,{display:'grid',gap:'8px',marginTop:'24px',textAlign:'left'});
  const email=document.createElement('input');email.type='email';email.autocomplete='username';email.setAttribute('aria-label','確認用のメールアドレス');email.placeholder='メールアドレス';
  const password=document.createElement('input');password.type='password';password.autocomplete='current-password';password.setAttribute('aria-label','確認用のパスワード');password.placeholder='パスワード';
  const button=document.createElement('button');button.type='button';button.textContent='運営者の確認';
  const result=document.createElement('p');result.setAttribute('role','status');
  for(const field of [email,password,button])Object.assign(field.style,{minHeight:'40px',fontSize:'16px'});
  button.addEventListener('click',async()=>{
    const options=maintenanceOptions!;
    button.disabled=true;result.textContent='';
    try{
      const response=await fetch(options.authURL+'/token?grant_type=password',{method:'POST',headers:{apikey:options.apikey,'Content-Type':'application/json'},body:JSON.stringify({email:email.value.trim(),password:password.value}),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
      const token=response.ok?(await response.json()).access_token:undefined;
      password.value='';
      if(typeof token!=='string'||!(await askMaintenance(token)).owner)throw new Error('refused');
      maintenanceOwnerToken=token;
      // An earlier check without the proof may still be on its way.
      await maintenancePending;
      await checkMaintenance(true);
    }catch{result.textContent='確認できませんでした。';}
    finally{button.disabled=false;}
  });
  box.append(email,password,button,result);
  return box;
}
function drawMaintenance(){
  if(typeof document==='undefined')return;
  if(maintenanceMode!=='stopped'){
    const screen=maintenanceScreen;maintenanceScreen=undefined;
    screen?.remove();
    return;
  }
  if(!maintenanceScreen){
    const dialog=document.createElement('dialog');
    dialog.setAttribute('data-testid','kazu-maintenance-screen');
    dialog.setAttribute('aria-label','メンテナンス中');
    Object.assign(dialog.style,{position:'fixed',inset:'0',width:'100vw',height:'100dvh',maxWidth:'100vw',maxHeight:'100dvh',margin:'0',border:'0',padding:'24px',boxSizing:'border-box',overflow:'auto',background:'#0c2140',color:'#fff0c8',textAlign:'center',zIndex:'2147483647'});
    const card=document.createElement('div');
    Object.assign(card.style,{maxWidth:'360px',margin:'20vh auto 0'});
    const title=document.createElement('h1');title.textContent='メンテナンス中';
    const text=document.createElement('p');text.textContent='いまは つかえないよ。また あとで きてね。';
    const resume=document.createElement('p');resume.setAttribute('data-resume','');
    card.append(title,text,resume);
    if(maintenanceOwnerEntry)card.append(ownerForm());
    dialog.append(card);
    dialog.addEventListener('cancel',event=>event.preventDefault());
    // Browsers may force a modal closed on a repeated Escape; open it again.
    dialog.addEventListener('close',()=>{if(maintenanceScreen===dialog){maintenanceScreen=undefined;dialog.remove();drawMaintenance();}});
    maintenanceScreen=dialog;
    document.body.append(dialog);
    if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
  }
  maintenanceScreen.querySelector('[data-resume]')!.textContent=maintenanceResumeText(maintenanceResume);
}
export function startMaintenanceGate(options:MaintenanceOptions){
  if(maintenanceOptions||typeof window==='undefined'||typeof document==='undefined')return;
  maintenanceOptions=options;
  maintenanceOwnerEntry=Boolean(options.authURL)&&window.location.hash==='#owner-check';
  // A dialog opened later would cover the stop screen: put the stop screen back on top.
  if(typeof MutationObserver!=='undefined')new MutationObserver(records=>{
    const screen=maintenanceScreen;
    if(!screen||!records.some(record=>{
      const nodes=record.type==='attributes'?[record.target]:Array.from(record.addedNodes);
      return nodes.some(node=>node instanceof HTMLDialogElement&&node.open&&node.getAttribute('data-testid')!=='kazu-maintenance-screen');
    }))return;
    maintenanceScreen=undefined;screen.remove();drawMaintenance();
  }).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});
  // End the owner's login when the page is left.
  window.addEventListener('pagehide',()=>{
    if(!maintenanceOwnerToken)return;
    void fetch(options.authURL+'/logout?scope=local',{method:'POST',headers:{apikey:options.apikey,Authorization:'Bearer '+maintenanceOwnerToken},credentials:'omit',keepalive:true}).catch(()=>{});
    maintenanceOwnerToken=undefined;
  });
  const recheck=()=>{void checkMaintenance();};
  document.addEventListener('pointerdown',recheck,true);
  document.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' ')recheck();},true);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void checkMaintenance(true);});
  window.addEventListener('focus',recheck);
  window.addEventListener('online',()=>void checkMaintenance(true));
  window.addEventListener('popstate',recheck);
  window.addEventListener('message',event=>{
    if(event.origin!==window.location.origin||event.data?.channel!==maintenanceChannel)return;
    const {ask,force,reply,state}=event.data;
    if(typeof ask==='number'){
      const child=event.source as Window|null;
      child?.postMessage({channel:maintenanceChannel,reply:ask},window.location.origin);
      void checkMaintenance(force===true).then(mode=>child?.postMessage({channel:maintenanceChannel,reply:ask,state:{mode,resume:maintenanceResume}},window.location.origin));
      return;
    }
    if(window.parent===window||event.source!==window.parent)return;
    maintenanceParent=true;
    if(typeof reply==='number')maintenanceReplies.get(reply)?.(state??'ack');
    else if(state)applyMaintenance(state);
  });
  // The parent page tells its child frames about changes, so only the top one polls.
  window.setInterval(()=>{if(!document.hidden&&!maintenanceParent)void checkMaintenance(true);},30000);
  void checkMaintenance(true);
}
