import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mapDiscovery,discoveryLayout,mapPlaques,mapPaths,mapArtworkSize,cloudSamples} from '../src/domain/worldMapDiscovery.ts';
import {responsiveWorldMaps} from '../src/domain/responsiveWorldMap.ts';
import {learnerIslandAvailable} from '../src/domain/trialEntry.ts';
import {worldIslands} from '../src/domain/worldCatalog.ts';
import {emptyProgress} from '../src/domain/progress.ts';
import {finishWorldStage} from '../src/domain/worldProgress.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('discovery geometry matches original art and preserves the sixteen destinations',()=>{
 assert.equal(mapPlaques.length,16);assert.equal(mapPaths.length,15);
 assert.equal(responsiveWorldMaps.pc.width,mapArtworkSize.width);assert.equal(responsiveWorldMaps.pc.height,mapArtworkSize.height);
 assert.equal(responsiveWorldMaps.mobile.hotspots.length,16);
 assert.ok(responsiveWorldMaps.mobile.height>responsiveWorldMaps.mobile.width);
 for(const key of ['pc','mobile']){
  const layout=discoveryLayout(key),map=responsiveWorldMaps[key];
  assert.equal(layout.plaques.length,16);assert.equal(layout.paths.length,15);
  for(const [i,[x0,y0,x1,y1]] of layout.plaques.entries()){
   const spot=map.hotspots[i];
   assert.ok(Math.abs((x0+x1)/2/layout.referenceWidth-spot.x)<.000001);
   assert.ok(Math.abs((y0+y1)/2/layout.referenceHeight-spot.y)<.000001);
  }
  for(const [x,y,w,h] of layout.cloudSamples)assert.ok(x>=0&&y>=0&&x+w<=layout.referenceWidth&&y+h<=layout.referenceHeight);
  for(const [i,points] of layout.paths.entries()){
   for(const [x,y] of points)assert.ok(x>=0&&y>=0&&x<=layout.referenceWidth&&y<=layout.referenceHeight);
   const distance=([x,y],[x0,y0,x1,y1])=>Math.hypot(Math.max(x0-x,0,x-x1),Math.max(y0-y,0,y-y1));
   assert.ok(distance(points[0],layout.plaques[i])<=15,'route start '+key+' '+i);
   assert.ok(distance(points.at(-1),layout.plaques[i+1])<=15,'route end '+key+' '+i);
  }
 }
});
test('all school islands through the starting grade are revealed; further routes appear after fifty normal stages and ten checkpoints clear',()=>{
 const options=(p,start)=>worldIslands.map(g=>learnerIslandAvailable(p,start,g.id));
 let p=emptyProgress;
 const initial=mapDiscovery(options(p,'preschool'));
 assert.deepEqual(initial.plaques,[true,...Array(15).fill(false)]);
 assert.ok(initial.paths.every(v=>!v));
 const stages=worldIslands[0].stages.slice(0,50);
 for(const stage of stages.slice(0,49))p=finishWorldStage(p,stage,8,false,'2026-12-01T00:00:00Z');
 assert.deepEqual(mapDiscovery(options(p,'preschool')),initial);
 p=finishWorldStage(p,stages[49],7,false,'2026-12-01T00:00:00Z');
 assert.deepEqual(mapDiscovery(options(p,'preschool')),initial);
 p=finishWorldStage(p,stages[49],8,false,'2026-12-01T00:00:00Z');
 assert.deepEqual(mapDiscovery(options(p,'preschool')),initial);
 p={...p,checkpoints:Object.fromEntries(Array.from({length:10},(_,i)=>['preschool.checkpoint'+(i+1),{correct:i===9?7:8,total:10,completedAt:'2026-12-01T00:00:00Z'}]))};
 assert.deepEqual(mapDiscovery(options(p,'preschool')),initial);
 p={...p,checkpoints:{...p.checkpoints,'preschool.checkpoint10':{correct:8,total:10,completedAt:'2026-12-01T00:00:00Z'}}};
 const next=mapDiscovery(options(p,'preschool'));
 assert.deepEqual(next.plaques,[true,true,...Array(14).fill(false)]);
 assert.deepEqual(next.paths,[true,...Array(14).fill(false)]);
 assert.deepEqual(mapDiscovery(options(emptyProgress,'e1')).plaques,[true,true,...Array(14).fill(false)]);
 assert.deepEqual(mapDiscovery(options(emptyProgress,'e1')).paths,[true,...Array(14).fill(false)]);
 assert.deepEqual(mapDiscovery(options(emptyProgress,'e2')).plaques,[true,true,true,...Array(13).fill(false)]);
 assert.deepEqual(mapDiscovery(options(emptyProgress,'e2')).paths,[true,true,...Array(13).fill(false)]);
 assert.ok(mapDiscovery(Array(16).fill(true)).paths.every(Boolean));
});
test('guest art is unchanged; no hidden plaque has a hotspot or mobile list entry',()=>{
 const ui=read('src/components/WorldScenes780.tsx'),art=read('src/components/ProgressiveWorldMapArt.web.tsx');
 assert.match(ui,/learnerStartGrade \? <ProgressiveWorldMapArt/);
 assert.match(ui,/: <Image key=\{map.key\} source=\{\{uri:responsiveWorldMapImageUrl\(map\)\}\}/);
 assert.match(ui,/if\(learnerStartGrade&&\(!available\[index\]\|\|!discoveryReady\)\)return null/);
 assert.match(ui,/mapKey=\{map.key\}/);
 assert.match(art,/if\(plaques.every\(Boolean\)&&paths.every\(Boolean\)\)/);
 assert.doesNotMatch(ui,/lockedWorldTarget/);
 assert.match(art,/plaques.forEach\(\(visible,i\)=>\{if\(visible\)/);
 assert.match(art,/paths.forEach\(\(visible,i\)=>\{if\(visible\)/);
 assert.match(art,/destination-in/);
 assert.match(art,/overlay\('route'\);overlay\('label'\)/);
 assert.doesNotMatch(art,/cloudTexture/);
 assert.match(art,/prefers-reduced-motion/);
 assert.match(art,/playSound\('clear'\)/);
 assert.match(art,/status==='ready'\?'block':'none'/);
});

test('clean map background preserves original terrain outside annotations',async()=>{
 const {restoreMapBackground}=await import('../src/domain/worldMapBackground.ts');
 const w=7,h=7,data=new Uint8ClampedArray(w*h*4),mask=new Uint8ClampedArray(data.length);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;data.set([100+x*4+y*3,160,190,255],i);}
 const original=new Uint8ClampedArray(data);
 for(let y=2;y<=4;y++)for(let x=2;x<=4;x++){const i=(y*w+x)*4;data.set([10,20,30,255],i);mask[i+3]=255;}
 restoreMapBackground(data,mask,w,h);
 for(let i=0;i<data.length;i++)assert.ok(Math.abs(data[i]-original[i])<=1);
});
