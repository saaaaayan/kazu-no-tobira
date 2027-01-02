import {chooseLearnerKind,makeLearnerFamily,previewLearnerDeletion,restartLearnerAdventure,dropPendingLearnerResults,requestLearnerWithdrawal,cancelLearnerWithdrawal,renewLearnerParent,setLearnerDeviceKind,kidDeviceShown,acceptLearnerCallback,parseLearnerCallback,requestLearnerRegistration,completeLearnerRegistration,learnerLinkAddress,discardLearnerLink,requestLearnerRecovery,finishLearnerPassword,changeLearnerPassword,learnerSignedIn,LearnerSessionEnded,standardGrade,childGradeOrder,resetPreparationPasses,restoreLearner,hasSavedLearnerLogin,keepLearnerLoginAlive,learnerSessionWasReplaced,discardReplacedLearnerLogin,loginLearner,beginLearnerEnrollment,cancelLearnerEnrollment,finishLearnerEnrollment,updateLearnerPlayer,deleteLearnerPlayer,forgetLearnerPlayer,setLearnerPlayerPin,LearnerPinRequired,unlockLearnerParent,initializeLearner,logoutLearner,validPassword,selectLearnerPlayer,rememberLearnerPlayer,resumeLearnerPlayer,learnerTrialURL,loadLearnerProgress,LearnerEnrollmentReauth,PreparationUnavailable,preparationReady,loadPreparationDeck,gradePreparationAnswer,preparationNext,preparationGrades,maintenanceAccess,onLearnerUnavailable,saveLearnerResult,sendPendingLearnerResults,learnerResultWasRefused,startMaintenanceGate,ageInJapan,playLearnerRound,guestRecordKey,forgetGuestKey,LearnerRefusal,revokeOtherLearnerSessions,checkMaintenance,maintenanceAllows,announceMaintenance,whenMaintenanceEnds,onMaintenanceEnd,maintenanceOfflineMessage,consentVersion,confirmLearnerPlayers,correctLearnerBirthDate,playableLearnerPlayer} from './client.mjs';
// Before anything reads the address: it decides whether the owner's check is offered.
const ownerCheck=location.hash==='#owner-check';
startMaintenanceGate(maintenanceAccess);
onLearnerUnavailable(()=>void checkMaintenance(true));
const refusedResultMessage='まえの ぼうけんの きろくを ほぞん できませんでした。おうちの方に お知らせください。';
async function sendPending(player,grant){
  const user=currentAccount?.account?.user_id;
  if(!user||await checkMaintenance()==='stopped')return;
  const {sent,refused}=await sendPendingLearnerResults(user,player,grant);
  if(refused)announceMaintenance(refusedResultMessage);
  // A game already on screen reads the record again so the map shows what was saved.
  const frame=byId('adventure-frame').querySelector('iframe');
  if(!sent||!frame||activePlayer!==player)return;
  try{
    const {progress,all_open}=await loadLearnerProgress(player,grant);
    if(activePlayer===player)frame.contentWindow?.postMessage({channel:'kazu-learner-progress-v1',refreshed:true,progress,all_open},location.origin);
  }catch{/* The next load shows it. */}
}
const ids=['restore-login','login','registration-info','choose-kind','signup','finish-registration','recover','sent','confirmed','password','change-password','confirm-players','kid-exit','player','players','parent-auth','parent-menu','add-player','edit-player','delete-player','restart-adventure','delete-account','withdrawing','pin-entry','adventure'];
const byId=id=>document.getElementById(id);
const notice=byId('notice');
let busy=false;
// Held only between the age check and the sign-up form; never stored.
let currentAccount=null;
let activePlayer=null;
let activeGrant;
let pendingPinPlayer=null;
let adventureReady=false;
let lastPlayerId=null;
let parentGrant=null;
let editPlayerId=null;
let deletePlayerId=null;
let restartPlayerId=null;
// One person's account has no guardian: no password for its menu, no child's device, no PIN.
const alone=()=>currentAccount?.account?.kind==='individual'&&!currentAccount.account.kind_pending;
let launchedProfile=null;
let resumeEnrollmentAfterParent=false;
let resumeFirstEnrollmentAfterParent=false;
let enrollmentPermit=null;
let preparationGame=null;
const preparationGameChannel='kazu-preparation-game-v1';
const preparationAudioChannel='kazu-preparation-audio-v1';
let parentExpiryTimer;
let progressPending=false;
let launchTimer;
const gameChannel='kazu-learner-launch-v1';
const dialogChannel='kazu-account-dialog-v1';
// The style sheet is a second request. Just after a release it can miss while the
// page itself arrives, which leaves the form unreadable: ask for it again.
function mendStylesheet(attempt=0){
  const link=document.querySelector?.('link[href^="./account.css"]');
  let styled=false;
  try{styled=Boolean(link?.sheet?.cssRules.length);}catch{}
  if(!link||styled||attempt>2)return;
  setTimeout(()=>{
    const next=document.createElement('link');
    next.rel='stylesheet';next.href='./account.css?retry='+Date.now();
    next.onload=next.onerror=()=>mendStylesheet(attempt+1);
    link.replaceWith(next);
  },[0,2000,8000][attempt]);
}
mendStylesheet();
const embeddedDialog=(()=>{try{return new URLSearchParams(location.search).get('modal')==='1'&&window.parent!==window&&window.parent.location.origin===location.origin;}catch{return false;}})();
if(embeddedDialog){document.body.classList.add('in-dialog');document.documentElement.classList.add('in-dialog');}
function notifyDialog(payload){if(embeddedDialog)window.parent.postMessage({channel:dialogChannel,...payload},location.origin);}
// A real click or keypress within the account card also lets the outer title
// retry audio under the browser's autoplay rules. No audio plays in this frame.
if(embeddedDialog){
  const retryTitleAudio=event=>{if(event.isTrusted)notifyDialog({action:'audio-unlock'});};
  for(const name of ['pointerup','click','touchend','keydown'])document.addEventListener(name,retryTitleAudio,true);
}
// Keep native password semantics only for account credentials. PIN inputs
// remain text fields at all times: the existing four-cell display masks
// them independently, without asking browser credential managers to save them.
const passwordFields=[...document.querySelectorAll('input[type=password],input[data-pin="true"]')];
const visibilityControls=new Map();
const pinDisplays=new Map();
function pinDigits(value){return value.replace(/[０-９]/g,c=>String(c.charCodeAt(0)-0xff10)).replace(/[^0-9]/g,'').slice(0,4);}
function renderPinCells(field){
  const cells=pinDisplays.get(field);
  if(!cells)return;
  const digits=pinDigits(field.value);
  cells.forEach((cell,index)=>{cell.textContent=index<digits.length?(field.dataset.pinVisible==='true'?digits[index]:'●'):'';cell.setAttribute('data-active',String(index===Math.min(digits.length,3)));});
}
function setPasswordVisible(field,visible){
  if(field.dataset.pin==='true'){
    field.type='text';
    field.dataset.pinVisible=String(visible);
  }else field.type=visible?'text':'password';
  const control=visibilityControls.get(field);
  if(control){
    control.button.setAttribute('aria-pressed',String(visible));
    control.button.setAttribute('aria-label',control.label+(visible?'を隠す':'を表示する'));
    control.button.title=control.label+(visible?'を隠す':'を表示する');
    control.slash.setAttribute('visibility',visible?'visible':'hidden');
  }
  renderPinCells(field);
}
function resetPasswords(scope=document){
  for(const field of passwordFields){
    if(!scope.contains(field))continue;
    field.value='';
    setPasswordVisible(field,false);
  }
}
for(const [index,field] of passwordFields.entries()){
  const label=field.closest('label');
  if(!label)continue;
  const fieldLabel=label.textContent.trim();
  field.id=field.id||'account-password-'+index;
  field.setAttribute('autocapitalize','none');
  field.spellcheck=false;
  const wrapper=document.createElement('span');
  wrapper.className='password-field';
  const button=document.createElement('button');
  button.type='button';
  button.className='password-visibility';
  button.setAttribute('aria-controls',field.id);
  // The eye and slash are inline SVG elements created without HTML injection.
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('width','22');
  svg.setAttribute('height','22');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('fill','none');
  svg.setAttribute('stroke','currentColor');
  svg.setAttribute('stroke-width','1.8');
  svg.setAttribute('stroke-linecap','round');
  svg.setAttribute('stroke-linejoin','round');
  const eye=document.createElementNS(svg.namespaceURI,'path');
  eye.setAttribute('d','M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z');
  const pupil=document.createElementNS(svg.namespaceURI,'circle');
  pupil.setAttribute('cx','12');pupil.setAttribute('cy','12');pupil.setAttribute('r','3');
  const slash=document.createElementNS(svg.namespaceURI,'path');
  slash.setAttribute('d','M3 3 21 21');
  svg.append(eye,pupil,slash);
  button.append(svg);
  label.after(wrapper);
  wrapper.append(field);
  if(field.dataset.pin==='true'){
    wrapper.className+=' pin-digit-field';
    const grid=document.createElement('span');
    grid.className='pin-cells';grid.setAttribute('aria-hidden','true');
    const cells=Array.from({length:4},()=>{const cell=document.createElement('span');cell.className='pin-cell';grid.append(cell);return cell;});
    pinDisplays.set(field,cells);
    wrapper.append(grid);
    field.addEventListener('input',()=>{field.value=pinDigits(field.value);renderPinCells(field);});
  }
  wrapper.append(button);
  label.htmlFor=field.id;
  visibilityControls.set(field,{button,slash,label:fieldLabel});
  setPasswordVisible(field,false);
  button.addEventListener('click',()=>{if(!busy)setPasswordVisible(field,field.dataset.pin==='true'?field.dataset.pinVisible!=='true':field.type==='password');});
}
// Hide visible passwords when leaving the page, including a backgrounded phone.
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)for(const field of passwordFields)setPasswordVisible(field,false);
});

