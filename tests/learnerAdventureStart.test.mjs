import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {learnerTrialStart,trialGradeOptions} from '../src/domain/trialEntry.ts';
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
  assert.match(screen,/if\(id!=='adventure'\)byId\('adventure-frame'\)\.replaceChildren/);
  assert.match(app,/const isolated = uiPreview \|\| Boolean\(review\)/);
  assert.match(app,/if \(isolated \|\| !progress \|\| testing/);
  assert.match(app,/const activity=useGuestActivity\(!review && !learnerStart/);
  assert.match(app,/let saved=isolated \? undefined/);
});

test('learner pilot starts at the real title and enforces progression without storing records',()=>{
  const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
  const app=read('src/FullAdventure.tsx');
  const map=read('src/components/WorldScenes780.tsx');
  assert.match(app,/useState<Screen>\('home'\)/);
  assert.match(app,/learnerStart && !learnerPilotStageOpen\(progress,stage\)/);
  assert.match(map,/learnerPilot \? learnerPilotStageOpen\(progress,stage\)/);
  assert.match(read('account/account.css'),/body\.playing #adventure-frame\{position:fixed;inset:0\}/);
});
