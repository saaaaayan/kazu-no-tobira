import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {learnerTrialStart,trialGradeOptions,learnerStageAvailable} from '../src/domain/trialEntry.ts';
test('learner launch only uses the selected canonical school grade and approved sample',()=>{
  assert.equal(learnerTrialStart('?learner_trial_grade=e1',false),undefined);
  assert.equal(learnerTrialStart('?learner_trial_grade=sage',true),undefined);
  assert.equal(learnerTrialStart('?learner_trial_grade=e1&learner_trial_grade=h1',true),undefined);
  for(const {grade} of trialGradeOptions){
    const start=learnerTrialStart('?learner_trial_grade='+grade.id,true);
    assert.equal(start.grade.id,grade.id);
    if(start.stage){
      assert.equal(start.stage.gradeId,grade.id);
      assert.equal(start.stage.order,0);
      assert.equal(start.problems.length,10);
    }else assert.deepEqual(start.problems,[]);
  }
  assert.equal(learnerTrialStart('?learner_trial_grade=e1',true).problems.length,10);
});
test('account launch contains no credentials and the game is recordless',()=>{
  const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
  const screen=read('account/screen.mjs');
  const app=read('src/FullAdventure.tsx');
  assert.match(screen,/await selectLearnerPlayer\(player\.id,pin\)/);
  assert.match(screen,/frame\.src=learnerTrialURL\(verified\.start_grade\)/);
  assert.match(screen,/if\(id!=='adventure'&&!overlay\)\{clearTimeout\(launchTimer\);activePlayer=null;adventureReady=false;byId\('adventure-frame'\)\.replaceChildren/);
  assert.match(app,/const isolated = uiPreview \|\| Boolean\(review\)/);
  assert.match(app,/if \(isolated \|\| !progress \|\| testing/);
  assert.match(app,/const activity=useGuestActivity\(!review && !learnerStart/);
  assert.match(app,/let saved=isolated \? undefined/);
});

test('signed-in sample opens on title and unlocks only after a clear',async()=>{
  const {emptyProgress}=await import('../src/domain/progress.ts');
  const {finishWorldStage}=await import('../src/domain/worldProgress.ts');
  const {worldIslands}=await import('../src/domain/worldCatalog.ts');
  const grade=worldIslands.find(g=>g.id==='e1');
  const [first,second,third]=grade.stages;
  assert.equal(learnerStageAvailable(emptyProgress,'e1',first),true);
  assert.equal(learnerStageAvailable(emptyProgress,'e1',second),false);
  assert.equal(learnerStageAvailable(emptyProgress,'e1',worldIslands.find(g=>g.id==='e2').stages[0]),false);
  const failed=finishWorldStage(emptyProgress,first,7,false,'2026-12-01T00:00:00Z');
  assert.equal(learnerStageAvailable(failed,'e1',second),false);
  const cleared=finishWorldStage(emptyProgress,first,8,false,'2026-12-01T00:00:00Z');
  assert.equal(learnerStageAvailable(cleared,'e1',first),true);
  assert.equal(learnerStageAvailable(cleared,'e1',second),true);
  assert.equal(learnerStageAvailable(cleared,'e1',third),false);
  const app=readFileSync(new URL('../src/FullAdventure.tsx',import.meta.url),'utf8');
  assert.match(app,/useState<Screen>\('home'\)/);
  assert.match(app,/from && !learnerStageAvailable/);
  assert.match(app,/learnerStart && last && !round.checkpoint/);
});

test('new player can open earlier islands but cannot open later islands or jump over uncleared stages',async()=>{
  const {emptyProgress}=await import('../src/domain/progress.ts');
  const {finishWorldStage}=await import('../src/domain/worldProgress.ts');
  const {worldIslands}=await import('../src/domain/worldCatalog.ts');
  const {learnerIslandAvailable}=await import('../src/domain/trialEntry.ts');
  const firstGrade=worldIslands.find(g=>g.id==='e1'),[first,second,third]=firstGrade.stages;
  for(const island of worldIslands)assert.equal(learnerIslandAvailable(emptyProgress,'e1',island.id),['preschool','e1'].includes(island.id));
  assert.deepEqual(firstGrade.stages.filter(s=>learnerStageAvailable(emptyProgress,'e1',s)).map(s=>s.id),[first.id]);
  const at='2026-12-01T00:00:00Z';
  const failed=finishWorldStage(emptyProgress,first,7,false,at);
  assert.equal(learnerStageAvailable(failed,'e1',second),false);
  const passed=finishWorldStage(emptyProgress,first,8,false,at);
  assert.equal(learnerStageAvailable(passed,'e1',second),true);
  assert.equal(learnerStageAvailable(passed,'e1',third),false);
  const skipped=finishWorldStage(emptyProgress,second,10,false,at);
  assert.equal(learnerStageAvailable(skipped,'e1',second),false);
  assert.equal(learnerStageAvailable(skipped,'e1',third),false);
  const all=firstGrade.stages.slice(0,50).reduce((p,s)=>finishWorldStage(p,s,8,false,at),emptyProgress);
  assert.equal(learnerIslandAvailable(all,'e1','e2'),false);
  const allPassed={...all,checkpoints:Object.fromEntries(Array.from({length:10},(_,i)=>['e1.checkpoint'+(i+1),{correct:8,total:10,completedAt:at}]))};
  assert.equal(learnerIslandAvailable(allPassed,'e1','e2'),false);
  const examined={...allPassed,checkpoints:{...allPassed.checkpoints,'e1.midterm':{correct:16,total:20,completedAt:at},'e1.final':{correct:24,total:30,completedAt:at}}};
  assert.equal(learnerIslandAvailable(examined,'e1','e2'),true);
  assert.equal(learnerIslandAvailable(all,'e1','e3'),false);
  const app=readFileSync(new URL('../src/FullAdventure.tsx',import.meta.url),'utf8');
  const map=readFileSync(new URL('../src/components/WorldScenes780.tsx',import.meta.url),'utf8');
  assert.match(app,/mapStart && !learnerIslandAvailable\(progress,mapStart,next.id\)/);
  assert.match(app,/preview=\{uiPreview\} learnerStartGrade=\{mapStart\}/);
  assert.match(map,/disabled=\{Boolean\(learnerStartGrade\)&&!available\[index\]\}/);
  assert.match(map,/disabled=\{Boolean\(learnerStartGrade\)&&!learnerReady\(stage\)\}/);
});
test('account launch checks actual release and does not fall back to unrestricted guest when embedded',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const screen=read('account/screen.mjs'),app=read('src/FullAdventure.tsx'),modal=read('src/domain/learnerAccountDialog.ts');
 assert.match(screen,/fetch\('\/version\.json\?learner_refresh='/);
 assert.match(screen,/learner_release='\+manifest.version/);
 assert.match(screen,/launchTimer=setTimeout\(recover,35000\)/);
 assert.match(screen,/message.action==='ready'/);
 assert.match(app,/invalidLearnerFrame \|\| \(isolated && !accountProgress\)/);
 assert.match(app,/action:loadError\?'error':'ready'/);
 assert.match(modal,/fetch\('\/version\.json\?account_refresh='/);
 assert.match(modal,/loadTimer=setTimeout\(failure,25000\)/);
 assert.match(read('account/index.html'),/connect-src 'self' https:/);
});

test('e2 enrollment initially opens preschool, e1, e2; e3 needs the e2 road and its tests',async()=>{
 const {emptyProgress}=await import('../src/domain/progress.ts');
 const {finishWorldStage}=await import('../src/domain/worldProgress.ts');
 const {worldIslands}=await import('../src/domain/worldCatalog.ts');
 const {learnerIslandAvailable}=await import('../src/domain/trialEntry.ts');
 const by=id=>worldIslands.find(g=>g.id===id);
 assert.deepEqual(worldIslands.filter(g=>learnerIslandAvailable(emptyProgress,'e2',g.id)).map(g=>g.id),['preschool','e1','e2']);
 for(const id of ['preschool','e1','e2']){
   const [first,second]=by(id).stages;
   assert.equal(learnerStageAvailable(emptyProgress,'e2',first),Boolean((await import('../src/domain/uiPreviewRound.ts')).uiPreviewSampleKind(first)));
   assert.equal(learnerStageAvailable(emptyProgress,'e2',second),false);
 }
 const clear=id=>by(id).stages.slice(0,50).reduce((p,s)=>finishWorldStage(p,s,8,false,'2026-12-01T00:00:00Z'),emptyProgress);
 assert.equal(learnerIslandAvailable(clear('e1'),'e2','e3'),false);
 // The last check test and the midterm and final still stand; earlier ones were passed by.
 assert.equal(learnerIslandAvailable(clear('e2'),'e2','e3'),false);
 const tested={...clear('e2'),checkpoints:Object.fromEntries(['checkpoint10','midterm','final'].map(id=>['e2.'+id,{correct:8,total:10,completedAt:'2026-12-01T00:00:00Z'}]))};
 assert.equal(learnerIslandAvailable(tested,'e2','e3'),true);
 assert.equal(learnerIslandAvailable(tested,'e2','e4'),false);
});

test('full seeded completion reveals extension maps but not extension questions',async()=>{
 const {worldIslands}=await import('../src/domain/worldCatalog.ts');
 const {checkpointsFor}=await import('../src/domain/stageStructure.ts');
 const {decodeLearnerProgress}=await import('../src/domain/learnerProgress.ts');
 const {learnerIslandAvailable}=await import('../src/domain/trialEntry.ts');
 const rows=worldIslands.flatMap(g=>[...g.stages.map(s=>s.id),...checkpointsFor(g).map(c=>c.id)]).map(stage_id=>({stage_id,best_correct:10,perfect:true,updated_at:'2026-12-04T00:00:00Z'}));
 assert.equal(rows.length,1550);
 const full=decodeLearnerProgress(rows);
 assert.ok(worldIslands.every(g=>learnerIslandAvailable(full,'e1',g.id)));
 const incomplete=decodeLearnerProgress(rows.slice(0,-1));
 for(const g of worldIslands.slice(13)){
  assert.equal(learnerIslandAvailable(incomplete,'e1',g.id),false);
  assert.equal(learnerStageAvailable(full,'e1',g.stages[0]),false);
 }
});
