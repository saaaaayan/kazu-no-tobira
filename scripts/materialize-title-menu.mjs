import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {inflateSync,deflateSync} from 'node:zlib';
import {titleMenuLayout,titleMenuArtTop,titleMenuArtHeight} from '../src/domain/titleMenuLayout.ts';

// Dependency-free codec for the approved non-interlaced 8-bit RGB/RGBA PNG.
function paeth(a,b,c){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;}
export function decodeTitlePng(buf){
  if(buf.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Invalid title PNG');
  const w=buf.readUInt32BE(16),h=buf.readUInt32BE(20),kind=buf[25],n=kind===6?4:kind===2?3:0;
  if(w!==1448||h!==1086||buf[24]!==8||!n||buf[28]!==0)throw Error('Unsupported approved title PNG layout');
  const chunks=[];
  for(let p=8;p<buf.length;){const len=buf.readUInt32BE(p),tag=buf.toString('ascii',p+4,p+8);if(tag==='IDAT')chunks.push(buf.subarray(p+8,p+8+len));p+=len+12;}
  const raw=inflateSync(Buffer.concat(chunks)),stride=w*n,decoded=Buffer.alloc(w*h*n);
  if(raw.length!==h*(stride+1))throw Error('Invalid title PNG scanlines');
  for(let y=0;y<h;y++){const filter=raw[y*(stride+1)];if(filter>4)throw Error('Invalid PNG filter');
    for(let x=0;x<stride;x++){const i=y*stride+x,a=x>=n?decoded[i-n]:0,b=y?decoded[i-stride]:0,c=y&&x>=n?decoded[i-stride-n]:0;
      decoded[i]=(raw[y*(stride+1)+1+x]+[0,a,b,(a+b)>>1,paeth(a,b,c)][filter])&255;
    }
  }
  const pixels=new Uint8Array(w*h*3);
  for(let i=0;i<w*h;i++)for(let k=0;k<3;k++)pixels[i*3+k]=decoded[i*n+k];
  return {w,h,pixels};
}
const crcTable=Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i&1)?(0xedb88320^(i>>>1)):(i>>>1);return i>>>0;});
function chunk(tag,data){const name=Buffer.from(tag),size=Buffer.alloc(4),crc=Buffer.alloc(4);size.writeUInt32BE(data.length);let c=0xffffffff;for(const b of name)c=crcTable[(c^b)&255]^(c>>>8);for(const b of data)c=crcTable[(c^b)&255]^(c>>>8);crc.writeUInt32BE((c^0xffffffff)>>>0);return Buffer.concat([size,name,data,crc]);}
export function encodeTitlePng(w,h,pixels){
  const head=Buffer.alloc(13);head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=2;
  const stride=w*3,raw=Buffer.alloc(h*(stride+1));
  for(let y=0;y<h;y++){raw[y*(stride+1)]=1;for(let x=0;x<stride;x++)raw[y*(stride+1)+1+x]=(pixels[y*stride+x]-(x>=3?pixels[y*stride+x-3]:0))&255;}
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}

