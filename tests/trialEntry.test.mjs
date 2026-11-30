import assert from 'node:assert/strict';
import test from 'node:test';
import {trialGradeOptions,trialStageForGrade} from '../src/domain/trialEntry.ts';
import {worldIslands} from '../src/domain/worldCatalog.ts';
import {uiPreviewRound} from '../src/domain/uiPreviewRound.ts';
test('trial only selects the first ordinary sample in each school grade',()=>{
  assert.equal(trialGradeOptions.length,13);
  for(const {grade,stage} of trialGradeOptions){
    if(!stage)continue;
    assert.equal(stage.gradeId,grade.id);
    assert.equal(stage.kind,'normal');
    assert.equal(stage.order,0);
    assert.equal(uiPreviewRound(stage).length,10);
  }
  assert.ok(trialGradeOptions.find(g=>g.grade.id==='preschool')?.stage);
  assert.ok(trialGradeOptions.find(g=>g.grade.id==='e1')?.stage);
  for(const grade of worldIslands.filter(g=>!trialGradeOptions.some(t=>t.grade.id===g.id))) assert.equal(trialStageForGrade(grade),undefined);
});
