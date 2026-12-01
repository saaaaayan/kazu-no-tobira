import {setMusicScene} from './gameMusic';

const channel='kazu-account-dialog-v1';

// The auth page owns all credentials and learner records; only presentation
// state crosses this same-origin frame boundary. The existing authenticated
// adventure frame remains mounted when the dialog expands.
export function openLearnerAccountDialog(register=false):()=>void {
  const origin=window.location.origin;
  const release=process.env.EXPO_PUBLIC_KAZU_UI_PREVIEW_SHA;
  const entry=release&&/^[a-f0-9]{40}$/.test(release)?'/account/'+release+'/index.html':'/account/index.html';
  const url=entry+'?modal=1'+(register?'&register=1':'');
  const dialog=document.createElement('dialog');
  const previousFocus=document.activeElement;
  if(typeof dialog.showModal!=='function'){
    window.location.assign(entry+(register?'?register=1':''));
    return ()=>{};
  }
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
  frame.src=url;
  Object.assign(frame.style,{display:'block',width:'100%',border:'0',background:'#0c2140'});
  dialog.append(header,frame);
  let closed=false,ready=false,busy=false,adventure=false;
  const updateLayout=(full:boolean)=>{
    if(full!==adventure){adventure=full;setMusicScene(full?undefined:'title');}
    header.hidden=full;
    header.style.display=full?'none':'flex';
    Object.assign(dialog.style,full?{width:'100vw',height:'100dvh',maxWidth:'100vw',maxHeight:'100dvh',border:'0',borderRadius:'0',margin:'0',position:'fixed',inset:'0'}:{width:'min(520px, calc(100vw - 24px))',height:'min(620px, calc(100dvh - 24px))',maxWidth:'none',maxHeight:'none',border:'1px solid #e7c77e',borderRadius:'14px',margin:'auto',position:'fixed',inset:'0'});
    frame.style.height=full?'100%':'calc(100% - 57px)';
  };
  function cleanup(restoreMusic=true){
    if(closed)return;
    closed=true;
    window.removeEventListener('message',receive);
    dialog.remove();
    if(adventure&&restoreMusic)setMusicScene('title');
    if(previousFocus instanceof HTMLElement&&previousFocus.isConnected)previousFocus.focus();
  }
  function requestClose(){
    if(closed||busy||adventure)return;
    if(!ready){cleanup();return;}
    frame.contentWindow?.postMessage({channel,action:'close'},origin);
  }
  function receive(event:MessageEvent){
    if(event.origin!==origin||event.source!==frame.contentWindow||event.data?.channel!==channel)return;
    if(event.data.action==='screen'){
      ready=true;
      updateLayout(event.data.screen==='adventure');
    }else if(event.data.action==='busy'&&typeof event.data.busy==='boolean'){
      busy=event.data.busy;close.disabled=busy;
    }else if(event.data.action==='close'){cleanup();}
  }
  close.addEventListener('click',requestClose);
  dialog.addEventListener('cancel',event=>{event.preventDefault();requestClose();});
  dialog.addEventListener('close',()=>cleanup());
  window.addEventListener('message',receive);
  updateLayout(false);
  document.body.append(dialog);
  dialog.showModal();
  close.focus();
  return ()=>cleanup(false);
}
