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
  assert.match(screen,/await selectLearnerPlayer\(player\.id\)/);
  assert.match(screen,/frame\.src=learnerTrialURL\(verified\.start_grade\)/);
  assert.match(screen,/if\(id!=='adventure'\)\{clearTimeout\(launchTimer\);activePlayer=null;byId\('adventure-frame'\)\.replaceChildren/);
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
  assert.match(app,/learnerStart && !learnerStageAvailable/);
  assert.match(app,/learnerStart && last && !round.checkpoint/);
});