function show(id,message=''){
  resetPasswords();
  if(preparationGame)closePreparationGame(false);
  // Only a page opened from a mail link can finish a registration.
  if(id==='finish-registration'&&!learnerLinkAddress())id='login';
  if(id!=='finish-registration')discardLearnerLink();
  byId('finish-registration-email').textContent=id==='finish-registration'?learnerLinkAddress():'';
  if(['parent-auth','parent-menu','change-password','add-player','edit-player','delete-player','restart-adventure','delete-account','withdrawing','confirm-players','choose-kind'].includes(id)&&(!currentAccount||!learnerSignedIn()))id='login';
  // While an account is closing, the date and the way back are all there is.
  if(currentAccount?.account?.delete_at&&learnerSignedIn()&&['players','parent-auth','parent-menu','change-password','add-player','edit-player','delete-player','restart-adventure','delete-account','confirm-players','choose-kind','player','pin-entry','adventure'].includes(id))id='withdrawing';
  // A child's device offers nothing of the guardian's. It is remembered for the screens shown
  // before the server has answered.
  let kid=currentAccount?.account?.device_kind==='kid';
  try{kid=kidDeviceShown(currentAccount?.account);}catch{}
  if(kid&&currentAccount&&learnerSignedIn()&&['parent-auth','parent-menu','change-password','add-player','edit-player','delete-player','restart-adventure','delete-account','confirm-players','player'].includes(id))id='players';
  document.body.classList.toggle('kid-device',kid);
  showAccountKind();
  if(id==='withdrawing'){
    byId('withdrawing-date').textContent=dateText(currentAccount.account.delete_at);
  }
  if(['parent-menu','add-player','change-password','edit-player','delete-player','restart-adventure','delete-account'].includes(id)&&!hasParentGrant()&&!(id==='add-player'&&enrollmentPermit?.mode==='add-player'))id='parent-auth';
  if(id==='parent-auth'){
    byId('parent-auth-form').hidden=Boolean(guardianDevice());
    if(guardianDevice())setTimeout(openGuardianParent,0);
  }
  if(id==='parent-menu')showDeviceKind();
  if(enrollmentPermit&&id!==(enrollmentPermit.mode==='first-player'?'player':'add-player'))discardEnrollmentPermit();
  if(!['parent-menu','add-player','change-password','edit-player','delete-player','restart-adventure','delete-account','player','choose-kind'].includes(id))lockParent();
  if(id!=='pin-entry')pendingPinPlayer=null;
  const authenticated=Boolean(currentAccount&&learnerSignedIn());
  const overlay=authenticated&&adventureReady&&Boolean(activePlayer)&&(['players','kid-exit','parent-auth','parent-menu','change-password','add-player','edit-player','delete-player','restart-adventure','delete-account'].includes(id)||id==='pin-entry');
  // Before a player is chosen, use the actual outer title as the modal background.
  // Never launch a player or load learning records merely to obtain a background.
  const titleBehind=authenticated&&!overlay&&['players','kid-exit','parent-auth','parent-menu','add-player','change-password','edit-player','delete-player','restart-adventure','delete-account','confirm-players','choose-kind','player','pin-entry'].includes(id);
  if(id!=='adventure'&&!overlay){clearTimeout(launchTimer);activePlayer=null;adventureReady=false;byId('adventure-frame').replaceChildren();activeGrant=undefined;gameOnTitle=false;document.body.classList.remove?.('game-title');}
  if(id==='login'){resumeEnrollmentAfterParent=false;resumeFirstEnrollmentAfterParent=false;resetEnrollment(byId('player-form'));resetEnrollment(byId('add-player-form'));lastPlayerId=null;currentAccount=null;byId('player-list').replaceChildren();byId('adventure-title').textContent='ぼうけん';}
  for(const name of ids)byId(name).hidden=name!==id&&!(overlay&&name==='adventure');
  byId('adventure').inert=overlay;
  byId('resume-player').hidden=!overlay;
  for(const name of ['players','kid-exit','parent-auth','parent-menu','change-password','add-player','edit-player','delete-player','restart-adventure','delete-account','confirm-players','choose-kind','pin-entry']){
    const panel=byId(name);
    if((overlay||titleBehind)&&name===id){panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');}
    else{panel.removeAttribute('role');panel.removeAttribute('aria-modal');}
  }
  document.body.classList.toggle('in-adventure',id==='adventure'||overlay);
  document.body.classList.toggle('account-overlay',overlay);
  document.body.classList.toggle('title-behind',titleBehind);
  document.body.classList.toggle('restoring-account',id==='restore-login');
  document.body.classList.toggle('authenticated-account',id!=='login'&&(authenticated||id==='restore-login'));
  byId('edit-player-error').textContent='';byId('delete-player-error').textContent='';byId('delete-account-error').textContent='';byId('restart-error').textContent='';
  byId('parent-player-status').textContent='';
  byId('parent-auth-error').textContent=id==='parent-auth'?message:'';
  byId('pin-entry-error').textContent=id==='pin-entry'?message:'';
  byId('pin-setting-error').textContent='';
  notice.textContent=['parent-auth','pin-entry'].includes(id)?'':message;
  if(message&&!['parent-auth','pin-entry'].includes(id))notice.focus();
  // The outer title may remain visible before the PIN is verified. A name
  // from the authenticated account list is presentation only, never a grant.
  const titlePlayerName=titleBehind?(currentAccount?.players.find(p=>p.id===(pendingPinPlayer??lastPlayerId))?.nickname??''):null;
  notifyDialog({action:'screen',screen:id,full:id!=='login'&&(authenticated||id==='restore-login'||id==='adventure'),titleBehind,gameOwnsAudio:id==='adventure'||overlay,titlePlayerName});
  if(id==='pin-entry'){if(!busy)byId('pin-entry-form').querySelector('input').focus();}
  else if((overlay||titleBehind)&&!message)byId(id).querySelector('button,input')?.focus();
}
function setBusy(value){
  busy=value;
  document.body.classList.toggle('account-busy',value);
  // The stop screen keeps its own controls while the page behind it is busy.
  for(const el of document.querySelectorAll('button,input,select'))if(!el.closest?.('[data-testid^="kazu-maintenance"]'))el.disabled=value;
  notifyDialog({action:'busy',busy:value});
}
function report(error){
  const message=error instanceof Error?error.message:'手続きに失敗しました。もう一度お試しください。';
  if(!byId('parent-auth').hidden){
    notice.textContent='';
    byId('parent-auth-error').textContent=message;
    return;
  }
  if(!byId('edit-player').hidden){
    notice.textContent='';byId('edit-player-error').textContent=message;byId('edit-player-error').scrollIntoView?.({block:'center'});return;
  }
  if(!byId('delete-account').hidden){notice.textContent='';byId('delete-account-error').textContent=message;return;}
  if(!byId('delete-player').hidden){notice.textContent='';byId('delete-player-error').textContent=message;return;}
  if(!byId('restart-adventure').hidden){notice.textContent='';byId('restart-error').textContent=message;return;}
  if(!byId('pin-entry').hidden){notice.textContent='';byId('pin-entry-error').textContent=message;return;}
  notice.textContent=message;notice.focus();
}
async function run(fn){
  if(busy)return;
  setBusy(true);notice.textContent='';byId('parent-auth-error').textContent='';byId('edit-player-error').textContent='';byId('delete-player-error').textContent='';byId('delete-account-error').textContent='';byId('restart-error').textContent='';byId('pin-entry-error').textContent='';byId('pin-setting-error').textContent='';
  try{await fn();}catch(error){
    // Any action that finds the sign-in ended returns to the login screen, not a menu whose buttons do nothing.
    if(error instanceof LearnerSessionEnded)show('login');
    report(error);
  }finally{setBusy(false);if(!byId('pin-entry').hidden)byId('pin-entry-form').querySelector('input').focus();}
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
    // A player is made only from the buttons that begin, never from the profile step.
    if(busy||['profile','quest'].includes(form.dataset.enrollmentStep)||!form.reportValidity())return;
    const fields=new FormData(form);
    // Never keep passwords in hidden forms after submission.
    resetPasswords(form);
    // Nothing is sent to sign-in or to the account while the service is not confirmed to be running.
    void run(async()=>{
      const mode=await checkMaintenance(true);
      if(mode==='unreachable'){announceMaintenance(maintenanceOfflineMessage);return;}
      if(mode!=='stopped')await fn(fields);
    });
  });
}
const grades=[['preschool','幼児'],...Array.from({length:6},(_,i)=>['e'+(i+1),'小学'+(i+1)+'年生']),...Array.from({length:3},(_,i)=>['j'+(i+1),'中学'+(i+1)+'年生']),...Array.from({length:3},(_,i)=>['h'+(i+1),'高校'+(i+1)+'年生'])];
// Match the approved world-map area names, in school-grade order.
const enrollmentIslandNames=['ぬいぐるみの町','おもちゃの島','どうぶつの森','おかしの国','恐竜の島','機械都市','古代遺跡','地底の迷宮','鏡の国','光と影の谷','星座の高原','大自然の秘境','数学アカデミー'];
const enrollmentForms=[byId('player-form'),byId('add-player-form')];
const preparationRuns=new WeakMap();
for(const form of [...enrollmentForms,byId('edit-player-form')]){
  const gradeField=form.querySelector('[name=grade]');
  for(const [key,label] of grades)gradeField.add(new Option(label,key));
  if(form.id==='edit-player-form')gradeField.add(new Option('高校卒業','graduated'));
  gradeField.add(new Option('成人','adult'));gradeField.add(new Option('その他','other'));
}
function enrollmentStep(form,step){
  const profile=form.elements.namedItem('nickname');
  const grade=form.elements.namedItem('grade');
  if(step!=='profile'&&(!profile.value.trim()||!profile.checkValidity()||!grade.checkValidity()||profileProblem(form))){
    step='profile';
  }
  if(step!=='quest'&&preparationGame?.form===form)closePreparationGame();
  form.dataset.enrollmentStep=step;
  // The guest's record is asked about beside the buttons that begin.
  if(form.id==='player-form')byId('handover-choice').hidden=!(['method','recommend'].includes(step)&&guestRecordKey());
  if(step==='method'||step==='recommend')offerOwnIsland(form);
  for(const panel of form.querySelectorAll('[data-step]'))panel.hidden=panel.dataset.step!==step;
  const titles={profile:'1 / 2　プレイヤー情報',method:'2 / 2　冒険の入り口',quest:'2 / 2　じゅんびクエスト',recommend:'2 / 2　おすすめの場所'};
  form.querySelector('[data-enrollment-progress]').textContent=titles[step];
  if(step==='profile')profile.focus();
  else form.querySelector('[data-step="'+step+'"] button')?.focus();
}
// The island of the present school grade; without one (adults), the first island.
// Without a school grade (adult or other) the way in is the first island (B03 §2).
function ownIsland(grade){
  return childGradeOrder.indexOf(grade)>=0&&grade!=='adult'?grade:'preschool';
}
function formIsland(form){
  return ownIsland(String(form.elements.namedItem('grade').value));
}
function chooseIsland(form,value){
  const radio=[...form.querySelectorAll('input[name=start_grade]')].find(r=>r.value===value);
  if(!radio)return;
  radio.checked=true;
  // Choosing the place begins at once: there is no screen to confirm it on.
  form.requestSubmit();
}
// A way in names the school grade and the place. Not every place is an island, so the
// words do not say so. Without a school grade no grade is named.
function startLabel(id,grade){
  const index=grades.findIndex(([value])=>value===id);
  return (grade?grades[index][1]:'さいしょ')+'のステージ（'+enrollmentIslandNames[index]+'）から はじめる';
}
// Where the recommendation is the same place as the present grade, only one button is offered.
function offerOwnIsland(form){
  const own=formIsland(form);
  for(const button of form.querySelectorAll('[data-enrollment-action=own]')){
    button.textContent=startLabel(own,form.elements.namedItem('grade').value===own);
  }
  const recommended=preparationRuns.get(form)?.recommended;
  if(recommended)form.querySelector('[data-prep-use]').textContent=startLabel(recommended,recommended!==own||form.elements.namedItem('grade').value===own);
  const same=form.querySelector('[data-step=recommend] [data-enrollment-action=own]');
  // A child's place is chosen with the same buttons.
  if(same)same.hidden=recommended===own;
}
// What still has to be answered about who is playing, or '' when complete.
function profileProblem(form){
  const relation=form.elements.namedItem('relation').value;
  if(!relation)return 'だれが遊ぶかを えらんでね。';
  if(relation!=='child')return '';
  const born=String(form.elements.namedItem('birth_date').value);
  // The same lower end as the date field, which is hidden by the time of sending.
  if(ageInJapan(born)===null||born<'1900-01-01')return 'お子さまの生年月日を入れてください。';
  return '';
}
function showChildFields(form){
  const child=form.elements.namedItem('relation').value==='child';
  for(const part of form.querySelectorAll('[data-child-only]'))part.hidden=!child;
  form.elements.namedItem('birth_date').required=child;
  // Going on with a child's details is the consent (the text stands above the button).
  form.querySelector('[data-step=profile] [data-enrollment-action=method]').textContent=child?'同意して追加する':'つぎへ';
  limitChildGrade(form);
}
// A child's grade starts at the one for the date of birth and can only be lowered.
function limitChildGrade(form){
  const born=String(form.elements.namedItem('birth_date')?.value??'');
  const standard=form.elements.namedItem('relation').value==='child'&&born>='1900-01-01'?standardGrade(born):null;
  const field=form.elements.namedItem('grade');
  for(const option of field?.options??[]){
    option.disabled=standard!==null&&childGradeOrder.indexOf(option.value)>childGradeOrder.indexOf(standard);
    // A grade that can no longer be chosen must not stay chosen.
    if(option.disabled&&field.value===option.value)field.value=standard;
  }
  return standard;
}
function fillChildGrade(form){
  const standard=limitChildGrade(form);
  if(standard)form.elements.namedItem('grade').value=standard;
}
// Only the choices that still have room are offered.
function offerRelations(form){
  const players=currentAccount?.players??[];
  const hasSelf=players.some(p=>p.relation==='self'),full=players.filter(p=>p.slot>0).length>=3;
  form.querySelector('[data-relation-self]').hidden=hasSelf;
  form.querySelector('[data-relation-child]').hidden=full;
  const radios=[...form.querySelectorAll('input[name=relation]')];
  // One person's account is that person: nothing to choose.
  form.querySelector('.relation-choice').hidden=alone();
  if(alone())radios.find(r=>r.value==='self').checked=true;
  else if(hasSelf!==full)radios.find(r=>r.value===(hasSelf?'child':'self')).checked=true;
  showChildFields(form);
}
function resetEnrollment(form){
  delete form.dataset?.departure;
  resetPreparationPasses();
  preparationRuns.delete(form);
  if(preparationGame?.form===form)closePreparationGame();
  form.querySelector('[data-prep-recommended]').textContent='';
  form.querySelector('[data-prep-recommended-grade]').textContent='';
  form.querySelector('[data-prep-start]').hidden=true;
  form.querySelector('[data-prep-preview]').hidden=true;
  form.querySelector('[data-preparation-status]').hidden=false;
  form.querySelector('[data-preparation-message]').textContent='ただいま じゅんびちゅう。下のボタンから はじめてね。';
  form.reset();
  offerRelations(form);
  form.querySelector('[data-enrollment-error]').textContent='';
  enrollmentStep(form,'profile');
}
async function checkPreparation(form){
  const start=form.querySelector('[data-prep-start]'),status=form.querySelector('[data-preparation-status]'),message=form.querySelector('[data-preparation-message]');
  const previewLabel=form.querySelector('[data-prep-preview]');
  start.hidden=true;status.hidden=false;previewLabel.hidden=true;message.textContent='もんだいを たしかめています…';
  try{
    const {available,preview}=await preparationReady();
    start.hidden=!available;status.hidden=available;
    previewLabel.hidden=!(available&&preview);
    message.textContent='ただいま じゅんびちゅう。下のボタンから はじめてね。';
  }catch{
    message.textContent='いまは クエストを はじめられないよ。下のボタンから はじめてね。';
  }
}
function preparationMessage(game,payload){
  if(preparationGame===game)game.frame.contentWindow?.postMessage({channel:preparationGameChannel,launch:game.launch,...payload},location.origin);
}
function setExistingGameAudio(suppressed){
  byId('adventure-frame').querySelector('iframe')?.contentWindow?.postMessage({channel:preparationAudioChannel,suppressed},location.origin);
}
function closePreparationGame(restoreLayout=true){
  const game=preparationGame;
  if(!game)return;
  preparationGame=null;
  clearTimeout(game.timer);
  byId('preparation-game-frame').replaceChildren();
  byId('preparation-game').hidden=true;
  document.body.classList.remove('preparation-active');
  document.querySelector('main').inert=false;
  setExistingGameAudio(false);
  if(restoreLayout){
    const titleBehind=document.body.classList.contains('title-behind');
    const titlePlayerName=titleBehind?(currentAccount?.players.find(p=>p.id===lastPlayerId)?.nickname??''):null;
    notifyDialog({action:'screen',screen:game.form.id==='player-form'?'player':'add-player',full:true,titleBehind,gameOwnsAudio:document.body.classList.contains('in-adventure'),titlePlayerName});
  }
}
async function openPreparationGame(form){
  const response=await fetch('/version.json?preparation_refresh='+crypto.randomUUID(),{cache:'no-store',credentials:'same-origin',redirect:'error'});
  if(!response.ok)throw new Error('ゲームの最新版を確認できませんでした。');
  const manifest=await response.json();
  if(typeof manifest.version!=='string'||!/^[0-9a-f]{40}$/.test(manifest.version))throw new Error('ゲームの最新版を確認できませんでした。');
  const frame=document.createElement('iframe'),launch=crypto.randomUUID();
  frame.title='数のトビラ じゅんびクエスト';frame.referrerPolicy='no-referrer';
  frame.setAttribute('sandbox','allow-scripts allow-same-origin');
  frame.hidden=true;
  frame.src='/?preparation_game='+launch+'&learner_release='+manifest.version;
  const game={form,frame,launch,ready:false,presented:false,turn:0,preview:!form.querySelector('[data-prep-preview]').hidden,timer:undefined,current:null};
  preparationGame=game;
  document.body.classList.add('preparation-active');
  document.querySelector('main').inert=true;
  setExistingGameAudio(true);
  notifyDialog({action:'screen',screen:'preparation',full:true,titleBehind:false,gameOwnsAudio:true,titlePlayerName:null});
  byId('preparation-game').hidden=false;
  byId('preparation-game-loading').hidden=false;
  byId('preparation-game-frame').replaceChildren(frame);
  game.timer=setTimeout(()=>{
    if(preparationGame!==game||game.presented)return;
    preparationRuns.delete(form);
    enrollmentStep(form,'method');
    form.querySelector('[data-preparation-status]').hidden=false;
    form.querySelector('[data-preparation-message]').textContent='ゲームを ひらけなかったよ。もういちど ためしてね。';
  },25000);
}
function renderPreparation(form,previousCorrect){
  const game=preparationGame,state=preparationRuns.get(form),card=state?.deck[state.answers.length];
  if(!card||game?.form!==form)throw new PreparationUnavailable();
  // Whitelist just what the shared renderer needs, never the grading token.
  game.current={action:'question',turn:++game.turn,grade:state.grade,preview:game.preview,
    card:{id:card.id,type:card.type,prompt:card.prompt,question:card.question,choices:card.choices,tokens:card.tokens},
    ...(typeof previousCorrect==='boolean'?{previousCorrect}:{})};
  if(game.ready)preparationMessage(game,game.current);
}
function prepError(form,error){
  if(error instanceof PreparationUnavailable){
    preparationRuns.delete(form);
    enrollmentStep(form,'method');
    form.querySelector('[data-prep-start]').hidden=true;
    form.querySelector('[data-prep-preview]').hidden=true;
    form.querySelector('[data-preparation-status]').hidden=false;
    form.querySelector('[data-preparation-message]').textContent='もんだいを じゅんびちゅうだよ。下のボタンから はじめてね。';
  }else if(preparationGame?.form===form){
    preparationMessage(preparationGame,{action:'error',turn:preparationGame.turn,message:'こたえを かくにんできなかったよ。もういちど ためしてね。'});
  }else{
    preparationRuns.delete(form);
    enrollmentStep(form,'method');
    form.querySelector('[data-preparation-status]').hidden=false;
    form.querySelector('[data-preparation-message]').textContent='つながらなかったよ。もういちど ためすか、下のボタンから はじめてね。';
  }
}
function stopPreparation(form){
  preparationRuns.delete(form);enrollmentStep(form,'method');
}
function receivePreparationGame(event){
  const game=preparationGame,data=event.data;
  if(!game||event.origin!==location.origin||event.source!==game.frame.contentWindow||data?.channel!==preparationGameChannel||data.launch!==game.launch)return false;
  if(!learnerSignedIn()||learnerSessionWasReplaced()){
    discardReplacedLearnerLogin();show('login','ログインを確認できませんでした。ログインしてください。');return true;
  }
  if(data.action==='ready'){
    game.ready=true;
    if(game.current)preparationMessage(game,game.current);
  }else if(data.action==='presented'&&game.ready&&data.turn===game.turn){
    game.presented=true;clearTimeout(game.timer);
    game.frame.hidden=false;byId('preparation-game-loading').hidden=true;
  }else if(data.action==='render-error'){
    prepError(game.form,new PreparationUnavailable());
  }else if(game.ready&&game.presented&&!busy&&game.form.dataset.enrollmentStep==='quest'&&data.turn===game.turn){
    if(data.action==='stop')stopPreparation(game.form);
    else if(data.action==='answer'){
      if(data.answer===null||(typeof data.answer==='string'&&data.answer.length<=250))void answerPreparation(game.form,data.answer);
      else preparationMessage(game,{action:'error',turn:game.turn,message:'こたえを たしかめてね。'});
    }
  }
  return true;
}
byId('cancel-preparation-load').addEventListener('click',()=>{
  if(!busy&&preparationGame)stopPreparation(preparationGame.form);
});
async function startPreparation(form){
  if(!await maintenanceAllows('stage'))return;
  await run(async()=>{
    try{
      const deck=await loadPreparationDeck(preparationGrades[0]);
      preparationRuns.set(form,{grade:preparationGrades[0],deck,answers:[]});
      enrollmentStep(form,'quest');await openPreparationGame(form);renderPreparation(form);
    }catch(error){prepError(form,error);}
  });
}
async function answerPreparation(form,answer){
  if(busy||form.dataset.enrollmentStep!=='quest')return;
  if(!await maintenanceAllows('question')){if(preparationGame?.form===form)preparationMessage(preparationGame,{action:'error',turn:preparationGame.turn,message:'いまは すすめないよ。もういちど おしてね。'});return;}
  const state=preparationRuns.get(form);
  if(!state)return;
  await run(async()=>{
    const card=state.deck[state.answers.length];
    try{
      // A pass is not an independently correct response. Transport errors do
      // not count and the current question stays available for retry.
      const correct=await gradePreparationAnswer(card,answer);
      const answers=[...state.answers,correct];
      const next=preparationNext(state.grade,answers);
      if(next.kind==='recommendation'){
        preparationRuns.set(form,{recommended:next.grade});
        const index=preparationGrades.indexOf(next.grade);
        form.querySelector('[data-prep-recommended]').textContent=enrollmentIslandNames[index];
        form.querySelector('[data-prep-recommended-grade]').textContent=grades[index][1];
        enrollmentStep(form,'recommend');return;
      }
      if(next.kind==='next-grade'){
        const deck=await loadPreparationDeck(next.grade);
        preparationRuns.set(form,{grade:next.grade,deck,answers:[]});
      }else preparationRuns.set(form,{...state,answers});
      renderPreparation(form,answer===null?undefined:correct);
    }catch(error){prepError(form,error);}
  });
}