const frames=[
  {x:277,y:783,w:891,h:81},
  {x:272,y:877,w:903,h:67},
  {x:221,y:959,w:489,h:86},
  {x:738,y:959,w:488,h:86},
];
const destinations=Object.values(titleMenuLayout);
const labelAreas=[
  {x:490,y:799,w:490,h:52,gold:true},
  {x:530,y:884,w:403,h:54,gold:false},
  {x:320,y:968,w:292,h:67,gold:false},
  {x:848,y:968,w:321,h:67,gold:false},
];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
// Fill only masked pixels from the nearest unchanged samples along both axes.
// Outside these small masks the original image is never retouched.
function fillMasked(src,mask,w,h){
  const out=src.slice(),size=w*h;
  const left=new Int32Array(size),right=new Int32Array(size),up=new Int32Array(size),down=new Int32Array(size);
  for(let y=0;y<h;y++){
    let p=-1;for(let x=0;x<w;x++){const i=y*w+x;if(!mask[i])p=i;left[i]=p;}
    p=-1;for(let x=w-1;x>=0;x--){const i=y*w+x;if(!mask[i])p=i;right[i]=p;}
  }
  for(let x=0;x<w;x++){
    let p=-1;for(let y=0;y<h;y++){const i=y*w+x;if(!mask[i])p=i;up[i]=p;}
    p=-1;for(let y=h-1;y>=0;y--){const i=y*w+x;if(!mask[i])p=i;down[i]=p;}
  }
  for(let i=0;i<size;i++)if(mask[i]){
    const a=left[i],b=right[i],c=up[i],d=down[i],dx=b-a,dy=(d-c)/w;
    const wx=a>=0&&b>=0&&dx>0?1/(dx*dx):0,wy=c>=0&&d>=0&&dy>0?1/(dy*dy):0;
    const tx=wx?(i-a)/dx:0,ty=wy?(i-c)/(d-c):0;
    if(wx+wy===0)continue;
    for(let k=0;k<3;k++){
      const vx=wx?src[a*3+k]*(1-tx)+src[b*3+k]*tx:0,vy=wy?src[c*3+k]*(1-ty)+src[d*3+k]*ty:0;
      out[i*3+k]=Math.round((vx*wx+vy*wy)/(wx+wy));
    }
  }
  return out;
}
function sample(src,w,h,x,y,k){
  x=clamp(x,0,w-1);y=clamp(y,0,h-1);
  const a=Math.floor(x),b=Math.floor(y),c=Math.min(a+1,w-1),d=Math.min(b+1,h-1),u=x-a,v=y-b;
  return (src[(b*w+a)*3+k]*(1-u)+src[(b*w+c)*3+k]*u)*(1-v)+(src[(d*w+a)*3+k]*(1-u)+src[(d*w+c)*3+k]*u)*v;
}
// Keep the pixel-stepped corner decoration unscaled. Only the middle stretches.
function sliceCoordinate(offset,from,to,corner){
  if(offset<corner)return offset;
  if(offset>=to-corner)return from-(to-offset);
  return corner+(offset-corner)*(from-2*corner)/(to-2*corner);
}
export function alignTitleMenu({w,h,pixels}){
  const mask=new Uint8Array(w*h);
  for(const r of labelAreas)for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++){
    const i=(y*w+x)*3,red=pixels[i],green=pixels[i+1];
    if(r.gold?red<180&&green<180:red>65&&green>70){
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
        const xx=x+dx,yy=y+dy;
        if(xx>=r.x&&xx<r.x+r.w&&yy>=r.y&&yy<r.y+r.h)mask[yy*w+xx]=1;
      }
    }
  }
  const clean=fillMasked(pixels,mask,w,h);
  mask.fill(0);
  // Reconstruct only the scenery exposed by moving the four frames.
  for(const r of frames)for(let y=r.y-3;y<r.y+r.h+3;y++)mask.fill(1,y*w+r.x-3,y*w+r.x+r.w+3);
  const out=fillMasked(pixels,mask,w,h);
  for(let i=0;i<frames.length;i++){
    const a=frames[i],b=destinations[i];
    for(let y=0;y<b.h;y++)for(let x=0;x<b.w;x++){
      const sx=a.x+sliceCoordinate(x,a.w,b.w,22),sy=a.y+sliceCoordinate(y,a.h,b.h,17);
      for(let k=0;k<3;k++)out[((b.y+y)*w+b.x+x)*3+k]=Math.round(sample(clean,w,h,sx,sy,k));
    }
  }
  // Keep each original icon's aspect ratio, with the same column and visual height.
  const icons=[{x:325,y:974,w:75,h:51},{x:853,y:970,w:70,h:60}];
  for(let n=0;n<2;n++){
    const r=icons[n],b=destinations[n+2],height=48,width=Math.round(r.w*height/r.h);
    const left=Math.round(b.x+(b.w-308)/2+(74-width)/2),top=b.y+(b.h-height)/2;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const sx=r.x+x*r.w/width,sy=r.y+y*r.h/height;
      const alpha=smooth((sample(pixels,w,h,sx,sy,0)-45)/115);
      for(let k=0;k<3;k++){const i=((top+y)*w+left+x)*3+k;out[i]=Math.round(out[i]*(1-alpha)+sample(pixels,w,h,sx,sy,k)*alpha);}
    }
  }
  return out.slice(titleMenuArtTop*w*3,(titleMenuArtTop+titleMenuArtHeight)*w*3);
}
export function materializeTitleMenu(root){
  const original=readFileSync(resolve(root,'assets/euler-math-title.png'));
  if(createHash('sha256').update(original).digest('hex')!=='1cc48410896328e54df0af7b3ab857cfa465d3894695c79b05269353d525eeef')throw Error('Approved title art changed');
  const decoded=decodeTitlePng(original);
  const png=encodeTitlePng(decoded.w,titleMenuArtHeight,alignTitleMenu(decoded));
  // A generated local data URI keeps the overlay in the verified app bundle;
  // no new external files or CDN dependencies are needed.
  writeFileSync(resolve(root,'assets/title-menu-aligned.generated.js'),'module.exports = '+JSON.stringify('data:image/png;base64,'+png.toString('base64'))+';\n');
  console.log('Aligned title menu generated from approved title art.');
}
