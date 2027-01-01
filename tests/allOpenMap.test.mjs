import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeLearnerProgress} from '../src/domain/learnerProgress.ts';
import {learnerStageAvailable,learnerIslandAvailable,learnerCheckpointAvailable,stageHasQuestions} from '../src/domain/trialEntry.ts';
import {worldIslands} from '../src/domain/worldCatalog.ts';
import {checkpointsFor} from '../src/domain/stageStructure.ts';

test('the map opens everything only when the server says so',()=>{
  const island=worldIslands.find(g=>g.id==='e2'),last=island.stages.filter(stageHasQuestions).at(-1);
  const closed=decodeLearnerProgress([]),open=decodeLearnerProgress([],true);
  assert.equal(closed.allOpen,undefined);
  assert.equal(decodeLearnerProgress([],'true').allOpen,undefined);
  assert.equal(learnerIslandAvailable(closed,'preschool','e2'),false);
  assert.equal(learnerStageAvailable(closed,'preschool',last),false);
  assert.equal(learnerIslandAvailable(open,'preschool','e2'),true);
  assert.equal(learnerStageAvailable(open,'preschool',last),true);
  const e1=worldIslands.find(g=>g.id==='e1');
  assert.equal(learnerCheckpointAvailable(closed,'e1',checkpointsFor(e1)[3]),false);
  assert.equal(learnerCheckpointAvailable(open,'e1',checkpointsFor(e1)[3]),true);
});