for(const form of enrollmentForms){
  const list=form.querySelector('[data-enrollment-islands]');
  grades.forEach(([id,label],index)=>{
    const tile=document.createElement('label');tile.className='enrollment-island';
    const radio=document.createElement('input');radio.type='radio';radio.name='start_grade';radio.value=id;radio.required=true;
    const caption=document.createElement('span');
    const title=document.createElement('strong');title.textContent=label;
    const name=document.createElement('span');name.textContent=enrollmentIslandNames[index];
    caption.append(title,name);tile.append(radio,caption);list.append(tile);
  });
  for(const button of form.querySelectorAll('[data-enrollment-action]'))button.addEventListener('click',()=>{
    if(busy)return;
    const step=button.dataset.enrollmentAction;
    if(form.dataset.enrollmentStep==='profile'&&step==='method'){
      const name=form.elements.namedItem('nickname');name.value=name.value.trim();
      if(!name.reportValidity()||!form.elements.namedItem('grade').reportValidity())return;
      const problem=profileProblem(form);
      if(problem){notice.textContent=problem;notice.focus();return;}
      notice.textContent='';
    }
    delete form.dataset.departure;
    if(step==='own'){chooseIsland(form,formIsland(form));return;}
    // The start is chosen in the game, after the door; the present island holds the place until then.
    if(step==='departure'){form.dataset.departure='1';chooseIsland(form,formIsland(form));return;}
    if(step!=='quest')preparationRuns.delete(form);
    enrollmentStep(form,step);
  });
  form.querySelector('[data-prep-start]').addEventListener('click',()=>{if(!busy&&form.dataset.enrollmentStep==='method')void startPreparation(form);});
  form.querySelector('[data-prep-use]').addEventListener('click',()=>{
    if(busy||form.dataset.enrollmentStep!=='recommend')return;
    const recommended=preparationRuns.get(form)?.recommended;
    if(!preparationGrades.includes(recommended))return;
    chooseIsland(form,recommended);
  });
  for(const radio of form.querySelectorAll('input[name=relation]'))radio.addEventListener('change',()=>{showChildFields(form);fillChildGrade(form);notice.textContent='';});
  form.elements.namedItem('birth_date').addEventListener('input',()=>fillChildGrade(form));
  // Enter in the profile fields advances explicitly; it cannot create a player.
  form.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&event.target.matches('input[name=nickname],select[name=grade],input[name=birth_date],input[name=relation]')){
      event.preventDefault();form.querySelector('[data-enrollment-action=method]').click();
    }
  });
}
// The guardian's own player is shown as 保護者; a grown-up's grade adds nothing to it.
function playerTag(player){
  if(player.relation!=='self'||alone())return currentGradeLabel(player.grade);
  return ['adult','other','graduated'].includes(player.grade)||!player.grade?'保護者':'保護者・'+currentGradeLabel(player.grade);
}
function currentGradeLabel(grade){
  return grades.find(([key])=>key===grade)?.[1]??(grade==='graduated'?'高校卒業':grade==='adult'?'成人':'その他');
}
function profileNeedsReload(player){
  return Boolean(player&&launchedProfile&&player.id===launchedProfile.id&&(player.nickname!==launchedProfile.nickname||player.start_grade!==launchedProfile.start_grade||(player.record_epoch??0)!==launchedProfile.record_epoch));
}
async function launchPlayer(player,pin){
      if(adventureReady&&activePlayer===player.id&&learnerSignedIn()&&!profileNeedsReload(player)){
        show('adventure');
        return;
      }
      let verified;
      try{verified=await selectLearnerPlayer(player.id,pin);}
      catch(error){
        if(error instanceof LearnerPinRequired){
          pendingPinPlayer=player.id;
          if(!activePlayer)lastPlayerId=player.id;
          byId('pin-entry-name').textContent=player.nickname+' の ひみつのパスワード';
          show('pin-entry');
          return;
        }
        throw error;
      }
      // Send what an interrupted round left behind before the game reads the record.
      await sendPending(verified.id,verified.player_grant);
      const frame=document.createElement('iframe');
      frame.title='数のトビラの冒険';
      frame.referrerPolicy='no-referrer';
      // Ordinary adventure has a fixed, user-activated official website
      // link. Allow the new tab to open as a normal independent page.
      // No top-level navigation, forms, or extra account permissions.
      frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
      const response=await fetch('/version.json?learner_refresh='+crypto.randomUUID(),{cache:'no-store',credentials:'same-origin',redirect:'error'});
      if(!response.ok)throw new Error('ゲームの最新版を確認できませんでした。');
      const manifest=await response.json();
      if(typeof manifest.version!=='string'||!/^[a-f0-9]{40}$/.test(manifest.version))throw new Error('ゲームの最新版を確認できませんでした。');
      frame.src=learnerTrialURL(verified.start_grade)+'&learner_release='+manifest.version+'&launch='+crypto.randomUUID();
      const recover=()=>{
        if(activePlayer!==verified.id||frame!==byId('adventure-frame').querySelector('iframe'))return;
        if(currentAccount){adventureReady=false;void run(async()=>{await showAccount(currentAccount,false);notice.textContent='ゲームを読み込めませんでした。もう一度プレイヤーを選んでください。';});}
      };
      byId('adventure-title').textContent=verified.nickname+' の ぼうけん';
      activePlayer=verified.id;
      activeGrant=verified.player_grant;
      launchedProfile={id:verified.id,nickname:verified.nickname,start_grade:verified.start_grade,record_epoch:verified.record_epoch??0};
      // The list held here may be older than another device's restart.
      const listed=currentAccount?.players.find(p=>p.id===verified.id);
      if(listed){listed.record_epoch=verified.record_epoch??0;listed.start_grade=verified.start_grade;listed.start_pending=verified.start_pending;}
      adventureReady=false;
      lastPlayerId=verified.id;
      byId('adventure-frame').replaceChildren(frame);
      show('adventure','ぼうけんの きろくを よみこんでいます…');
      launchTimer=setTimeout(recover,35000);
}

