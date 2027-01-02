import {setAccountAudioSuppressed,unlockMusic} from './gameMusic';

const channel='kazu-account-dialog-v1';

// The auth page owns all credentials and learner records; only presentation
// state crosses this same-origin frame boundary. The existing authenticated
// adventure frame remains mounted when the dialog expands.
export function openLearnerAccountDialog(register=false,onTitleAccount?:(nickname:string|null)=>void):()=>void {
  const origin=window.location.origin;
  // Always resolve the current deployment, even when this title tab predates it.
  const freshEntry=async()=>{
    const response=await fetch('/version.json?account_refresh='+crypto.randomUUID(),{cache:'no-store',credentials:'same-origin',redirect:'error'});
    if(!response.ok)throw new Error('Version unavailable');
    const manifest=await response.json();
    const release=manifest.version;
    if(typeof release!=='string'||!/^[a-f0-9]{40}$/.test(release)||manifest.learnerAccountVersioned!==true)throw new Error('Account unavailable');
    return '/account/'+release+'/index.html';
  };
  const dialog=document.createElement('dialog');
  const previousFocus=document.activeElement;
  if(typeof dialog.showModal!=='function'){
    window.location.assign('/account/index.html?refresh='+crypto.randomUUID()+(register?'&register=1':''));
    return ()=>{};
  }
  dialog.className='kazu-account-dialog';
  const backdropStyle=document.createElement('style');
  backdropStyle.textContent='.kazu-account-dialog::backdrop{background:rgba(0,0,0,.38)} html[data-kazu-account-authenticated] [data-testid="title-account-entry"],html[data-kazu-account-authenticated] [data-testid="guest-record-notice"]{display:none!important}';
  document.head.append(backdropStyle);
  dialog.setAttribute('aria-label',register?'無料ユーザー登録':'ログイン');
  Object.assign(dialog.style,{padding:'0',border:'1px solid #e7c77e',borderRadius:'14px',background:'#0c2140',color:'#fff0c8',boxShadow:'0 12px 60px #000b',overflow:'hidden',boxSizing:'border-box'});
  const header=document.createElement('div');
  Object.assign(header.style,{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'8px 12px',borderBottom:'1px solid #ad9156',fontFamily:'"Hiragino Maru Gothic ProN","Yu Gothic","Meiryo",sans-serif'});
  const heading=document.createElement('strong');
  heading.textContent='数のトビラ';
  const close=document.createElement('button');
  close.type='button';
  close.textContent='× とじる';
  close.setAttribute('aria-label','ポップアップを閉じる');
  Object.assign(close.style,{minHeight:'40px',padding:'6px 12px',border:'1px solid #ad9156',borderRadius:'6px',background:'#172f4d',color:'#fff0c8',font:'inherit',cursor:'pointer'});
  header.append(heading,close);
  const frame=document.createElement('iframe');
  frame.title='数のトビラ アカウント';
  frame.referrerPolicy='no-referrer';
  frame.hidden=true;
  const status=document.createElement('p');
  status.textContent='ログイン画面を読み込んでいます…';
  status.setAttribute('role','status');
  Object.assign(status.style,{padding:'16px',textAlign:'center'});
  Object.assign(frame.style,{display:'none',width:'100%',border:'0',background:'#0c2140'});
  dialog.append(header,status,frame);
  let closed=false,ready=false,busy=false,adventure=false;
  // Older title bundles and account pages may coexist until the next reload.
  // Once authenticated, keep the outer guest UI covered until actual logout.
  let authenticated=false;
  let gameOwnsAudio=false;
  let titlePanel=false;
  let panelHeight=480;
  let loadTimer:ReturnType<typeof setTimeout>|undefined;
  const updateLayout=(full:boolean,titleBehind=false,ownsAudio=full&&!titleBehind)=>{
    adventure=full;
    if(gameOwnsAudio!==ownsAudio){gameOwnsAudio=ownsAudio;setAccountAudioSuppressed(ownsAudio);}
    document.documentElement.toggleAttribute('data-kazu-account-authenticated',full);
    header.hidden=full;
    header.style.display=full?'none':'flex';
    Object.assign(dialog.style,full?{width:'100vw',height:'100dvh',maxWidth:'100vw',maxHeight:'100dvh',border:'0',borderRadius:'0',margin:'0',position:'fixed',inset:'0'}:{width:'min(520px, calc(100vw - 24px))',height:'min(720px, calc(100dvh - 16px))',maxWidth:'none',maxHeight:'none',border:'1px solid #e7c77e',borderRadius:'14px',margin:'auto',position:'fixed',inset:'0'});
    frame.style.height=full?'100%':'calc(100% - 57px)';
    // A transparent fullscreen iframe can still paint an opaque dark canvas
    // when its color scheme differs from the embedding document (Chromium).
    // Keep the native modal active, but physically bound the iframe to the card.
    titlePanel=full&&titleBehind;
    if(titlePanel){
      Object.assign(dialog.style,{width:'min(520px, calc(100vw - 24px))',height:'min('+panelHeight+'px, calc(100dvh - 32px))',maxWidth:'none',maxHeight:'none',border:'1px solid #ad9156',borderRadius:'14px',margin:'auto'});
      frame.style.height='100%';
    }
    Object.assign(dialog.style,{userSelect:titlePanel?'none':'',webkitUserSelect:titlePanel?'none':'',webkitTouchCallout:titlePanel?'none':''});
    dialog.style.background='#0c2140';
    dialog.style.boxShadow=full&&!titlePanel?'none':'0 12px 60px #000b';
    frame.style.background='#0c2140';
  };
  function cleanup(restoreMusic=true){
    if(closed)return;
    closed=true;
    stopHold();
    window.removeEventListener('message',receive);
    clearTimeout(loadTimer);
    dialog.remove();
    backdropStyle.remove();
    document.documentElement.removeAttribute('data-kazu-account-authenticated');
    onTitleAccount?.(null);
    if(gameOwnsAudio&&restoreMusic)setAccountAudioSuppressed(false);
    if(previousFocus instanceof HTMLElement&&previousFocus.isConnected)previousFocus.focus();
  }
  // While the title stays behind the small panel, this modal dialog takes every touch
  // on it. Holding anywhere around the panel for three seconds is passed to the account
  // page, which asks for the guardian's password only on a child's device.
  let holdTimer:ReturnType<typeof setTimeout>|undefined,holdX=0,holdY=0;
  const stopHold=()=>clearTimeout(holdTimer);
  dialog.addEventListener('pointerdown',event=>{
    stopHold();
    if(!titlePanel||event.button!==0||event.target!==dialog)return;
    holdX=event.clientX;holdY=event.clientY;
    holdTimer=setTimeout(()=>frame.contentWindow?.postMessage({channel,action:'kid-exit'},origin),3000);
  });
  dialog.addEventListener('pointermove',event=>{if(Math.hypot(event.clientX-holdX,event.clientY-holdY)>24)stopHold();});
  for(const type of ['pointerup','pointercancel'])dialog.addEventListener(type,stopHold);
  for(const type of ['contextmenu','dragstart'])dialog.addEventListener(type,event=>{if(titlePanel)event.preventDefault();});
  function requestClose(){
    if(closed||busy||adventure)return;
    if(!ready){cleanup();return;}
    frame.contentWindow?.postMessage({channel,action:'close'},origin);
  }
  function receive(event:MessageEvent){
    if(event.origin!==origin||event.source!==frame.contentWindow||event.data?.channel!==channel)return;
    if(event.data.action==='screen'){
      ready=true;
      clearTimeout(loadTimer);
      status.hidden=true;
      frame.hidden=false;frame.style.display='block';
      if(event.data.screen==='login')authenticated=false;
      else if(event.data.full===true||['adventure','players','player','change-password','restore-login'].includes(event.data.screen))authenticated=true;
      onTitleAccount?.(authenticated&&event.data.titleBehind===true
        ?(typeof event.data.titlePlayerName==='string'?event.data.titlePlayerName:''):null);
      updateLayout(authenticated,event.data.titleBehind===true,authenticated&&(typeof event.data.gameOwnsAudio==='boolean'?event.data.gameOwnsAudio:!event.data.titleBehind));
    }else if(event.data.action==='audio-unlock'&&!gameOwnsAudio){
      unlockMusic();
    }else if(event.data.action==='panel-size'&&titlePanel&&typeof event.data.height==='number'&&Number.isFinite(event.data.height)){
      panelHeight=Math.min(1600,Math.max(160,Math.ceil(event.data.height)+2));
      dialog.style.height='min('+panelHeight+'px, calc(100dvh - 32px))';
    }else if(event.data.action==='busy'&&typeof event.data.busy==='boolean'){
      busy=event.data.busy;close.disabled=busy;
    }else if(event.data.action==='close'){cleanup();}
    else if(event.data.action==='guest-play'){cleanup();window.dispatchEvent(new Event('kazu-guest-play'));}
  }
  close.addEventListener('click',requestClose);
  dialog.addEventListener('cancel',event=>{event.preventDefault();requestClose();});
  dialog.addEventListener('close',()=>cleanup());
  window.addEventListener('message',receive);
  updateLayout(false);
  document.body.append(dialog);
  dialog.showModal();
  close.focus();
  const failure=()=>{
    if(closed||ready)return;
    clearTimeout(loadTimer);
    frame.hidden=true;frame.style.display='none';frame.removeAttribute('src');
    status.hidden=false;
    status.textContent='ログイン画面を読み込めませんでした。閉じて、ページを再読み込みしてからお試しください。';
  };
  loadTimer=setTimeout(failure,25000);
  void freshEntry().then(entry=>{
    if(closed)return;
    const url=entry+'?modal=1'+(register?'&register=1':'');
    frame.src=url;
  }).catch(failure);
  return ()=>{cleanup(false);setAccountAudioSuppressed(false);};
}
