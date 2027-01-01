// SR-G12: islands the player cannot enter yet show neither name nor art. The approved
// artwork is not repainted; clouds are layered over it. Boxes are [x0,y0,x1,y1] around
// each island's art, in the reference units of responsiveWorldMapGeometry; the nameplate
// (which also marks the tap target) is added from that geometry.
import {responsiveWorldMapGeometry,type ResponsiveMapKey} from './responsiveWorldMap.ts';

export type CloudBox=readonly [number,number,number,number];
const artBoxes:Record<ResponsiveMapKey,readonly CloudBox[]>={
 pc:[
  [80,383,239,468],[24,303,255,390],[16,186,234,298],[205,178,380,272],
  [48,74,340,184],[327,88,497,184],[553,95,710,184],[771,80,984,187],
  [739,183,989,267],[739,268,989,373],[670,366,957,431],[431,228,643,309],
  [258,273,479,370],[273,356,436,473],[404,393,755,540],[771,459,992,628],
 ],
 mobile:[
  [87,104,268,196],[384,106,650,196],[367,194,603,321],[70,224,274,324],
  [35,352,321,466],[410,369,589,478],[390,486,589,598],[46,495,292,609],
  [35,667,303,758],[361,638,647,758],[341,824,630,889],[35,806,263,901],
  [67,926,295,1020],[413,908,583,1029],[341,1034,659,1180],[55,1089,303,1230],
 ],
};
function withNameplates(key:ResponsiveMapKey):readonly CloudBox[]{
 const {plaques}=responsiveWorldMapGeometry[key];
 return artBoxes[key].map(([x0,y0,x1,y1],i)=>{
  const [a,b,c,d]=plaques[i];
  return [Math.min(x0,a-4),Math.min(y0,b-4),Math.max(x1,c+4),Math.max(y1,d+4)] as const;
 });
}
export const cloudBoxes:Record<ResponsiveMapKey,readonly CloudBox[]>={pc:withNameplates('pc'),mobile:withNameplates('mobile')};
/** Painted parts that never get clouds: the title and the characters. */
export const cloudFreeBoxes:Record<ResponsiveMapKey,readonly CloudBox[]>={
 pc:[[0,0,1000,70],[0,474,335,707]],
 mobile:[[0,0,670,55],[0,1226,405,1500]],
};
export const cloudRadius:Record<ResponsiveMapKey,number>={pc:24,mobile:26};

/** Which islands stay uncovered. Only a player with a start grade has hidden islands. */
export function cloudFreeIslands(available:readonly boolean[],hasStartGrade:boolean,allOpen:boolean):boolean[]{
 return available.map(open=>!hasStartGrade||allOpen||open);
}

// Fixed pseudo-random value in [0,1): the clouds look the same every time.
const noise=(a:number,b:number,c:number)=>{const v=Math.sin(a*12.9898+b*78.233+c*37.719)*43758.5453;return v-Math.floor(v);};

function grid(key:ResponsiveMapKey,revealed:readonly boolean[],step:number,jitter:number){
 if(revealed.length!==responsiveWorldMapGeometry[key].plaques.length)throw Error('Unexpected map area count');
 const cells:{x:number;y:number;island:number;row:number;col:number;edge:boolean}[]=[];
 cloudBoxes[key].forEach(([x0,y0,x1,y1],island)=>{
  if(revealed[island])return;
  const cols=Math.ceil((x1-x0)/step),rows=Math.ceil((y1-y0)/step);
  for(let row=0;row<=rows;row++)for(let col=0;col<=cols;col++)cells.push({
   x:x0+(x1-x0)*col/cols+(noise(island,row,col)-.5)*2*jitter,
   y:y0+(y1-y0)*row/rows+(noise(col,island,row)-.5)*2*jitter,
   island,row,col,edge:row===0||col===0||row===rows||col===cols,
  });
 });
 return cells;
}

/** Plain white body of the clouds: circles whose solid cores overlap, so no art shows through. */
export function cloudPuffs(key:ResponsiveMapKey,revealed:readonly boolean[]){
 const r=cloudRadius[key];
 return grid(key,revealed,r*.7,r*.08).map(({x,y,island,row,col,edge})=>({x,y,r:edge?r*(.9+noise(row,col,island)*.5):r}));
}

/** Spots of open cloud sea in each artwork, [x,y,w,h] in reference units. */
export const cloudPictures:Record<ResponsiveMapKey,readonly CloudBox[]>={
 pc:[[650,641,39,28],[709,615,39,25],[688,674,31,22],[780,667,39,25]],
 mobile:[[474,1264,66,40],[548,1262,66,40],[490,1298,64,38],[566,1296,60,38]],
};

/** Pieces of the clouds painted in the artwork itself, laid over the body so it matches the map. */
export function cloudStamps(key:ResponsiveMapKey,revealed:readonly boolean[]){
 const r=cloudRadius[key],samples=cloudPictures[key];
 return grid(key,revealed,r*1.25,r*.45).map(({x,y,island,row,col})=>{
  const w=r*(2.4+noise(island,col,row)*1.4),sample=samples[Math.floor(noise(row,island,col)*samples.length)];
  return {x,y,w,h:w*sample[3]/sample[2],sample,flip:noise(col,row,island)<.5};
 }).sort((a,b)=>a.y-b.y);
}
