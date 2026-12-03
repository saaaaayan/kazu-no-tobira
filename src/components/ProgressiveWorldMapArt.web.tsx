import {useEffect,useRef,useState} from 'react';
import {discoveryLayout,mapDiscovery} from '../domain/worldMapDiscovery';
import type {ProgressiveWorldMapArtProps} from './ProgressiveWorldMapArt';
import {playSound} from '../domain/gameSound';
import {restoreMapBackground} from '../domain/worldMapBackground';

type Layout=ReturnType<typeof discoveryLayout>;
function makeCanvas(width:number,height:number){
 const c=document.createElement('canvas');c.width=width;c.height=height;
 const g=c.getContext('2d');if(!g)throw new Error('Canvas unavailable');
 return {c,g};
}
function plaque(g:CanvasRenderingContext2D,layout:Layout,index:number,pad=0){
 const [x0,y0,x1,y1]=layout.plaques[index];
 g.save();g.scale(layout.sx,layout.sy);
 g.fillRect(x0-pad,y0-pad,x1-x0+2*pad,y1-y0+2*pad);g.restore();
}
function path(g:CanvasRenderingContext2D,layout:Layout,index:number,pad=0){
 const points=layout.paths[index];g.save();g.scale(layout.sx,layout.sy);
 g.beginPath();g.moveTo(points[0][0],points[0][1]);
 for(const [x,y] of points.slice(1))g.lineTo(x,y);
 g.lineWidth=layout.pathWidth+pad*2;g.lineCap='round';g.lineJoin='round';g.stroke();g.restore();
}
// The approved source is immutable. Build a clean terrain layer once, then
// show original route and plaque artwork as independent transparent overlays.
// Never paste cloud tiles over unopened destinations.
function mapLayers(source:HTMLImageElement,layout:Layout){
 const W=layout.width,H=layout.height;
 const background=makeCanvas(W,H),mask=makeCanvas(W,H);
 background.g.drawImage(source,0,0,W,H);
 mask.g.fillStyle=mask.g.strokeStyle='#000';
 layout.paths.forEach((_,i)=>path(mask.g,layout,i,3));
 layout.plaques.forEach((_,i)=>plaque(mask.g,layout,i,3));
 const image=background.g.getImageData(0,0,W,H);
 restoreMapBackground(image.data,mask.g.getImageData(0,0,W,H).data,W,H);
 background.g.putImageData(image,0,0);
 return background.c;
}
let cachedBackground:{uri:string;canvas:HTMLCanvasElement}|undefined;
function backgroundFor(source:HTMLImageElement,layout:Layout){
 if(cachedBackground?.uri===source.src)return cachedBackground.canvas;
 const canvas=mapLayers(source,layout);
 cachedBackground={uri:source.src,canvas};
 return canvas;
}
function compose(source:HTMLImageElement,available:readonly boolean[],layout:Layout){
 const W=layout.width,H=layout.height,{plaques,paths}=mapDiscovery(available);
 const {c,g}=makeCanvas(W,H);
 if(plaques.every(Boolean)&&paths.every(Boolean)){g.drawImage(source,0,0,W,H);return c;}
 g.drawImage(backgroundFor(source,layout),0,0,W,H);
 // Both overlay types are independently selected from the original artwork.
 const overlay=(kind:'route'|'label')=>{
  const mask=makeCanvas(W,H),layer=makeCanvas(W,H);
  mask.g.fillStyle=mask.g.strokeStyle='#000';
  if(kind==='route')paths.forEach((visible,i)=>{if(visible)path(mask.g,layout,i,3);});
  else plaques.forEach((visible,i)=>{if(visible)plaque(mask.g,layout,i,3);});
  layer.g.drawImage(source,0,0,W,H);
  layer.g.globalCompositeOperation='destination-in';
  layer.g.drawImage(mask.c,0,0);
  g.drawImage(layer.c,0,0);
 };
 overlay('route');overlay('label');
 return c;
}
let lastMap:{uri:string;startGrade:string;available:boolean[]}|undefined;
export function ProgressiveWorldMapArt({mapKey,uri,width,height,available,startGrade,onReady}:ProgressiveWorldMapArtProps){
 const layout=discoveryLayout(mapKey),W=layout.width,H=layout.height;
 const canvas=useRef<HTMLCanvasElement>(null),[status,setStatus]=useState<'loading'|'ready'|'error'>('loading'),[retry,setRetry]=useState(0);
 const key=available.map(Boolean).map(Number).join('');
 const readyCallback=useRef(onReady);readyCallback.current=onReady;
 useEffect(()=>{
  let active=true,raf=0;
  const source=new window.Image();
  readyCallback.current(false);setStatus('loading');
  source.onload=()=>{
   if(!active||!canvas.current)return;
   try{
    if(source.naturalWidth!==W||source.naturalHeight!==H)throw new Error('Unexpected map size');
    const next=compose(source,available,layout);
    const ctx=canvas.current.getContext('2d');if(!ctx)throw new Error('Map unavailable');
    const previous=lastMap?.uri===uri&&lastMap?.startGrade===startGrade?lastMap.available:undefined;
    const unlocked=previous?.some((v,i)=>!v&&available[i])&&previous.every((v,i)=>!v||available[i]);
    lastMap={uri,startGrade,available:[...available]};ctx.drawImage(next,0,0);setStatus('ready');
    if(unlocked){
     playSound('clear');
     if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches&&previous){
      const old=compose(source,previous,layout),begin=performance.now();
      const draw=(now:number)=>{
       if(!active)return;
       const t=Math.min(1,(now-begin)/800);
       ctx.clearRect(0,0,W,H);ctx.drawImage(next,0,0);
       ctx.globalAlpha=1-t;ctx.drawImage(old,0,0);ctx.globalAlpha=1;
       if(t<1)raf=requestAnimationFrame(draw);else readyCallback.current(true);
      };
      ctx.drawImage(old,0,0);raf=requestAnimationFrame(draw);return;
     }
    }
    readyCallback.current(true);
   }catch{setStatus('error');readyCallback.current(false);}
  };
  source.onerror=()=>{if(active){setStatus('error');readyCallback.current(false);}};
  source.src=uri;
  return()=>{active=false;cancelAnimationFrame(raf);source.onload=null;source.onerror=null;};
 },[uri,mapKey,startGrade,key,retry]);
 return <div style={{position:'relative',width,height}}>
  <canvas ref={canvas} width={W} height={H} role="img" aria-label="冒険の進みぐあいに合わせて道が見える世界地図" style={{display:status==='ready'?'block':'none',width:'100%',height:'100%'}}/>
  {status!=='ready'&&<div role="status" style={{position:'absolute',inset:0,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',background:'#f6e8ca',color:'#5e4930',gap:12}}>
    {status==='loading'?'せかいちずを ひらいているよ…':<>せかいちずを ひらけなかったよ。<button type="button" onClick={()=>setRetry(n=>n+1)}>もういちど</button></>}
  </div>}
 </div>;
}
