import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {templateIslands as worldIslands,worldIslands as currentIslands} from '../src/domain/worldCatalog.ts';
import {learnerStageAvailable} from '../src/domain/trialEntry.ts';
import {decodeLearnerProgress} from '../src/domain/learnerProgress.ts';
const source=readFileSync(new URL('../supabase/functions/learner-account/index.mjs',import.meta.url),'utf8');
const code=readFileSync(new URL('../server/learner-road.mjs',import.meta.url),'utf8').replace(/^export /gm,'')+source.slice(source.indexOf('function schoolYear'),source.indexOf('async function body(req)'));
const {learnerStageIds,learnerResultAllowed}=runInNewContext(code+';({learnerStageIds,learnerResultAllowed})');
const row=(stage_id,best_correct=8,perfect=false)=>({stage_id,best_correct,perfect,updated_at:'2026-12-01T00:00:00Z'});
test('server route matches canonical client order including relocated first grade landmarks',()=>{
 // Trial doors 11 to 20 join the map when the drafts are on; the templates hold ten.
 const road=id=>Array.from(learnerStageIds(id)).filter(stage=>stage.startsWith('preschool.')||!/\.x(1[1-9]|20)$/.test(stage));
 for(const island of worldIslands.slice(0,13))assert.deepEqual(road(island.id),island.stages.map(s=>s.id));
 // Every stage the server can record exists on the current map. Stages past
 // n50 and x10 have no questions yet; the server and DB must be widened first.
 for(const island of currentIslands.slice(0,13)){
  const ids=new Set(island.stages.map(s=>s.id));
  assert.ok(road(island.id).every(id=>ids.has(id)),island.id);
 }
});
test('server accepts earlier islands but rejects skipped stages, locked future grades and premature checkpoints',()=>{
 const [first,second,third]=learnerStageIds('e1');
 assert.equal(learnerResultAllowed('e1',first,[]),true);
 assert.equal(learnerResultAllowed('e1',second,[]),false);
 assert.equal(learnerResultAllowed('e1',second,[row(first,7)]),false);
 assert.equal(learnerResultAllowed('e1',second,[row(first,8)]),true);
 assert.equal(learnerResultAllowed('e1',third,[row(second,10)]),false);
 assert.equal(learnerResultAllowed('e1','preschool.n01',[]),true);
 assert.equal(learnerResultAllowed('e1','preschool.n02',[]),false);
 assert.equal(learnerResultAllowed('e1','e2.n01',[]),false);
 assert.equal(learnerResultAllowed('e1','e1.checkpoint1',[]),false);
 assert.equal(learnerResultAllowed('e1','e1.checkpoint1',learnerStageIds('e1').slice(0,5).map(id=>row(id))),true);
 assert.equal(learnerResultAllowed('e1','e2.n01',learnerStageIds('e1').slice(0,50).map(id=>row(id))),false);
 assert.equal(learnerResultAllowed('e1','e2.n01',[...learnerStageIds('e1').slice(0,50).map(id=>row(id)),...Array.from({length:10},(_,i)=>row('e1.checkpoint'+(i+1)))]),true);
 assert.equal(learnerResultAllowed('e1','e1.x01',learnerStageIds('e1').slice(0,50).map(id=>row(id))),false);
 assert.equal(learnerResultAllowed('e1','sage.n01',[]),false);
 const rows=[row(first)];
 for(const stage of worldIslands.find(g=>g.id==='e1').stages)assert.equal(learnerResultAllowed('e1',stage.id,rows),learnerStageAvailable(decodeLearnerProgress(rows),'e1',stage));
 assert.match(source,/learnerResultAllowed\(own.rows\[0\].start_grade,data.stage_id,seen,allOpen\)/);
 // Opening everything for one player skips the order, not which places can be recorded.
 assert.equal(learnerResultAllowed('e1','e3.n40',[],true),true);
 assert.equal(learnerResultAllowed('e1','preschool.s01',[],true),true);
 assert.equal(learnerResultAllowed('e1','e1.checkpoint1',[],true),true);
 for(const id of ['sage.n01','champion.n01','cosmos.n01','e2.checkpoint1','e1.s01','e3.x01'])assert.equal(learnerResultAllowed('e1',id,[],true),false,id);
});

test('school-level starting range and sequential clears agree on client and server',()=>{
 const initial=decodeLearnerProgress([]);
 for(const [i,start] of worldIslands.slice(0,13).entries()){
  for(const [j,island] of worldIslands.slice(0,13).entries()){
   const [first,second]=island.stages;
   assert.equal(learnerResultAllowed(start.id,first.id,[]),j<=i);
   assert.equal(learnerResultAllowed(start.id,second.id,[]),false);
   if(learnerStageAvailable(initial,start.id,first))assert.ok(j<=i);
   assert.equal(learnerStageAvailable(initial,start.id,second),false);
  }
 }
 const rows=Array.from(learnerStageIds('e2')).slice(0,50).map(id=>row(id));
 // Grade two has no checkpoint tests yet, so its stages alone open grade three.
 assert.equal(learnerResultAllowed('e2','e3.n01',rows.slice(0,49)),false);
 assert.equal(learnerResultAllowed('e2','e3.n01',rows),true);
 assert.equal(learnerResultAllowed('e2','e4.n01',rows),false);
 assert.equal(learnerResultAllowed('e2','e3.n01',Array.from(learnerStageIds('e1')).slice(0,50).map(id=>row(id))),false);
 assert.equal(learnerResultAllowed('e2','e1.n02',[]),false);
 assert.equal(learnerResultAllowed('e2','e1.n02',[row('e1.n01')]),false); // e1's canonical first stage is n04
 const first=learnerStageIds('e1')[0],second=learnerStageIds('e1')[1];
 assert.equal(learnerResultAllowed('e2',second,[row(first)]),true);
});

test('every five-stage boundary requires all prior checks and eight correct; old out-of-order clears never bypass',()=>{
 for(const grade of ['preschool','e1']){
   const island=worldIslands.find(g=>g.id===grade);
   const route=learnerStageIds(grade);
   const rows=[];
   for(let n=1;n<=10;n++){
     for(const id of route.slice((n-1)*5,n*5))rows.push(row(id));
     const id=grade+'.checkpoint'+n,next=island.stages[n*5];
     assert.equal(learnerResultAllowed(grade,id,rows),true);
     assert.equal(learnerResultAllowed(grade,next.id,rows),false);
     assert.equal(learnerResultAllowed(grade,next.id,[...rows,row(id,7),row(next.id,10,true)]),false);
     assert.equal(learnerStageAvailable(decodeLearnerProgress([...rows,row(id,7)]),grade,next),false);
     rows.push(row(id,8));
     // B03 §3: the midterm stands between the 25th place and the 26th.
     if(grade==='preschool'&&n===5){
       assert.equal(learnerStageAvailable(decodeLearnerProgress(rows),grade,next),false);
       rows.push(row(grade+'.midterm',8));
     }
     const available=learnerStageAvailable(decodeLearnerProgress(rows),grade,next);
     if(n<10)assert.equal(available,true);
     if(n<10||grade==='preschool')assert.equal(learnerResultAllowed(grade,next.id,rows),true);
   }
 }
});