function openConfirmPlayers(){
  const box=byId('confirm-player-list');box.replaceChildren();
  byId('confirm-players-form').reset();
  const hasSelf=currentAccount.players.some(p=>p.relation==='self');
  for(const player of currentAccount.players.filter(p=>p.relation===null)){
    const set=document.createElement('fieldset');set.className='relation-choice';set.dataset.playerId=player.id;
    const legend=document.createElement('legend');legend.textContent=player.nickname+' は だれですか';set.append(legend);
    const extra=document.createElement('div');extra.hidden=true;
    for(const [value,text] of [['self','保護者'],['child','お子さま'],['later','あとで答える']]){
      if(value==='self'&&hasSelf)continue;
      const label=document.createElement('label');label.className='consent-label';
      const radio=document.createElement('input');radio.type='radio';radio.name='relation-'+player.id;radio.value=value;radio.checked=value==='later';
      radio.addEventListener('change',()=>{extra.hidden=value!=='child';for(const input of extra.querySelectorAll('input'))input.required=value==='child';});
      label.append(radio,document.createTextNode(text));set.append(label);
    }
    const birth=document.createElement('label');birth.textContent='お子さまの生年月日';
    const date=document.createElement('input');date.type='date';date.name='birth-'+player.id;date.min='1900-01-01';birth.append(date);
    const agree=document.createElement('label');agree.className='consent-label';
    const check=document.createElement('input');check.type='checkbox';check.name='consent-'+player.id;
    agree.append(check,document.createTextNode('上の内容に同意します'));
    extra.append(birth,agree);set.append(extra);box.append(set);
  }
  byId('confirm-consent-text').hidden=!box.childElementCount;
  byId('skip-confirm-players').hidden=!currentAccount.players.length;
  show('confirm-players');
}
async function showAccount(result,autoLaunch=true,answered=false){
  if(!result.account||!Array.isArray(result.players))throw new Error('アカウント情報を確認できませんでした。');
  currentAccount=result;
  const list=byId('player-list');list.replaceChildren();
  if(result.account.delete_at){show('withdrawing');return;}
  // Nothing can be played until the guardian has said who the players are.
  if(result.account.needs_confirmation&&!answered&&result.account.device_kind!=='kid'&&!result.players.some(playableLearnerPlayer)){renderParent(result);openConfirmPlayers();return;}
  // An account from before the choice says here whether it is one person's or a family's.
  // The choice opens things up, so it takes the guardian's check like the rest of the menu.
  if(result.account.kind_pending&&result.account.device_kind!=='kid'){if(hasParentGrant())show('choose-kind');else show('parent-auth');return;}
  // An account that has deleted players has registered before: this is not a first registration.
  if(result.players.length===0&&(!result.account.removed_children||alone())&&result.account.device_kind!=='kid'){
    resetEnrollment(byId('player-form'));
    try{await startEnrollment('first-player',hasParentGrant()?parentGrant:undefined);}
    catch(error){if(error instanceof LearnerEnrollmentReauth){resumeFirstEnrollmentAfterParent=true;show('parent-auth',askParent());return;}throw error;}
    show('player');return;
  }
  renderParent(result);
  if(!result.players.length){
    const li=document.createElement('li');li.textContent=result.account.device_kind==='kid'?'いま あそべる プレイヤーは いません。おうちの方に きいてね。':alone()?'いま あそべる プレイヤーは いません。「アカウント」を 開いてください。':'いま あそべる プレイヤーは いません。おうちの方は、保護者メニューを 開いてください。';list.append(li);
  }
  for(const player of result.players){
    const li=document.createElement('li');
    const button=document.createElement('button');
    button.type='button';
    const waiting=player.relation===null?'（保護者の確認待ち）':player.state==='held'?'（停止中）':'';
    button.textContent=player.nickname+'（'+(player.start_pending?'たびだちの トビラ':(grades.find(([id])=>id===player.start_grade)?.[1]??'学年未設定')+'から')+'）'+waiting+(player.pin_required?' 🔒':'')+' ▶';
    button.addEventListener('click',()=>{
      if(player.relation===null){
        if(currentAccount?.account?.device_kind==='kid'){notice.textContent='いまは あそべないよ。おうちの方に きいてね。';notice.focus();return;}
        if(!busy)openConfirmPlayers();return;
      }
      if(player.state==='held'){notice.textContent='このプレイヤーは停止中です。保護者の方が、削除して登録し直してください。';notice.focus();return;}
      void run(()=>launchPlayer(player));
    });
    li.append(button);list.append(li);
  }
  if(autoLaunch){
    const player=resumeLearnerPlayer(result);
    if(player){
      try{await launchPlayer(player);return;}
      catch{
        if(!learnerSignedIn()){show('login','ログインを確認できませんでした。ログインしてください。');return;}
        show('players','ゲームを読み込めませんでした。もう一度プレイヤーを選んでください。');return;
      }
    }
  }
  show('players');
}
const askParent=()=>alone()?'':'登録するために、おうちの方に確認してもらってね。';
// What only a family, or only one person's account, is shown.
function showAccountKind(){
  const one=alone();
  document.body.classList.toggle('single-account',one);
  const name=one?'アカウント':'保護者メニュー';
  byId('parent-menu-title').textContent=name;
  byId('open-parent-from-players').textContent=name;
  byId('parent-auth-title').textContent=one?'アカウント':'保護者の確認';
}
function discardEnrollmentPermit(){
  const permit=enrollmentPermit;enrollmentPermit=null;
  if(permit&&learnerSignedIn())void cancelLearnerEnrollment(permit.grant).catch(()=>{});
}
async function startEnrollment(mode,grant){
  // The child receives only a purpose-limited permit. Do not retain an
  // unlocked general guardian menu during enrollment.
  enrollmentPermit={mode,grant:await beginLearnerEnrollment(mode,grant)};
  lockParent();
  // A new permit forgets the quest passes: a confirm screen must not keep a closed island.
  const form=byId(mode==='first-player'?'player-form':'add-player-form');
  if(form?.dataset?.enrollmentStep==='recommend'){
    const chosen=preparationRuns.get(form)?.recommended;
    if(chosen&&chosen!=='preschool'&&chosen!==formIsland(form)){
      enrollmentStep(form,'method');
      form.querySelector('[data-enrollment-error]').textContent='もういちど、はじめ方を えらんでね。';
      void checkPreparation(form);
    }
  }
}
async function completeEnrollment(mode,fields){
  const form=byId(mode==='first-player'?'player-form':'add-player-form');
  if(progressPending||!currentAccount||!learnerSignedIn())return;
  const needsParent=()=>{
    discardEnrollmentPermit();
    if(mode==='first-player'){resumeFirstEnrollmentAfterParent=true;show('parent-auth',askParent());}
    else{resumeEnrollmentAfterParent=true;show('parent-auth',askParent());}
  };
  if(enrollmentPermit?.mode!==mode){needsParent();return;}
  const nickname=String(fields.get('nickname')).trim();
  if(!nickname)throw new Error('ニックネームを入力してください。');
  const relation=fields.get('relation');
  const player={nickname,grade:String(fields.get('grade')),start_grade:String(fields.get('start_grade')),...(relation?{relation}:{}),
    ...(form.dataset?.departure?{departure:true}:{})};
  if(relation==='child'){
    Object.assign(player,{birth_date:String(fields.get('birth_date')),consent_version:consentVersion});
  }
  // Only a new account's first player is asked, and only where a guest has played.
  let handed;
  if(mode==='first-player'&&!byId('handover-choice').hidden){
    const choice=fields.get('handover');
    if(choice!=='yes'&&choice!=='no')throw new Error('ゲストの記録を引き継ぐかどうかを選んでください。');
    if(choice==='yes'){
      handed=guestRecordKey();
      // Gone since the question was asked: never register without what was asked for.
      if(!handed){byId('handover-choice').hidden=true;throw new Error('ゲストの記録が見つかりません。引き継がずに登録するときは、もういちど押してください。');}
      player.guest_secret=handed;
    }
  }
  let result;
  try{
    result=await finishLearnerEnrollment(mode,player,enrollmentPermit.grant);
  }catch(error){
    if(!learnerSignedIn()){show('login');throw error;}
    if(error instanceof LearnerEnrollmentReauth){needsParent();return;}
    // A clear refusal says why; only an unknown outcome asks to try again.
    if(error instanceof LearnerRefusal)throw error;
    // Preserve the draft and permit. Explicit retry reconciles the exact same
    // transaction on the server instead of creating a second player.
    throw new Error('とうろくを かくにんできなかったよ。もういちど おしてね。');
  }
  const created=result.players?.find(p=>p.id===result.created_player_id);
  if(!created)throw new Error('とうろくを かくにんできなかったよ。もういちど おしてね。');
  if(handed)forgetGuestKey(handed);
  enrollmentPermit=null;
  resetEnrollment(form);lockParent();
  // Never resume a previously active player or reopen the guardian menu.
  // Refresh both lists, then select exactly the server-returned new player.
  await showAccount(result,false);
  try{await launchPlayer(created);}
  catch(error){
    if(!learnerSignedIn()){show('login');throw error;}
    show('players','登録できたよ。あたらしい プレイヤーを えらんでね。');
  }
}
function lockParent(){clearTimeout(parentExpiryTimer);parentGrant=null;editPlayerId=null;deletePlayerId=null;byId('delete-player-form').reset();byId('delete-account-form').reset();restartPlayerId=null;byId('restart-form').reset();}
function hasParentGrant(){return Boolean(parentGrant&&learnerSignedIn()&&Date.now()-parentRenewedAt<300000);}
function renderParent(result){
  showAccountKind();
  byId('make-family-confirm').hidden=true;
  byId('parent-membership').textContent=result.account.membership==='test'?'テスト会員':'無料会員';
  const list=byId('parent-player-list');list.replaceChildren();
  for(const player of result.players){
    const li=document.createElement('li');
    const button=document.createElement('button');
    button.type='button';button.className='secondary parent-player-edit';
    const label=document.createElement('span');
    const who=player.relation===null?'確認待ち':player.state==='held'?'停止中':'お子さま';
    const tag=player.relation==='self'?playerTag(player):who+'・'+currentGradeLabel(player.grade);
    label.textContent=player.nickname+'（'+tag+'）'+(player.pin_required?' 🔒':'');
    const action=document.createElement('span');action.textContent='変更 ›';action.className='parent-player-edit-action';
    button.append(label,action);
    button.addEventListener('click',()=>openEditPlayer(player.id));
    const remove=document.createElement('button');
    remove.type='button';remove.className='secondary parent-player-delete';remove.textContent='削除';
    remove.setAttribute('aria-label',player.nickname+'を削除');
    remove.addEventListener('click',()=>openDeletePlayer(player.id));
    li.append(button);
    // The guardian's own player goes only with the whole account.
    if(player.relation!=='self')li.append(remove);
    list.append(li);
  }
  const children=result.players.filter(p=>p.slot>0).length,hasSelf=result.players.some(p=>p.relation==='self');
  byId('player-count').textContent='お子さま：'+children+' / 3人'+(hasSelf?'（ほかに保護者）':'');
  byId('open-add-player').hidden=children>=3&&hasSelf;
  byId('player-limit').hidden=children<3;
  byId('open-confirm-players').hidden=!result.account.needs_confirmation;
  showDeviceKind();
}
// A guardian's own device opens the menu without a password and keeps it open; a device
// children use closes it after five minutes without a touch, or as soon as it is put away.
// One person's own menu opens the same way as on a guardian's device.
function guardianDevice(){return (currentAccount?.account?.device_kind==='guardian'||alone())&&!currentAccount.account.delete_at;}
const parentScreens=['parent-menu','change-password','edit-player','delete-player','restart-adventure','delete-account'];
let parentRenewedAt=0,renewingParent=false;
function armParent(grant,receivedAt=Date.now()){
  parentGrant=grant;parentRenewedAt=receivedAt;
  clearTimeout(parentExpiryTimer);
  const left=300000-(Date.now()-receivedAt);
  parentExpiryTimer=setTimeout(()=>{
    if(guardianDevice()){void keepParent(()=>unlockLearnerParent());return;}
    closeParent('もう一度パスワードを入力してください。');
  },Math.max(0,guardianDevice()?left-60000:left));
}
async function keepParent(ask){
  const held=parentGrant;
  if(!held||renewingParent)return;
  renewingParent=true;
  try{const grant=await ask(held);if(parentGrant===held)armParent(grant);}
  catch{
    // A guardian's device tries again; elsewhere the grant lapses on its own time.
    if(parentGrant===held&&guardianDevice()){clearTimeout(parentExpiryTimer);parentExpiryTimer=setTimeout(()=>void keepParent(ask),20000);}
  }
  finally{renewingParent=false;}
}
function closeParent(message){
  // This protects the ordinary guardian menu only. The child holds a separate
  // server-issued one-time enrollment permit.
  const enrolling=!byId('add-player').hidden||!byId('player').hidden;
  lockParent();
  // A request may be on its way: leave the menu as soon as it has ended.
  const leave=()=>{
    if(parentGrant)return;
    if(busy){setTimeout(leave,200);return;}
    if(parentScreens.some(id=>!byId(id).hidden))show('parent-auth',message);
  };
  if(!enrolling)leave();
}
for(const type of ['pointerdown','keydown','input'])document.addEventListener(type,()=>{
  if(parentGrant&&!guardianDevice()&&Date.now()-parentRenewedAt>30000&&hasParentGrant())void keepParent(renewLearnerParent);
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&parentGrant&&!guardianDevice())closeParent('もう一度パスワードを入力してください。');
});
function openGuardianParent(){
  if(byId('parent-auth').hidden||!guardianDevice())return;
  if(busy){setTimeout(openGuardianParent,100);return;}
  void run(async()=>{
    try{await enterParent(await unlockLearnerParent());}
    catch(error){
      if(error instanceof LearnerSessionEnded)throw error;
      if(!learnerSignedIn()){show('login');return;}
      // Whatever went wrong, the password form is the way in. It is not retried by itself.
      lockParent();byId('parent-auth-form').hidden=false;
      byId('parent-auth-error').textContent='開けませんでした。パスワードを入力してください。';
    }
  });
}
async function enterParent(grant){
  const receivedAt=Date.now();
  const latest=await initializeLearner();
  currentAccount=latest;renderParent(latest);
  armParent(grant,receivedAt);
  if(latest.account?.kind_pending&&(!latest.account.needs_confirmation||latest.players.some(playableLearnerPlayer))){show('choose-kind');return;}
  byId('device-kind-status').textContent='';
  if(resumeFirstEnrollmentAfterParent&&latest.players.length===0&&!latest.account?.removed_children){await startEnrollment('first-player',grant);resumeFirstEnrollmentAfterParent=false;show('player');}
  else if(resumeEnrollmentAfterParent&&latest.players.length<4){await startEnrollment('add-player',grant);resumeEnrollmentAfterParent=false;show('add-player');}
  else{resumeEnrollmentAfterParent=false;resumeFirstEnrollmentAfterParent=false;show('parent-menu');}
}
function showDeviceKind(){
  byId('device-open-switch').checked=Boolean(guardianDevice());
  byId('device-kind-form').hidden=true;
  byId('kid-device-confirm').hidden=true;
}
// The game on screen is told whose adventure it is and whether this is a child's device.
function tellGame(){
  const frame=byId('adventure-frame').querySelector('iframe');
  const player=currentAccount?.players.find(p=>p.id===activePlayer);
  if(frame&&player&&learnerSignedIn())frame.contentWindow?.postMessage({channel:'kazu-learner-account-v1',action:'player-info',nickname:player.nickname,kid_device:currentAccount.account.device_kind==='kid',individual:alone()},location.origin);
}
// A child's device shows no way to the guardian's screens. Holding the title for three seconds
// asks for the password.
// The finger or button that was holding is still down when the password screen appears, maybe
// over another frame. Letting go must not press anything there: a click counts only after a new press.
let awaitingPress=false;
globalThis.window?.addEventListener?.('pointerdown',()=>{awaitingPress=false;},true);
// A click made by the keyboard has no pointer press behind it (detail is 0).
globalThis.window?.addEventListener?.('click',event=>{if(!awaitingPress||event.detail===0)return;event.preventDefault();event.stopImmediatePropagation();},true);
function openKidExit(){
  if(!busy&&!progressPending&&currentAccount?.account?.device_kind==='kid'&&learnerSignedIn()){awaitingPress=true;show('kid-exit');}
}
// A three second hold anywhere on the title screen of a child's device, buttons included.
// Moving or scrolling gives it up.
let gameOnTitle=false; // the game says so: only then is the bar around it part of the title screen
const kidTitleShown=()=>Boolean(document.body.classList.contains?.('kid-device'))&&
  (!byId('players').hidden||!byId('pin-entry').hidden||(gameOnTitle&&!byId('adventure').hidden&&!byId('adventure').inert));
