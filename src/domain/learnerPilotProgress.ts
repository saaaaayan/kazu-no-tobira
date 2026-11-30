import type { Progress } from './progress.ts';
import { worldIslands, type WorldStage } from './worldCatalog.ts';
import { uiPreviewSampleKind } from './uiPreviewRound.ts';
import type { Checkpoint } from './stageStructure.ts';

// The pilot uses only public sample questions. This is a UI progression rule,
// not a security boundary or durable learner record.
export function learnerPilotStageOpen(progress:Progress,stage:WorldStage):boolean {
  const grade=worldIslands.find(item=>item.id===stage.gradeId);
  if(!grade||stage.kind!=='normal'||!uiPreviewSampleKind(stage))return false;
  if(progress.stages[stage.id]?.clearedAt)return true;
  return stage.order===0 || grade.stages.slice(0,stage.order).every(s=>Boolean(progress.stages[s.id]?.clearedAt));
}
export function learnerPilotCheckpointOpen(progress:Progress,item:Checkpoint):boolean {
  return ['preschool','e1'].includes(item.after.gradeId) && item.number>=1 && item.number<=10 &&
    item.sourceStageIds.every(id=>Boolean(progress.stages[id]?.clearedAt));
}
