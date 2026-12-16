// Staging only: the outer browser document owns the single environment marker.
// No parent DOM access or cross-frame messaging is necessary.
function installStagingBanner(window,document){
 const original=document.getElementById('kazu-staging-banner');
 if(window.self!==window.top){original?.remove();return;}
 if(!original||!document.body||!window.MutationObserver)return;
 let dialog=null, marker=null;
 const sync=()=>{
  if(!dialog)return;
  const full=dialog.open&&dialog.style.width==='100vw'&&dialog.style.height==='100dvh';
  if(full&&!marker){
   marker=original.cloneNode(true);
   marker.removeAttribute('id');
   marker.classList.add('kazu-staging-dialog-banner');
   dialog.prepend(marker);
  }
  if(marker)marker.hidden=!full;
  dialog.toggleAttribute('data-kazu-staging-fullscreen',full);
 };
 const layoutObserver=new window.MutationObserver(sync);
 const discover=()=>{
  const next=document.body.querySelector(':scope > dialog.kazu-account-dialog');
  if(next===dialog)return;
  layoutObserver.disconnect();
  if(marker)marker.remove();
  if(dialog)dialog.removeAttribute('data-kazu-staging-fullscreen');
  dialog=next;marker=null;
  if(dialog){layoutObserver.observe(dialog,{attributes:true,attributeFilter:['style','open']});sync();}
 };
 new window.MutationObserver(discover).observe(document.body,{childList:true});
 discover();
}
export const stagingBannerScript='('+installStagingBanner.toString()+')(window,document);\n';
export function stagingBannerAssets(commit){
 if(!/^[0-9a-f]{8,40}$/.test(commit))throw Error('Invalid staging marker build identifier');
 return {link:'<link rel="stylesheet" href="/staging-environment.css?build='+commit+'">',script:'<script src="/staging-environment.js?build='+commit+'"></script>'};
}