function onLongPress(target,action){
  if(!target?.addEventListener)return;
  let timer,x,y;
  const stop=()=>clearTimeout(timer);
  target.addEventListener('pointerdown',event=>{stop();if(!event.isPrimary||event.button!==0||!kidTitleShown())return;x=event.clientX;y=event.clientY;timer=setTimeout(action,3000);},true);
  target.addEventListener('pointermove',event=>{if(Math.hypot(event.clientX-x,event.clientY-y)>24)stop();},true);
  for(const type of ['pointerup','pointercancel','scroll','wheel'])target.addEventListener(type,stop,true);
  for(const type of ['contextmenu','dragstart'])target.addEventListener(type,event=>{if(kidTitleShown())event.preventDefault();},true);
}
onLongPress(globalThis.window,openKidExit);
function leaveParent(){
  if(busy||progressPending)return;
  lockParent();
  if(currentAccount&&learnerSignedIn()&&adventureReady&&activePlayer){
    const player=currentAccount.players.find(p=>p.id===activePlayer);
    if(!player){adventureReady=false;void run(()=>showAccount(currentAccount,false));}
    else if(profileNeedsReload(player))void run(()=>launchPlayer(player));
    else show('adventure');
  }
  else if(currentAccount&&learnerSignedIn())void run(()=>showAccount(currentAccount,false));
  else show('login');
}
function openParent(){
  if(!busy&&!progressPending&&currentAccount&&currentAccount.account?.device_kind!=='kid'&&learnerSignedIn()){
    if(currentAccount.players.length===0&&!currentAccount.account?.removed_children){resetEnrollment(byId('player-form'));resumeFirstEnrollmentAfterParent=true;}
    show('parent-auth');
  }
}
byId('open-parent-from-players').addEventListener('click',openParent);
byId('cancel-parent-auth').addEventListener('click',()=>{
  if(busy)return;
  resumeEnrollmentAfterParent=false;
  if(resumeFirstEnrollmentAfterParent&&currentAccount?.players.length===0&&!currentAccount.account?.removed_children&&learnerSignedIn()){
    resumeFirstEnrollmentAfterParent=false;resetEnrollment(byId('player-form'));
    show('players','プレイヤーを 登録するには、おうちの方に 保護者メニューを ひらいてもらってね。');return;
  }
  resumeFirstEnrollmentAfterParent=false;leaveParent();
});
byId('close-parent-menu').addEventListener('click',leaveParent);
byId('parent-auth-form').querySelector('[name=password]').addEventListener('input',()=>{byId('parent-auth-error').textContent='';});
bind('parent-auth-form',async fields=>{
  await enterParent(await unlockLearnerParent(String(fields.get('password')??'')));
});
// Turning it on asks for the password once. Turning it off goes back to the safe side, so it does not.
byId('device-open-switch').addEventListener('change',()=>{
  const on=byId('device-open-switch').checked;
  byId('device-kind-status').textContent='';
  byId('device-kind-form').hidden=!on||Boolean(guardianDevice());
  if(!on){
    // Always sent: the screen may not know that a switch on reached the server.
    resetPasswords(byId('device-kind-form'));
    void run(async()=>{
      // Without an answer the server still holds it as on, so the switch says so.
      if(!hasParentGrant())try{armParent(await unlockLearnerParent());}catch(error){byId('device-open-switch').checked=Boolean(guardianDevice());throw error;}
      await changeDeviceKind('shared');
    });
  }
});
async function changeDeviceKind(kind,password){
  try{currentAccount=await setLearnerDeviceKind(parentGrant,kind,password);}
  catch(error){
    // The answer may have been lost after the server changed: ask what it holds now. A wrong
    // password leaves the form as it is, and an unknown result of a switch off stays shown as on.
    try{
      currentAccount=await initializeLearner();
      if(kind==='shared'||currentAccount.account.device_kind==='guardian')renderParent(currentAccount);
    }catch{if(kind==='shared')byId('device-open-switch').checked=true;}
    throw error;
  }
  renderParent(currentAccount);
  if(parentGrant)armParent(parentGrant,parentRenewedAt);
  byId('device-kind-status').textContent=kind==='guardian'?'オンにしました。':'オフにしました。';
}
bind('device-kind-form',async fields=>{
  if(!hasParentGrant()){show('parent-auth');return;}
  await changeDeviceKind('guardian',String(fields.get('password')??''));
});
byId('open-kid-device').addEventListener('click',()=>{if(!busy)byId('kid-device-confirm').hidden=false;});
byId('cancel-kid-device').addEventListener('click',()=>{byId('kid-device-confirm').hidden=true;});
byId('confirm-kid-device').addEventListener('click',()=>{
  if(busy||progressPending||!currentAccount||!learnerSignedIn())return;
  if(!hasParentGrant()){show('parent-auth');return;}
  void run(async()=>{
    currentAccount=await setLearnerDeviceKind(parentGrant,'kid');
    lockParent();tellGame();
    if(adventureReady&&activePlayer)show('adventure');
    else await showAccount(currentAccount,false);
  });
});
byId('cancel-kid-exit').addEventListener('click',()=>{if(busy)return;byId('kid-exit-form').reset();leaveParent();});
bind('kid-exit-form',async fields=>{
  if(!currentAccount||!learnerSignedIn())return;
  const password=String(fields.get('password')??'');
  const grant=await unlockLearnerParent(password);
  currentAccount=await setLearnerDeviceKind(grant,'shared',password);
  byId('kid-exit-form').reset();tellGame();
  await enterParent(grant);
  byId('device-kind-status').textContent='ふつうの端末に戻しました。';
});
for(const value of ['individual','family'])byId('choose-'+value).addEventListener('click',()=>{
  if(busy||!currentAccount||!learnerSignedIn())return;
  void run(async()=>{await showAccount(await chooseLearnerKind(value,parentGrant),false,true);});
});
byId('open-make-family').addEventListener('click',()=>{if(!busy)byId('make-family-confirm').hidden=false;});
byId('cancel-make-family').addEventListener('click',()=>{byId('make-family-confirm').hidden=true;});
byId('confirm-make-family').addEventListener('click',()=>{
  if(busy||progressPending||!currentAccount||!learnerSignedIn())return;
  if(!hasParentGrant()){show('parent-auth');return;}
  void run(async()=>{
    currentAccount=await makeLearnerFamily(parentGrant);
    renderParent(currentAccount);tellGame();
    byId('parent-player-status').textContent='家族アカウントにしました。お子さまを追加できます。';
  });
});
byId('parent-change-password').addEventListener('click',()=>{if(!busy&&!progressPending)show('change-password');});
byId('open-add-player').addEventListener('click',()=>{
  if(busy||progressPending||!currentAccount||!learnerSignedIn())return;
  if(currentAccount.players.filter(p=>p.slot>0).length>=3&&currentAccount.players.some(p=>p.relation==='self')){notice.textContent='お子さまは3人まで登録できます。';return;}
  resetEnrollment(byId('add-player-form'));
  if(!hasParentGrant()){resumeEnrollmentAfterParent=true;show('parent-auth');return;}
  void run(async()=>{
    try{await startEnrollment('add-player',parentGrant);show('add-player');}
    catch(error){if(error instanceof LearnerEnrollmentReauth){resumeEnrollmentAfterParent=true;show('parent-auth');return;}throw error;}
  });
});
byId('cancel-add-player').addEventListener('click',()=>{
  if(busy||progressPending)return;
  discardEnrollmentPermit();
  resetEnrollment(byId('add-player-form'));
  leaveParent();
});
bind('add-player-form',fields=>completeEnrollment('add-player',fields));
function openEditPlayer(id){
  if(busy||progressPending||!currentAccount||!learnerSignedIn())return;
  if(!hasParentGrant()){show('parent-auth');return;}
  const player=currentAccount.players.find(p=>p.id===id);
  if(!player)return;
  const form=byId('edit-player-form');
  form.elements.namedItem('nickname').value=player.nickname;
  const gradeField=form.elements.namedItem('grade');
  gradeField.value=player.grade;
  gradeField.querySelector('[value=graduated]').disabled=player.grade!=='graduated';
  byId('edit-start-grade').textContent=grades.find(([key])=>key===player.start_grade)?.[1]??'未設定';
  editPlayerId=id;
  byId('pin-setting-status').textContent=player.pin_required?'設定済み':'未設定';
  byId('remove-player-pin').hidden=!player.pin_required;
  byId('birth-date-form').reset();
  const child=player.relation==='child';
  byId('child-settings').hidden=!child;
  // Each player, the guardian's and a child's alike, can begin again from here only.
  byId('restart-settings').hidden=!(player.relation!==null&&player.state==='active'&&!player.start_pending);
  byId('open-restart').textContent=player.nickname+' の冒険を最初からやり直す';
  show('edit-player');
}
function editedChild(){
  const player=currentAccount?.players.find(p=>p.id===editPlayerId);
  if(!player||player.relation!=='child'||!learnerSignedIn())throw new Error('プレイヤーを確認できません。');
  return player;
}
function finishChildChange(result,message){
  byId('birth-date-form').reset();
  currentAccount=result;renderParent(result);editPlayerId=null;
  show('parent-menu');
  if(!byId('parent-menu').hidden)byId('parent-player-status').textContent=message;
}
bind('birth-date-form',async fields=>{
  if(progressPending||!currentAccount||!learnerSignedIn())return;
  if(!hasParentGrant()){show('parent-auth');return;}
  const value=String(fields.get('birth_date')),age=ageInJapan(value);
  if(age===null)throw new Error('生年月日を確認してください。');
  try{finishChildChange(await correctLearnerBirthDate(editedChild().id,value,parentGrant),'生年月日を訂正しました。');}
  catch(error){
    if(!learnerSignedIn())show('login');
    else if(!hasParentGrant())show('parent-auth');
    throw error;
  }
});
bind('confirm-players-form',async fields=>{
  if(!currentAccount||!learnerSignedIn())return;
  if(!fields.has('agree'))throw new Error('利用規約への同意とプライバシーポリシーの確認が必要です。');
  const players=[];
  for(const player of currentAccount.players.filter(p=>p.relation===null)){
    const relation=fields.get('relation-'+player.id);
    if(relation==='self')players.push({id:player.id,relation});
    else if(relation==='child'){
      const born=String(fields.get('birth-'+player.id)),childAge=ageInJapan(born);
      if(childAge===null)throw new Error(player.nickname+'の生年月日を確認してください。');
      if(!fields.has('consent-'+player.id))throw new Error(player.nickname+'の同意の欄を確認してください。');
      players.push({id:player.id,relation,birth_date:born,consent_version:consentVersion});
    }
  }
  await showAccount(await confirmLearnerPlayers({players,password:String(fields.get('password')??'')}),false,true);
});
byId('skip-confirm-players').addEventListener('click',()=>{if(!busy&&currentAccount)void run(()=>showAccount(currentAccount,false,true));});
byId('open-confirm-players').addEventListener('click',()=>{if(!busy&&!progressPending&&currentAccount&&learnerSignedIn())openConfirmPlayers();});
byId('cancel-edit-player').addEventListener('click',()=>{
  if(busy||progressPending)return;
  editPlayerId=null;byId('edit-player-form').reset();show('parent-menu');
});
bind('edit-player-form',async fields=>{
  if(progressPending||!currentAccount||!learnerSignedIn())return;
  if(!hasParentGrant()){show('parent-auth');return;}
  const id=editPlayerId;
  if(!id||!currentAccount.players.some(p=>p.id===id))throw new Error('プレイヤーを確認できません。');
  const nickname=String(fields.get('nickname')).trim();
  if(!nickname)throw new Error('ニックネームを入力してください。');
  const grade=String(fields.get('grade'));
  const original=currentAccount.players.find(p=>p.id===id);
  const values={nickname,...(grade===original.grade?{}:{grade})};
  try{
    const result=await updateLearnerPlayer(id,values,parentGrant);
    currentAccount=result;renderParent(result);editPlayerId=null;
    byId('edit-player-form').reset();
    show('parent-menu');
    if(!byId('parent-menu').hidden)byId('parent-player-status').textContent='プレイヤー情報を変更しました。';
  }catch(error){
    if(!learnerSignedIn()){show('login');throw error;}
    // A response can be lost after a committed write. Read back before another
    // attempt, without changing the adventure starting grade.
    try{currentAccount=await initializeLearner();renderParent(currentAccount);}
    catch{throw new Error('変更結果を確認できませんでした。通信を確認して保護者メニューを開き直してください。');}
    const saved=currentAccount.players.find(p=>p.id===id);
    if(saved&&saved.nickname===values.nickname&&(!Object.hasOwn(values,'grade')||saved.grade===values.grade)){
      editPlayerId=null;show('parent-menu');
      if(!byId('parent-menu').hidden)byId('parent-player-status').textContent='プレイヤー情報を変更しました。';
      return;
    }
    if(!hasParentGrant()){show('parent-auth','もう一度パスワードを入力してください。');return;}
    throw error;
  }
});
async function changePlayerPin(pin){
  if(progressPending||!currentAccount||!learnerSignedIn())return;
  if(!hasParentGrant()){show('parent-auth');return;}
  const id=editPlayerId;
  if(!id||!currentAccount.players.some(p=>p.id===id))throw new Error('プレイヤーを確認できません。');
  try{
    const result=await setLearnerPlayerPin(id,pin,parentGrant);
    currentAccount=result;
    if(activePlayer===id){
      clearTimeout(launchTimer);activePlayer=null;activeGrant=undefined;adventureReady=false;launchedProfile=null;
      byId('adventure-frame').replaceChildren();
    }
    renderParent(result);editPlayerId=null;
    show('parent-menu');
    if(!byId('parent-menu').hidden)byId('parent-player-status').textContent=pin===null?'ひみつのパスワードを解除しました。':'ひみつのパスワードを設定しました。';
  }catch(error){
    // Never automatically retry a write when the response may have been lost.
    if(activePlayer===id){
      clearTimeout(launchTimer);activePlayer=null;activeGrant=undefined;adventureReady=false;launchedProfile=null;
      byId('adventure-frame').replaceChildren();
    }
    if(!learnerSignedIn()){show('login');throw error;}
    try{currentAccount=await initializeLearner();renderParent(currentAccount);show('parent-menu');}
    catch{show('players');}
    throw new Error('設定結果を確認してください。必要なら保護者メニューから設定し直してください。');
  }
}
bind('player-pin-form',async fields=>{
  const pin=String(fields.get('pin')??'');
  if(!/^[0-9]{4}$/.test(pin)){byId('pin-setting-error').textContent='ひみつのパスワードは数字4桁で入力してください。';return;}
  if(pin!==fields.get('pin-confirm')){byId('pin-setting-error').textContent='確認用のひみつのパスワードが一致していません。';return;}
  await changePlayerPin(pin);
});
byId('remove-player-pin').addEventListener('click',()=>void run(()=>changePlayerPin(null)));
bind('pin-entry-form',async fields=>{
  const player=currentAccount?.players.find(p=>p.id===pendingPinPlayer);
  if(!player||!learnerSignedIn())throw new Error('プレイヤーを えらびなおしてね。');
  await launchPlayer(player,String(fields.get('pin')??''));
});
function submitCompletedPin(form){
  if(!busy&&!byId('pin-entry').hidden&&/^[0-9]{4}$/.test(form.querySelector('input').value))form.requestSubmit();
}
byId('pin-entry-form').querySelector('input').addEventListener('input',()=>{
  byId('pin-entry-error').textContent='';
  submitCompletedPin(byId('pin-entry-form'));
});
byId('cancel-pin-entry').addEventListener('click',()=>{
  if(!busy&&currentAccount)void run(()=>showAccount(currentAccount,false));
});
function dateText(value){
  return new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',year:'numeric',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(value));
}
function recordText(preview,id){
  const stages=preview.records.find(record=>record.id===id)?.stages??0;
  return stages?'学んだステージ：'+stages:'学んだ記録はまだありません';
}
function openDeleteAccount(){
  if(busy||progressPending||!currentAccount||!learnerSignedIn())return;
  if(!hasParentGrant()){show('parent-auth');return;}
  // What would be lost is shown before the password is asked for.
  void run(async()=>{
    const preview=await previewLearnerDeletion(parentGrant);
    const list=byId('delete-account-list');list.replaceChildren();
    for(const player of currentAccount.players){
      const li=document.createElement('li');
      li.textContent=player.nickname+'（'+playerTag(player)+'）・'+recordText(preview,player.id);
      list.append(li);
    }
    byId('delete-account-date').textContent=dateText(preview.delete_at);
    byId('delete-account-form').reset();show('delete-account');
  });
}
function cancelDeleteAccount(){if(!busy){byId('delete-account-form').reset();show('parent-menu');}}
byId('open-delete-account').addEventListener('click',openDeleteAccount);
byId('cancel-delete-account').addEventListener('click',cancelDeleteAccount);
byId('keep-account').addEventListener('click',cancelDeleteAccount);
bind('delete-account-form',async fields=>{
  if(progressPending||!currentAccount||!learnerSignedIn())return;
  if(!hasParentGrant()){show('parent-auth');return;}
  currentAccount=await requestLearnerWithdrawal(parentGrant,String(fields.get('password')??''));
  byId('delete-account-form').reset();byId('player-list').replaceChildren();
  show('withdrawing');
});
bind('withdrawing-form',async fields=>{
  if(!currentAccount||!learnerSignedIn())return;
  const grant=await unlockLearnerParent(String(fields.get('password')??''));
  const result=await cancelLearnerWithdrawal(grant);
  byId('withdrawing-form').reset();currentAccount=result;
  await showAccount(result,false);
});
function openDeletePlayer(id){
  if(busy||progressPending||!currentAccount||!learnerSignedIn())return;
  if(!hasParentGrant()){show('parent-auth');return;}
  const player=currentAccount.players.find(p=>p.id===id);
  if(!player)return;
  // What would be lost is shown before the password is asked for.
  void run(async()=>{
    const preview=await previewLearnerDeletion(parentGrant);
    deletePlayerId=id;
    byId('delete-player-form').reset();
    byId('delete-player-name').textContent=player.nickname+'（'+playerTag(player)+'）';
    byId('delete-player-summary').textContent=recordText(preview,id);
    show('delete-player');
  });
}
function cancelDeletePlayer(){
  if(busy||progressPending)return;
  deletePlayerId=null;byId('delete-player-form').reset();show('parent-menu');
}
byId('cancel-delete-player').addEventListener('click',cancelDeletePlayer);
byId('keep-player').addEventListener('click',cancelDeletePlayer);
function clearRestart(){byId('restart-form').reset();byId('restart-error').textContent='';}
function openRestart(id){
  if(busy||progressPending||!currentAccount||!learnerSignedIn())return;
  if(!hasParentGrant()){show('parent-auth');return;}
  const player=currentAccount.players.find(p=>p.id===id);
  if(!player)return;
  // What would be lost is shown before anything else is asked.
  void run(async()=>{
    const preview=await previewLearnerDeletion(parentGrant);
    restartPlayerId=player.id;clearRestart();
    byId('restart-name').textContent=player.nickname+'（'+(player.relation==='self'?playerTag(player):'お子さま・'+currentGradeLabel(player.grade))+'）';
    byId('restart-what').textContent='「'+player.nickname+'」の学習記録・攻略実績・称号を消して、はじめる場所を選ぶところからやり直します。ほかのプレイヤーの記録、登録、学年は消えません。';
    const island=ownIsland(player.grade);
    byId('restart-own').textContent=startLabel(island,player.grade===island);
    byId('restart-summary').textContent=recordText(preview,player.id);
    show('restart-adventure');
  });
}
function cancelRestart(){
  if(busy||progressPending)return;
  restartPlayerId=null;clearRestart();show('edit-player');
}
byId('open-restart').addEventListener('click',()=>openRestart(editPlayerId));
for(const name of ['cancel-restart','restart-keep'])byId(name).addEventListener('click',cancelRestart);
function finishRestart(result,id){
  currentAccount=result;dropPendingLearnerResults(result.account.user_id,id);detachDeletedPlayer(id);
  byId('player-list').replaceChildren();
  renderParent(result);restartPlayerId=null;editPlayerId=null;byId('edit-player-form').reset();clearRestart();
  show('parent-menu');
  const done=result.players.find(p=>p.id===id);
  if(!byId('parent-menu').hidden&&done)byId('parent-player-status').textContent='「'+done.nickname+'」の記録を消しました。'+(done.start_pending?'プレイヤーを選ぶと、旅立ちのトビラから始まります。':'プレイヤーを選ぶと、最初から始まります。');
}
bind('restart-form',async fields=>{
  if(progressPending||!currentAccount||!learnerSignedIn())return;
  if(!hasParentGrant()){show('parent-auth');return;}
  const id=restartPlayerId,before=currentAccount.players.find(p=>p.id===id);
  if(!before)throw new Error('プレイヤーを確認してください。');
  try{
    const result=await restartLearnerAdventure(id,parentGrant,String(fields.get('password')??''),fields.get('start')==='departure'?'departure':'own');
    finishRestart(result,id);
  }catch(error){
    if(!learnerSignedIn()){show('login');throw error;}
    // A lost response is not proof of failure. Do not retry a destructive write.
    let latest;
    try{latest=await initializeLearner();}
    catch{detachDeletedPlayer(id);currentAccount=null;show('login');throw new Error('結果を確認できませんでした。再ログインして確認してください。');}
    if((latest.players.find(p=>p.id===id)?.record_epoch??0)>(before.record_epoch??0)){finishRestart(latest,id);return;}
    currentAccount=latest;renderParent(latest);
    if(!hasParentGrant()){show('parent-auth','もう一度パスワードを入力してください。');return;}
    throw error;
  }
});
function detachDeletedPlayer(id){
  if(lastPlayerId===id)lastPlayerId=null;
  forgetLearnerPlayer(id);
  if(activePlayer===id){
    clearTimeout(launchTimer);activePlayer=null;adventureReady=false;launchedProfile=null;activeGrant=undefined;
    byId('adventure-frame').replaceChildren();
  }
}
function finishDeletion(result,id){
  currentAccount=result;detachDeletedPlayer(id);
  byId('player-list').replaceChildren();
  renderParent(result);deletePlayerId=null;byId('delete-player-form').reset();
  show('parent-menu');
  if(!byId('parent-menu').hidden)byId('parent-player-status').textContent='削除しました。元に戻すことはできません。';
}
bind('delete-player-form',async fields=>{
  if(progressPending||!currentAccount||!learnerSignedIn())return;
  if(!hasParentGrant()){show('parent-auth');return;}
  const id=deletePlayerId;
  if(!id||!currentAccount.players.some(p=>p.id===id))throw new Error('削除するプレイヤーを確認してください。');
  try{
    const result=await deleteLearnerPlayer(id,parentGrant,String(fields.get('password')??''));
    if(result.players.some(p=>p.id===id))throw new Error('削除結果を確認してください。');
    finishDeletion(result,id);
  }catch(error){
    if(!learnerSignedIn()){show('login');throw error;}
    // A lost response is not proof of failure. Do not retry a destructive write.
    let latest;
    try{latest=await initializeLearner();}
    catch{detachDeletedPlayer(id);currentAccount=null;show('login');throw new Error('削除結果を確認できませんでした。再ログインして確認してください。');}
    if(!latest.players.some(p=>p.id===id)){finishDeletion(latest,id);return;}
    currentAccount=latest;renderParent(latest);
    if(!hasParentGrant()){show('parent-auth','もう一度パスワードを入力してください。');return;}
    throw error;
  }
});
byId('resume-player').addEventListener('click',()=>{
  if(!busy&&!progressPending&&adventureReady&&activePlayer&&learnerSignedIn())show('adventure');
});
byId('back-to-players').addEventListener('click',()=>{if(!busy&&!progressPending&&currentAccount)void run(()=>showAccount(currentAccount,false));});
for(const button of document.querySelectorAll('[data-screen]'))button.addEventListener('click',()=>{if(!busy){for(const el of document.querySelectorAll('input[type=password]'))el.value='';
  // Still signed in (the reset was asked from a child's device): go back to the players.
  if(button.dataset.screen==='login'&&currentAccount&&learnerSignedIn()){void run(()=>showAccount(currentAccount,false));return;}
  show(button.dataset.screen);}});
