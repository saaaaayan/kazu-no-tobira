import {useEffect,useRef,useState} from 'react';
import {mapArtworkSize,mapPlaques,mapPaths,cloudSamples,mapDiscovery} from '../domain/worldMapDiscovery';
import type {ProgressiveWorldMapArtProps} from './ProgressiveWorldMapArt';
import {playSound} from '../domain/gameSound';

const W=mapArtworkSize.width,H=mapArtworkSize.height;
function makeCanvas(width:number=W,height:number=H){
 const c=document.createElement('canvas');c.width=width;c.height=height;
 const g=c.getContext('2d');if(!g)throw new Error('Canvas unavailable');
 return {c,g};
}
function plaque(g:CanvasRenderingContext2D,index:number,pad=0){
 const [circle,line,grade]=mapPlaques[index];
 g.beginPath();g.arc(circle[0],circle[1],circle[2]+3+pad,0,Math.PI*2);g.fill();
 g.beginPath();g.moveTo(line[0],line[1]);g.lineTo(line[2],line[3]);g.lineWidth=2*line[4]+4+pad*2;g.lineCap='round';g.stroke();
 g.beginPath();g.ellipse(grade[0],grade[1],grade[2]+3+pad,grade[3]+3+pad,0,0,Math.PI*2);g.fill();
}
function path(g:CanvasRenderingContext2D,index:number,pad=0){
 const points=mapPaths[index];g.beginPath();g.moveTo(points[0][0],points[0][1]);
 for(const [x,y] of points.slice(1))g.lineTo(x,y);
 g.lineWidth=29+pad*2;g.lineCap='round';g.lineJoin='round';g.stroke();
}
type Paint=(g:CanvasRenderingContext2D,pad?:number)=>void;
// Deterministic quilt of small cloud samples. Tile edges overlap and feather;
// nothing is stretched across a whole name plate or mirrored into a pattern.
function cloudTexture(source:HTMLImageElement){
 const {c,g}=makeCanvas();
 const tiles=cloudSamples.map(([x,y,w,h])=>{
  const {c:tile,g:t}=makeCanvas(72,54);
  t.drawImage(source,x,y,w,h,0,0,72,54);
  const {c:mask,g:m}=makeCanvas(72,54);
  const pixels=m.createImageData(72,54);
  for(let y=0;y<54;y++)for(let x=0;x<72;x++){
   const a=Math.min(1,x/14,(71-x)/14,y/12,(53-y)/12);
   pixels.data[(y*72+x)*4+3]=Math.round(Math.max(0,a)*255);
  }
  m.putImageData(pixels,0,0);
  t.globalCompositeOperation='destination-in';t.drawImage(mask,0,0);
  return tile;
 });
 let seed=8311;
 // Opaque base from source clouds; overlapping tiles above it have soft seams.
 for(let y=0;y<H;y+=54)for(let x=0;x<W;x+=72){
  const [sx,sy,sw,sh]=cloudSamples[(x/72+y/54)%cloudSamples.length];g.drawImage(source,sx,sy,sw,sh,x,y,72,54);
 }
 for(let y=-18;y<H;y+=33)for(let x=-22;x<W;x+=47){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  g.drawImage(tiles[(seed>>>16)%tiles.length],x,y);
 }
 return c;
}
function compose(source:HTMLImageElement,available:readonly boolean[],texture:HTMLCanvasElement){
 const {plaques,paths}=mapDiscovery(available);
 const {c,g}=makeCanvas();g.drawImage(source,0,0,W,H);
 const {c:mask,g:m}=makeCanvas();
 const paints:Paint[]=[];
 plaques.forEach((visible,i)=>{if(!visible)paints.push((g,pad)=>plaque(g,i,pad));});
 paths.forEach((visible,i)=>{if(!visible)paints.push((g,pad)=>path(g,i,pad));});
 m.fillStyle=m.strokeStyle='#000';
 // Feather only outside the traced artwork; the hidden text stays 100% opaque.
 m.filter='blur(3px)';for(const paint of paints)paint(m,4);
 m.filter='none';for(const paint of paints)paint(m,0);
 // Keep a revealed plaque intact even where a hidden route joins its edge.
 m.globalCompositeOperation='destination-out';
 plaques.forEach((visible,i)=>{if(visible)plaque(m,i,-2);});
 const {c:cover,g:v}=makeCanvas();v.drawImage(texture,0,0);
 v.globalCompositeOperation='destination-in';v.drawImage(mask,0,0);
 g.drawImage(cover,0,0);return c;
}
let lastMap:{uri:string;startGrade:string;available:boolean[]}|undefined;
export function ProgressiveWorldMapArt({uri,width,height,available,startGrade,onReady}:ProgressiveWorldMapArtProps){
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
    const texture=cloudTexture(source);
    const next=compose(source,available,texture);
    const ctx=canvas.current.getContext('2d');if(!ctx)throw new Error('Map unavailable');
    const previous=lastMap?.uri===uri&&lastMap?.startGrade===startGrade?lastMap.available:undefined;
    const unlocked=previous?.some((v,i)=>!v&&available[i])&&previous.every((v,i)=>!v||available[i]);
    lastMap={uri,startGrade,available:[...available]};
    ctx.drawImage(next,0,0);
    setStatus('ready');
    if(unlocked){
     playSound('clear');
     if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches&&previous){
      const old=compose(source,previous,texture),begin=performance.now();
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
 },[uri,startGrade,key,retry]);
 return <div style={{position:'relative',width,height}}>
  <canvas ref={canvas} width={W} height={H} role="img" aria-label="冒険の進みぐあいに合わせて道が見える世界地図" style={{display:status==='ready'?'block':'none',width:'100%',height:'100%'}}/>
  {status!=='ready'&&<div role="status" style={{position:'absolute',inset:0,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',background:'#f6e8ca',color:'#5e4930',gap:12}}>
    {status==='loading'?'せかいちずを ひらいているよ…':<>せかいちずを ひらけなかったよ。<button type="button" onClick={()=>setRetry(n=>n+1)}>もういちど</button></>}
  </div>}
 </div>;
}
