import {useEffect,useRef,useState} from 'react';
import {discoveryLayout} from '../domain/worldMapDiscovery';
import {composeWorldMapPixels} from '../domain/worldMapLayers';
import type {ProgressiveWorldMapArtProps} from './ProgressiveWorldMapArt';
import {playSound} from '../domain/gameSound';

function makeCanvas(width:number,height:number){
 const c=document.createElement('canvas');c.width=width;c.height=height;
 const g=c.getContext('2d');if(!g)throw Error('Canvas unavailable');
 return {c,g};
}
const assets={
 pc:{background:'world-pc-background-patch-20261204.webp',annotations:'world-pc-final-annotations-20261204.webp',index:'world-pc-final-index-20261204.png',backgroundHash:'b5978cff',annotationHash:'2e469117',indexHash:'f7a0f0ac'},
 mobile:{background:'world-mobile-background-patch-20261204.webp',annotations:'world-mobile-final-annotations-20261204.webp',index:'world-mobile-final-index-20261204.png',backgroundHash:'c40349dc',annotationHash:'66b2bfb9',indexHash:'5d2090b7'},
} as const;
function loadImage(uri:string,W:number,H:number){
 return new Promise<HTMLImageElement>((resolve,reject)=>{
  const im=new window.Image();
  im.onload=()=>im.naturalWidth===W&&im.naturalHeight===H?resolve(im):reject(Error('Unexpected map size'));
  im.onerror=()=>reject(Error('Map image unavailable'));im.src=uri;
 });
}
type Layers={source:Uint8ClampedArray;base:Uint8ClampedArray;index:Uint8ClampedArray};
let cache:{key:string;layers:Layers}|undefined;
async function loadLayers(uri:string,mapKey:keyof typeof assets,W:number,H:number):Promise<Layers>{
 const spec=assets[mapKey],key=uri+spec.backgroundHash+spec.annotationHash+spec.indexHash;
 if(cache?.key===key)return cache.layers;
 const url=(name:string,hash:string)=>new URL(name+'?v='+hash,new URL(uri,window.location.href)).href;
 const [original,patch,annotations,indexImage]=await Promise.all([loadImage(uri,W,H),loadImage(url(spec.background,spec.backgroundHash),W,H),loadImage(url(spec.annotations,spec.annotationHash),W,H),loadImage(url(spec.index,spec.indexHash),W,H)]);
 const {g}=makeCanvas(W,H);
 g.drawImage(original,0,0);
 g.drawImage(patch,0,0);const base=g.getImageData(0,0,W,H).data;
 g.clearRect(0,0,W,H);g.drawImage(annotations,0,0);const source=g.getImageData(0,0,W,H).data;
 g.clearRect(0,0,W,H);g.drawImage(indexImage,0,0);const index=g.getImageData(0,0,W,H).data;
 const layers={source,base,index};cache={key,layers};return layers;
}
function compose(layers:Layers,available:readonly boolean[],W:number,H:number){
 const {c,g}=makeCanvas(W,H),image=g.createImageData(W,H);
 image.data.set(composeWorldMapPixels(layers.base,layers.source,layers.index,available));g.putImageData(image,0,0);return c;
}
let lastMap:{uri:string;startGrade:string;available:boolean[]}|undefined;
export function ProgressiveWorldMapArt({mapKey,uri,width,height,available,startGrade,onReady}:ProgressiveWorldMapArtProps){
 const {width:W,height:H}=discoveryLayout(mapKey);
 const canvas=useRef<HTMLCanvasElement>(null),[status,setStatus]=useState<'loading'|'ready'|'error'>('loading'),[retry,setRetry]=useState(0);
 const key=available.map(Boolean).map(Number).join('');
 const readyCallback=useRef(onReady);readyCallback.current=onReady;
 useEffect(()=>{
  let active=true,raf=0;
  readyCallback.current(false);setStatus('loading');
  void loadLayers(uri,mapKey,W,H).then(layers=>{
   if(!active||!canvas.current)return;
   const next=compose(layers,available,W,H),ctx=canvas.current.getContext('2d');if(!ctx)throw Error('Map unavailable');
   const previous=lastMap?.uri===uri&&lastMap?.startGrade===startGrade?lastMap.available:undefined;
   const unlocked=previous?.some((v,i)=>!v&&available[i])&&previous.every((v,i)=>!v||available[i]);
   lastMap={uri,startGrade,available:[...available]};ctx.drawImage(next,0,0);setStatus('ready');
   if(unlocked){
    playSound('clear');
    if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches&&previous){
     const old=compose(layers,previous,W,H),begin=performance.now();
     const draw=(now:number)=>{
      if(!active)return;
      const t=Math.min(1,(now-begin)/800);
      ctx.clearRect(0,0,W,H);ctx.drawImage(next,0,0);ctx.globalAlpha=1-t;ctx.drawImage(old,0,0);ctx.globalAlpha=1;
      if(t<1)raf=requestAnimationFrame(draw);else readyCallback.current(true);
     };
     ctx.drawImage(old,0,0);raf=requestAnimationFrame(draw);return;
    }
   }
   readyCallback.current(true);
  }).catch(()=>{if(active){setStatus('error');readyCallback.current(false);}});
  return()=>{active=false;cancelAnimationFrame(raf);};
 },[uri,mapKey,startGrade,key,retry]);
 return <div style={{position:'relative',width,height}}>
  <canvas ref={canvas} width={W} height={H} role="img" aria-label="冒険の進みぐあいに合わせて道が見える世界地図" style={{display:status==='ready'?'block':'none',width:'100%',height:'100%'}}/>
  {status!=='ready'&&<div role="status" style={{position:'absolute',inset:0,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',background:'#f6e8ca',color:'#5e4930',gap:12}}>
    {status==='loading'?'せかいちずを ひらいているよ…':<>せかいちずを ひらけなかったよ。<button type="button" onClick={()=>setRetry(n=>n+1)}>もういちど</button></>}
  </div>}
 </div>;
}
