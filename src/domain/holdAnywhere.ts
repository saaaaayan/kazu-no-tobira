// A three second hold anywhere on a screen, buttons and links included. A press that has
// become a hold does not also press what was under it; moving or scrolling gives it up.
export function holdAnywhere(target:any,action:()=>void):()=>void {
  let timer:ReturnType<typeof setTimeout>|undefined,x=0,y=0,fired=false;
  const stop=()=>clearTimeout(timer);
  const listeners:Record<string,(event:any)=>void>={
    pointerdown:event=>{
      stop();fired=false;
      if(!event.isPrimary||event.button!==0)return;
      x=event.clientX;y=event.clientY;
      timer=setTimeout(()=>{fired=true;action();},3000);
    },
    pointermove:event=>{if(Math.hypot(event.clientX-x,event.clientY-y)>24)stop();},
    pointerup:stop,pointercancel:stop,scroll:stop,wheel:stop,
    click:event=>{
      // A click made by the keyboard has no pointer press behind it (detail is 0).
      if(!fired||event.detail===0)return;
      fired=false;event.preventDefault();event.stopImmediatePropagation();
    },
    // A finger held still asks for a menu, and a mouse held on a picture starts to drag it:
    // both would end the press.
    contextmenu:event=>event.preventDefault(),
    dragstart:event=>event.preventDefault(),
  };
  for(const [type,listener] of Object.entries(listeners))target.addEventListener(type,listener,true);
  return ()=>{stop();for(const [type,listener] of Object.entries(listeners))target.removeEventListener(type,listener,true);};
}
