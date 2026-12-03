import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mapDiscovery,mapPlaques,mapPaths,mapArtworkSize,cloudSamples} from '../src/domain/worldMapDiscovery.ts';
import {responsiveWorldMaps} from '../src/domain/responsiveWorldMap.ts';
import {learnerIslandAvailable} from '../src/domain/trialEntry.ts';
import {worldIslands} from '../src/domain/worldCatalog.ts';
import {emptyProgress} from '../src/domain/progress.ts';
import {finishWorldStage} from '../src/domain/worldProgress.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('discovery geometry matches original art and preserves the sixteen destinations',()=>{
 assert.equal(mapPlaques.length,16);assert.equal(mapPaths.length,15);
 for(const map of Object.values(responsiveWorldMaps)){assert.equal(map.width,mapArtworkSize.width);assert.equal(map.height,mapArtworkSize.height);}
 for(const [i,p] of mapPlaques.entries()){
  const [circle,line,grade]=p,spot=responsiveWorldMaps.pc.hotspots[i];
  const mid=(circle[0]+line[2])/2/mapArtworkSize.width;
  assert.ok(Math.abs(mid-spot.x)<.025,'plaque '+i);
  assert.ok(Math.abs((circle[1]+grade[1])/2/mapArtworkSize.height-spot.y)<.025,'plaque y '+i);
 }
 for(const [x,y,w,h] of cloudSamples)assert.ok(x>=0&&y>=0&&x+w<=mapArtworkSize.width&&y+h<=mapArtworkSize.height);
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
 assert.match(ui,/: <Image source=\{\{uri:responsiveWorldMapImageUrl\(map\)\}\}/);
 assert.match(ui,/if\(learnerStartGrade&&\(!available\[index\]\|\|!discoveryReady\)\)return null/);
 const mobile=read('src/components/MobileWorldAtlas.tsx');
 assert.match(ui,/progressive=\{Boolean\(learnerStartGrade\)\}/);
 assert.match(mobile,/if\(!visible\)return <View/);
 assert.match(mobile,/mobileAtlasVisibility\(available,progressive\)/);
 assert.doesNotMatch(ui,/lockedWorldTarget/);
 assert.match(art,/plaques.forEach\(\(visible,i\)=>\{if\(!visible\)/);
 assert.match(art,/paths.forEach\(\(visible,i\)=>\{if\(!visible\)/);
 assert.match(art,/destination-out/);
 assert.match(art,/prefers-reduced-motion/);
 assert.match(art,/playSound\('clear'\)/);
 assert.match(art,/status==='ready'\?'block':'none'/);
});
