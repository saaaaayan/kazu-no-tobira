import {worldIslands,type WorldGrade} from './worldCatalog.ts';
import {uiPreviewSampleKind,uiPreviewRound} from './uiPreviewRound.ts';

// A child's first experience is deliberately independent of full-map QA.
export function trialStageForGrade(grade: WorldGrade) {
  const canonical = worldIslands.find(g=>g.id===grade.id);
  if (!canonical || !/^(preschool|e[1-6]|j[1-3]|h[1-3])$/.test(canonical.id)) return undefined;
  return canonical.stages.find(stage=>stage.kind==='normal' && stage.order===0 && Boolean(uiPreviewSampleKind(stage)));
}
export const trialGradeOptions = worldIslands.filter(g=>/^(preschool|e[1-6]|j[1-3]|h[1-3])$/.test(g.id)).map(grade=>({
  grade,stage:trialStageForGrade(grade),
  label:grade.id==='preschool'?'しょうがっこうの まえ':(grade.id.startsWith('e')?'小':grade.id.startsWith('j')?'中':'高')+grade.id.slice(1),
}));

// This is deliberately recordless; a URL parameter never confers access rights.
// Production account build must explicitly opt in; the public sample is unchanged.
export function learnerTrialStart(search:string,enabled:boolean){
  if(!enabled)return undefined;
  const values=new URLSearchParams(search).getAll('learner_trial_grade');
  if(values.length!==1)return undefined;
  const option=trialGradeOptions.find(item=>item.grade.id===values[0]);
  if(!option)return undefined;
  const problems=option.stage?uiPreviewRound(option.stage):[];
  return {grade:option.grade,stage:problems.length===10?option.stage:undefined,problems:problems.length===10?problems:[]};
}

/** Invite-only sample progression: memory only, never a grant of paid access. */
export function learnerStageAvailable(progress: import('./progress.ts').Progress, startGrade: string, stage: import('./worldCatalog.ts').WorldStage): boolean {
  const start = worldIslands.findIndex(g=>g.id===startGrade);
  const index = worldIslands.findIndex(g=>g.id===stage.gradeId);
  if (start<0 || index<0 || !uiPreviewSampleKind(stage)) return false;
  if (progress.stages[stage.id]?.clearedAt) return true;
  if (index>start && !worldIslands[index-1].stages.slice(0,50).every(s=>Boolean(progress.stages[s.id]?.clearedAt))) return false;
  const island=worldIslands[index];
  if (stage.kind==='secret' && !island.stages.slice(0,60).every(s=>Boolean((progress.stages[s.id] as import('./worldProgress.ts').FullStageProgress|undefined)?.perfectAt))) return false;
  return stage.order===0 || Boolean(progress.stages[island.stages[stage.order-1]?.id]?.clearedAt);
}
