import {mapDiscovery} from './worldMapDiscovery.ts';
// Exact owner-approved artwork; no runtime tinting or font substitution.
export function composeWorldMapPixels(base:Uint8ClampedArray,source:Uint8ClampedArray,index:Uint8ClampedArray,available:readonly boolean[]){
 if(base.length!==source.length||base.length!==index.length||base.length%4)throw Error('Layer dimensions differ');
 const {plaques,paths}=mapDiscovery(available),out=new Uint8ClampedArray(base);
 for(let i=0;i<out.length;i+=4){
  const id=index[i];
  if(id>31)throw Error('Invalid annotation index');
  if(id===0||!(id<=16?plaques[id-1]:paths[id-17]))continue;
  if(source[i+3]!==255)throw Error('Invalid approved annotation pixel');
  out.set(source.subarray(i,i+4),i);
 }
 return out;
}