for(const button of document.querySelectorAll('[data-logout],#cancel-recovery'))button.addEventListener('click',()=>{if(progressPending||(button.id!=='cancel-recovery'&&document.body.classList.contains?.('kid-device')))return;void run(async()=>{try{await logoutLearner();}finally{show('login');notifyDialog({action:'close'});}});});
bind('signup-form',async fields=>{
  await requestLearnerRegistration({email:String(fields.get('email')).trim()});
  byId('signup-form').reset();
  show('sent');
});
// Each of the two buttons says which account to make; neither is the default.
for(const button of byId('finish-registration-form').querySelectorAll('[data-kind]'))button.addEventListener('click',()=>{
  if(busy)return;
  const form=byId('finish-registration-form');
  // An incomplete form must not leave a choice behind for the Enter key.
  if(!form.reportValidity())return;
  form.dataset.kind=button.dataset.kind;form.requestSubmit();
});
bind('finish-registration-form',async fields=>{
  const form=byId('finish-registration-form'),accountKind=form.dataset.kind;
  delete form.dataset.kind;
  if(!accountKind)throw new Error('「自分で遊ぶ」か「保護者として登録する」を押してください。');
  const password=String(fields.get('password')??'');
  if(!validPassword(password))throw new Error('パスワードは8文字以上、UTF-8で72バイト以内にしてください。');
  if(!fields.has('agree'))throw new Error('利用規約への同意とプライバシーポリシーの確認が必要です。');
  let email;
  try{({email}=await completeLearnerRegistration(password,accountKind));}
  catch(error){
    // The link is spent: go where the person can carry on.
    if(!learnerLinkAddress())show(error.code==='already_registered'?'login':'recover');
    throw error;
  }
  byId('finish-registration-form').reset();
  // Registered. Sign in with what was just typed; only on failure ask for it again.
  try{await showAccount(await loginLearner(email,password));}
  catch{
    // Only a sign-in that was made here is ended: a different saved login stays.
    if(learnerSignedIn())try{await logoutLearner();}catch{}
    show('login','登録しました。ログインしてください。');
  }
});
byId('parent-revoke-sessions').addEventListener('click',()=>{
  if(busy||progressPending||!currentAccount||!learnerSignedIn())return;
  if(!hasParentGrant()){show('parent-auth');return;}
  void run(async()=>{
    await revokeOtherLearnerSessions(parentGrant);
    byId('parent-player-status').textContent='ほかの端末をログアウトしました。';
  });
});
bind('login-form',async fields=>{
  try{await showAccount(await loginLearner(String(fields.get('email')).trim(),String(fields.get('password'))));}
  catch(error){
    if(learnerSignedIn())show('restore-login');
    throw error;
  }
});
bind('recover-form',async fields=>{await requestLearnerRecovery(String(fields.get('email')).trim());show('sent');});
bind('password-form',async fields=>{
  let result;
  try{result=await finishLearnerPassword(password(fields));}
  catch(error){if(error.signedOut)show('login');throw error;}
  show('login',result.signedOutEverywhere
    ?'パスワードを設定しました。新しいパスワードでログインしてください。'
    :'パスワードを設定しました。新しいパスワードでログインしてください。他の端末のログアウトを確認できなかったため、念のため各端末でログアウトしてください。');
});
byId('cancel-password-change').addEventListener('click',()=>{
  if(busy||progressPending)return;
  if(currentAccount&&learnerSignedIn())show('parent-menu');
  else show('login');
});
bind('change-password-form',async fields=>{
  try{
    const result=await changeLearnerPassword(String(fields.get('current_password')??''),password(fields));
    show('login',result.signedOutEverywhere
      ?'パスワードを変更しました。新しいパスワードでログインしてください。'
      :'パスワードを変更しました。新しいパスワードでログインしてください。他の端末のログアウトを確認できなかったため、念のため各端末でログアウトしてください。');
  }catch(error){
    if(!learnerSignedIn())show('login');
    throw error;
  }
});
bind('player-form',fields=>completeEnrollment('first-player',fields));
// Measure only the selector content; the parent clamps the card to its viewport.
if(embeddedDialog&&typeof ResizeObserver==='function'){
  const panel=document.querySelector('main');
  new ResizeObserver(()=>{
    if(document.body.classList.contains('title-behind'))
      notifyDialog({action:'panel-size',height:panel.getBoundingClientRect().height});
  }).observe(panel);
}
const registrationEntry=new URLSearchParams(location.search).get('register')==='1';
const callback=parseLearnerCallback(location.hash,location.search);
// Remove callback credentials from the URL before any network operation.
if(location.hash||location.search)history.replaceState(null,'',location.pathname);
async function restoreAccount(){
  show('restore-login');
  try{
    const restored=await restoreLearner();
    if(restored)await showAccount(restored);
    else show('login','ログインしてください。');
  }catch(error){
    // A user that cannot be used was signed out: there is nothing to reconnect to.
    show(learnerSignedIn()||hasSavedLearnerLogin()?'restore-login':'login');
    throw error;
  }
}
byId('retry-restore').addEventListener('click',()=>void run(restoreAccount));
// Nothing below runs before the server has confirmed that the service is running:
// a saved login, a form or a recovery link would otherwise reach sign-in while stopped.
async function startAccount(){
  const waiting=setTimeout(()=>{notice.textContent=maintenanceOfflineMessage;},8000);
  await whenMaintenanceEnds();
  clearTimeout(waiting);
  notice.textContent='';
  // The owner checks a stopped service from this page, then logs in as the test learner.
  if(ownerCheck)show('login');
  else if(callback.type==='none'&&hasSavedLearnerLogin()){
    // A direct bookmark or reopened standalone account tab should resume through
    // the game title, not the bare account page. Keep the old-browser fallback.
    if(!embeddedDialog&&!registrationEntry&&window.parent===window&&typeof document.createElement('dialog').showModal==='function'){
      location.replace('/');
    }else{
      show('restore-login');
      void run(restoreAccount);
    }
  }else show(registrationEntry?(document.body.dataset.inviteOnly==='true'?'registration-info':'signup'):'login');
  if(callback.type!=='none')void run(acceptCallback);
}
async function acceptCallback(){
  const next=await acceptLearnerCallback(callback);
  if(next==='register')show('finish-registration');
  else if(next==='recovery'||next==='invite')show('password');
  else if(next==='confirmed')show('confirmed');
  else show(registrationEntry?(document.body.dataset.inviteOnly==='true'?'registration-info':'signup'):'login');
}
onMaintenanceEnd(()=>void maintainLogin());
void startAccount();

