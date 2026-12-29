import assert from 'node:assert/strict';
import test from 'node:test';
import {worldGrades,stageCounts} from '../src/domain/worldCatalog.ts';
import {gradeCurricula} from '../src/domain/curriculumStages.ts';
import {uiPreviewRound} from '../src/domain/uiPreviewRound.ts';
import {trialStageForGrade,trialGradeOptions} from '../src/domain/trialEntry.ts';
import {checkpointsFor} from '../src/domain/stageStructure.ts';
import {sharedIslandStageMapInfo} from '../src/domain/sharedIslandStageMapInfo.ts';

const curriculumGrades=worldGrades.filter(grade=>gradeCurricula[grade.id]);

test('grade three to high school three show the approved curriculum stages',()=>{
  assert.deepEqual(curriculumGrades.map(g=>g.id),['e3','e4','e5','e6','j1','j2','j3','h1','h2','h3']);
  for(const grade of curriculumGrades){
    const counts=stageCounts(grade),high=grade.id.startsWith('h');
    assert.deepEqual([counts.normal,counts.extra,counts.secret],high?[100,40,5]:[50,20,5],grade.id);
    assert.equal(checkpointsFor(grade).length,counts.normal/5,grade.id);
    assert.equal(new Set(grade.stages.map(s=>s.id)).size,grade.stages.length,grade.id);
    for(const stage of grade.stages){
      assert.ok(grade.units[stage.unitIndex],stage.id);
      assert.ok(sharedIslandStageMapInfo(grade,stage).title.length>0,stage.id);
      // No questions have been made for these stages yet.
      assert.deepEqual(uiPreviewRound(stage),[],stage.id);
    }
  }
  assert.equal(curriculumGrades[0].stages[0].title,'万の くらい');
});

test('the first trial of each grade still has ten questions and is marked as not recorded',()=>{
  for(const {grade} of trialGradeOptions){
    const stage=trialStageForGrade(grade);
    if(!gradeCurricula[grade.id])continue;
    assert.equal(stage.sampleOnly,true,grade.id);
    assert.equal(uiPreviewRound(stage).length,10,grade.id);
  }
});
