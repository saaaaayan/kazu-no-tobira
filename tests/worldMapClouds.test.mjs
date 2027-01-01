import assert from 'node:assert/strict';
import test from 'node:test';
import {cloudBoxes,cloudFreeBoxes,cloudFreeIslands,cloudPuffs} from '../src/domain/worldMapClouds.ts';
import {responsiveWorldMapGeometry} from '../src/domain/responsiveWorldMap.ts';
import {learnerIslandAvailable} from '../src/domain/trialEntry.ts';
import {worldIslands,stageCounts} from '../src/domain/worldCatalog.ts';
import {checkpointsFor} from '../src/domain/stageStructure.ts';

for(const key of ['pc','mobile']){
 const {plaques,referenceWidth:W,referenceHeight:H}=responsiveWorldMapGeometry[key];
 test(key+': every island box holds its nameplate and stays on the map',()=>{
  assert.equal(cloudBoxes[key].length,16);
  cloudBoxes[key].forEach(([x0,y0,x1,y1],i)=>{
   const [a,b,c,d]=plaques[i];
   assert.ok(x0<=a&&y0<=b&&x1>=c&&y1>=d,`island ${i+1} nameplate`);
   assert.ok(x0>=0&&y0>=0&&x1<=W&&y1<=H,`island ${i+1} on map`);
  });
  for(const [x0,y0,x1,y1] of cloudFreeBoxes[key])assert.ok(x0>=0&&y0>=0&&x1<=W&&y1<=H);
 });
 test(key+': hidden island art has no gap between cloud cores',()=>{
  const revealed=Array(16).fill(true);revealed[4]=false;
  const puffs=cloudPuffs(key,revealed),[x0,y0,x1,y1]=cloudBoxes[key][4];
  for(let x=x0;x<=x1;x+=3)for(let y=y0;y<=y1;y+=3)
   assert.ok(puffs.some(p=>Math.hypot(p.x-x,p.y-y)<=p.r*.65),`${x},${y}`);
  assert.equal(cloudPuffs(key,Array(16).fill(true)).length,0);
 });
}
test('clouds only for a player with a start grade, and never when everything is open',()=>{
 const available=Array.from({length:16},(_,i)=>i<2);
 assert.deepEqual(cloudFreeIslands(available,true,false),available);
 assert.ok(cloudFreeIslands(available,true,true).every(Boolean));
 assert.ok(cloudFreeIslands(available,false,false).every(Boolean));
});
test('clouds lift as islands open, and everything open shows no clouds',()=>{
 const revealed=(progress,start)=>cloudFreeIslands(worldIslands.map(g=>learnerIslandAvailable(progress,start,g.id)),true,Boolean(progress.allOpen));
 const e1=worldIslands.findIndex(g=>g.id==='e1');
 const fresh={stages:{}};
 assert.deepEqual(revealed(fresh,'e1').slice(e1,e1+3),[true,false,false]);
 const island=worldIslands[e1];
 const cleared={stages:Object.fromEntries(island.stages.slice(0,stageCounts(island).normal).map(s=>[s.id,{clearedAt:'2027-01-01'}])),
  checkpoints:Object.fromEntries([...checkpointsFor(island).map(c=>c.id),island.id+'.midterm',island.id+'.final'].map(id=>[id,{total:10,correct:10}]))};
 assert.deepEqual(revealed(cleared,'e1').slice(e1,e1+3),[true,true,false]);
 assert.equal(cloudPuffs('pc',revealed(cleared,'e1')).length<cloudPuffs('pc',revealed(fresh,'e1')).length,true);
 assert.ok(revealed({stages:{},allOpen:true},'preschool').every(Boolean));
});
