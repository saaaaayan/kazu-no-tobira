import {mapDiscovery} from './worldMapDiscovery.ts';
const groups=[0,1,1,1,1,1,1,2,2,2,3,3,3,4,5,6] as const;
export const worldLabelColors=[[239,191,174],[230,211,146],[171,216,177],[171,204,231],[215,185,233],[239,190,139],[187,201,236]] as const;
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
export function tintWorldLabel(r:number,g:number,b:number,labelIndex:number):[number,number,number]{
 const target=worldLabelColors[groups[labelIndex]];
 if(!target)throw Error('Invalid label');
 const w=clamp((r-125)/100)*clamp((r-b-22)/45)*.75;
 return [r+(target[0]-235)*w,g+(target[1]-196)*w,b+(target[2]-143)*w];
}
// base is the approved clean background, source the immutable original.
// Index 1..16 selects labels; 17..31 selects routes; 0 remains untouched.
export function composeWorldMapPixels(base:Uint8ClampedArray,source:Uint8ClampedArray,index:Uint8ClampedArray,available:readonly boolean[]){
 if(base.length!==source.length||base.length!==index.length||base.length%4)throw Error('Layer dimensions differ');
 const {plaques,paths}=mapDiscovery(available),out=new Uint8ClampedArray(base);
 for(let i=0;i<out.length;i+=4){
  const id=index[i];
  if(id>31)throw Error('Invalid annotation index');
  if(id===0||!(id<=16?plaques[id-1]:paths[id-17]))continue;
  if(id<=16){
   const [r,g,b]=tintWorldLabel(source[i],source[i+1],source[i+2],id-1);
   out[i]=r;out[i+1]=g;out[i+2]=b;
  }else{out[i]=source[i];out[i+1]=source[i+1];out[i+2]=source[i+2];}
  out[i+3]=source[i+3];
 }
 return out;
}