function closeEmbeddedDialog(){
  if(!embeddedDialog||busy||progressPending)return;
  // Closing player/account settings returns to the authenticated adventure.
  // Only the explicit logout action signs a learner out.
  if(currentAccount&&learnerSignedIn()){
    const previous=currentAccount.players.find(player=>player.id===lastPlayerId);
    if(previous){void run(()=>launchPlayer(previous));return;}
    notice.textContent=currentAccount.account?.device_kind==='kid'?'プレイヤーを えらんでね。':'プレイヤーを えらんでね。ログアウトするには、ログアウトボタンを押してください。';
    notice.focus();
    return;
  }
  // The reconnect screen must never revoke the saved session just because
  // the dialog was closed. The next visit can resume it.
  if(!byId('restore-login').hidden||hasSavedLearnerLogin()){notifyDialog({action:'close'});return;}
  void run(async()=>{try{await logoutLearner();}finally{show('login');notifyDialog({action:'close'});}});
}
if(embeddedDialog){
  for(const link of document.querySelectorAll('a.return-link,footer a[href="https://game.kazu-no-tobira.com/"]')){
    link.addEventListener('click',event=>{event.preventDefault();closeEmbeddedDialog();});
  }
}
window.addEventListener('message',async event=>{
  if(receivePreparationGame(event))return;
  if(embeddedDialog&&event.origin===location.origin&&event.source===window.parent&&event.data?.channel===dialogChannel&&event.data.action==='kid-exit'){
    // The title around this panel was held: the outer page cannot see whose device this is.
    openKidExit();
    return;
  }
  if(embeddedDialog&&event.origin===location.origin&&event.source===window.parent&&event.data?.channel===dialogChannel&&event.data.action==='close'){
    closeEmbeddedDialog();return;
  }
  const frame=byId('adventure-frame').querySelector('iframe');
  const message=event.data;
  if(event.origin===location.origin&&event.source===frame?.contentWindow&&activePlayer&&message?.channel===gameChannel){
    if(message.action==='ready'){adventureReady=true;clearTimeout(launchTimer);notice.textContent='';if(currentAccount)rememberLearnerPlayer(currentAccount,activePlayer);}
    if(message.action==='error'&&currentAccount&&!busy&&!progressPending){adventureReady=false;clearTimeout(launchTimer);void run(async()=>{await showAccount(currentAccount,false);notice.textContent='ゲームの読み込みに失敗しました。もう一度プレイヤーを選んでください。';});}
    return;
  }
  if(event.origin===location.origin&&event.source===frame?.contentWindow&&activePlayer&&message?.channel==='kazu-learner-account-v1'&&message.action==='player-info'){
    const player=currentAccount?.players.find(p=>p.id===activePlayer);
    if(player&&learnerSignedIn())frame.contentWindow?.postMessage({channel:'kazu-learner-account-v1',action:'player-info',nickname:player.nickname,kid_device:currentAccount.account?.device_kind==='kid',individual:alone()},location.origin);
    return;
  }
  if(event.origin===location.origin&&event.source===frame?.contentWindow&&activePlayer&&message?.channel==='kazu-learner-account-v1'&&message.action==='logout'){
    if(currentAccount?.account?.device_kind!=='kid'&&!busy&&!progressPending&&currentAccount&&adventureReady&&!byId('adventure').inert&&learnerSignedIn())void run(async()=>{try{await logoutLearner();}finally{show('login');notifyDialog({action:'close'});}});
    return;
  }
  if(event.origin===location.origin&&event.source===frame?.contentWindow&&activePlayer&&message?.channel==='kazu-learner-account-v1'&&['parent-menu','change-password'].includes(message.action)){
    if(!busy&&!progressPending&&currentAccount&&adventureReady&&!byId('adventure').inert&&learnerSignedIn())openParent();
    return;
  }
  if(event.origin===location.origin&&event.source===frame?.contentWindow&&activePlayer&&message?.channel==='kazu-learner-account-v1'&&message.action==='title-screen'){
    gameOnTitle=message.shown===true;
    document.body.classList.toggle('game-title',gameOnTitle);
    return;
  }
  if(event.origin===location.origin&&event.source===frame?.contentWindow&&activePlayer&&message?.channel==='kazu-learner-account-v1'&&message.action==='kid-exit'){
    if(adventureReady&&!byId('adventure').inert)openKidExit();
    return;
  }
  if(event.origin===location.origin&&event.source===frame?.contentWindow&&activePlayer&&message?.channel==='kazu-learner-account-v1'&&message.action==='players'){
    if(!busy&&!progressPending&&currentAccount&&!byId('adventure').inert)void run(()=>showAccount(currentAccount,false));
    return;
  }
  if(event.origin===location.origin&&event.source===frame?.contentWindow&&activePlayer&&message?.channel==='kazu-learner-play-v1'&&
    typeof message.id==='string'&&['play-start','play-answer','play-report','play-save','play-submit','play-departure','play-growth'].includes(message.action)){
    void relayPlay(frame,activePlayer,message);
    return;
  }
  if(event.origin!==location.origin||event.source!==frame?.contentWindow||!activePlayer||
    message?.channel!=='kazu-learner-progress-v1'||typeof message.id!=='string'||
    !['load','save'].includes(message.action))return;
  const player=activePlayer;
  const reply=(payload)=>{
    if(activePlayer===player&&frame===byId('adventure-frame').querySelector('iframe'))
      frame.contentWindow?.postMessage({channel:'kazu-learner-progress-v1',id:message.id,...payload},location.origin);
  };
  if(progressPending){reply({ok:false});return;}
  progressPending=true;
  byId('back-to-players').disabled=true;
  for(const button of byId('adventure').querySelectorAll('[data-logout]'))button.disabled=true;
  try{
    const result=message.action==='load'?await loadLearnerProgress(player,activeGrant):
      await saveLearnerResult({user:currentAccount.account.user_id,player,stage:message.stageId,correct:message.correct,perfect:message.perfect,epoch:launchedProfile?.id===player?launchedProfile.record_epoch:undefined},activeGrant);
    reply({ok:true,progress:result.progress,all_open:result.all_open});
  }catch(error){reply({ok:false});if(message.action==='save'&&learnerResultWasRefused(error))announceMaintenance(refusedResultMessage);
    // Begun again on another device: the list and the player are read anew.
    if(error?.code==='record_restarted'&&!busy)setTimeout(()=>void run(async()=>{adventureReady=false;await showAccount(await initializeLearner(),false);notice.textContent='もういちど プレイヤーを えらんでね。';}),0);
   if(error instanceof LearnerPinRequired&&currentAccount){
      activeGrant=undefined;adventureReady=false;
      const p=currentAccount.players.find(row=>row.id===player);
      if(p){pendingPinPlayer=p.id;byId('pin-entry-name').textContent=p.nickname+' の ひみつのパスワード';show('pin-entry','ひみつのパスワードを いれなおしてね。');}
    }else if(!learnerSignedIn()){discardReplacedLearnerLogin();show('login','ログインを確認できませんでした。ログインしてください。');}}
  finally{
    progressPending=false;
    byId('back-to-players').disabled=false;
    for(const button of byId('adventure').querySelectorAll('[data-logout]'))button.disabled=false;
  }
});

// The game cannot reach the server as the signed-in person; this page does it for the chosen player.
async function relayPlay(frame,player,message){
  const reply=payload=>{
    if(activePlayer===player&&frame===byId('adventure-frame').querySelector('iframe'))
      frame.contentWindow?.postMessage({channel:'kazu-learner-play-v1',id:message.id,...payload},location.origin);
  };
  try{
    const fields=message.action==='play-growth'?{op:message.fields?.op,unit:message.fields?.unit,minutes:message.fields?.minutes,teacher:message.fields?.teacher,discard_attempt:message.fields?.discardAttempt}
      :message.action==='play-departure'?{op:message.fields?.op,block:message.fields?.block,answers:message.fields?.answers,island:message.fields?.island}
      :message.action==='play-start'?{stage_id:message.fields?.stageId,discard_attempt:message.fields?.discardAttempt}
      :message.action==='play-save'?{attempt:message.fields?.attempt,seq:message.fields?.seq,answer:message.fields?.answer,rev:message.fields?.rev,position:message.fields?.position}
      :message.action==='play-submit'?{attempt:message.fields?.attempt}
      :message.action==='play-report'?{attempt:message.fields?.attempt,seq:message.fields?.seq,shown:message.fields?.shown,reason:message.fields?.reason,note:message.fields?.note,app:message.fields?.app,screen:message.fields?.screen,version:message.fields?.version}
      :{attempt:message.fields?.attempt,seq:message.fields?.seq,answer:message.fields?.answer,used_hint:message.fields?.usedHint};
    const result=await playLearnerRound(message.action,player,fields,activeGrant);
    // The island is decided in the game; the player list held here must say so too.
    if(message.action==='play-departure'&&fields.op==='confirm'&&result.status===200){
      const chosen=currentAccount?.players.find(row=>row.id===player);
      if(chosen){chosen.start_pending=false;chosen.start_grade=fields.island;}
      if(launchedProfile?.id===player)launchedProfile.start_grade=fields.island;
    }
    reply({status:result.status,result:result.body});
    // A reply that comes after another player or screen took over changes nothing here.
    if(activePlayer!==player||frame!==byId('adventure-frame').querySelector('iframe'))return;
    if(result.body?.code==='player_changed'&&currentAccount&&!busy&&!progressPending){
      // It may have been begun again elsewhere: read anew, and start the game afresh when chosen.
      void run(async()=>{adventureReady=false;await showAccount(await initializeLearner(),false);notice.textContent='もういちど プレイヤーを えらんでね。';});
      return;
    }
    // Deleted on another device while it was being played: the list is read again.
    if(result.body?.code==='player_deleting'&&currentAccount&&!busy&&!progressPending){
      void run(async()=>{await showAccount(await initializeLearner(),false);notice.textContent='もういちど プレイヤーを えらんでね。';});
      return;
    }
    if(result.body?.code==='pin_required'&&currentAccount){
      activeGrant=undefined;adventureReady=false;
      const p=currentAccount.players.find(row=>row.id===player);
      if(p){pendingPinPlayer=p.id;byId('pin-entry-name').textContent=p.nickname+' の ひみつのパスワード';show('pin-entry','ひみつのパスワードを いれなおしてね。');}
    }
  }catch{
    reply({});
    if(!learnerSignedIn()){discardReplacedLearnerLogin();show('login','ログインを確認できませんでした。ログインしてください。');}
  }
}

let renewing=false;
async function maintainLogin(){
  if(busy||progressPending||renewing||document.hidden)return;
  if(learnerSessionWasReplaced()){discardReplacedLearnerLogin();show('login','別の画面でログアウトまたはアカウントが変更されました。');return;}
  if(!byId('restore-login').hidden){void run(restoreAccount);return;}
  if(!learnerSignedIn())return;
  renewing=true;
  try{await keepLearnerLoginAlive();if(activePlayer)await sendPending(activePlayer,activeGrant);}
  catch{
    if(!learnerSignedIn()){discardReplacedLearnerLogin();show('login','ログインの有効期限が切れました。ログインしてください。');}
    // A network failure leaves the current screen and saved session intact.
  }finally{renewing=false;}
}
window.addEventListener('online',()=>void maintainLogin());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void maintainLogin();});
window.addEventListener('storage',()=>void maintainLogin());
// Another tab made this a child's device, or took that back: this one follows at once.
function followKidDevice(){
  if(!currentAccount||!learnerSignedIn())return;
  // Something is on its way: follow as soon as it has ended.
  if(busy||progressPending){setTimeout(followKidDevice,300);return;}
  void run(async()=>{
    currentAccount=await initializeLearner();lockParent();tellGame();
    if(adventureReady&&activePlayer)show('adventure');else await showAccount(currentAccount,false);
  });
}
window.addEventListener('storage',event=>{if(event?.key==='kazu.device.kid.v1')followKidDevice();});
setInterval(()=>void maintainLogin(),30000);
