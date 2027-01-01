import {worldIslands,gradeDefinitions,stageCounts,type WorldGrade,type WorldStage} from './worldCatalog.ts';
import {uiPreviewSampleKind,uiPreviewRound} from './uiPreviewRound.ts';
import {checkpointsFor,type Checkpoint} from './stageStructure.ts';
import {hasDevDraftRound} from './devDrafts.ts';
import {hasStageBank} from './questionBank.ts';
import type {Progress} from './progress.ts';

export function checkpointPassed(progress:Progress,id:string):boolean{
  const result=progress.checkpoints?.[id];
  return Boolean(result&&result.total===10&&result.correct>=8);
}
function priorCheckpointsPassed(progress:Progress,grade:WorldGrade,order:number):boolean{
  // Only preschool and grade one have the tests so far; elsewhere the road cannot wait for one.
  if(!['preschool','e1'].includes(grade.id))return true;
  return checkpointsFor(grade).filter(c=>c.after.order<order).every(c=>checkpointPassed(progress,c.id));
}
export function learnerCheckpointAvailable(progress:Progress,startGrade:string,item:Checkpoint):boolean{
  const island=worldIslands.find(g=>g.id===item.after.gradeId);
  if(!island||!['preschool','e1'].includes(island.id)||!learnerIslandAvailable(progress,startGrade,island.id))return false;
  const canonical=checkpointsFor(island).find(c=>c.id===item.id);
  if(progress.allOpen)return Boolean(canonical);
  return Boolean(canonical&&island.stages.slice(0,canonical.after.order+1).every(s=>progress.stages[s.id]?.clearedAt)&&priorCheckpointsPassed(progress,island,canonical.after.order));
}

// A child's first experience is deliberately independent of full-map QA.
export function trialStageForGrade(grade: WorldGrade) {
  const canonical = worldIslands.find(g=>g.id===grade.id);
  if (!canonical || !/^(preschool|e[1-6]|j[1-3]|h[1-3])$/.test(canonical.id)) return undefined;
  const first=canonical.stages.find(stage=>stage.kind==='normal' && stage.order===0);
  if(!first)return undefined;
  if(hasDevDraftRound(first.gradeId,first.kind,first.order))return first;
  const definition=gradeDefinitions.find(item=>item.id===canonical.id);
  const stage:WorldStage=first.curriculum&&definition?{...first,curriculum:false,sampleOnly:true,
    title:'試しの 問題',subtitle:definition.units[0].title,goal:undefined,family:definition.units[0].family}:first;
  return uiPreviewSampleKind(stage)?stage:undefined;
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

/** An island with no questions yet says so instead of only showing closed places. */
export function islandHasQuestions(gradeId:string):boolean{
  return Boolean(worldIslands.find(g=>g.id===gradeId)?.stages.some(stageHasQuestions));
}

export function stageHasQuestions(stage:WorldStage):boolean{
  return Boolean(uiPreviewSampleKind(stage))||hasDevDraftRound(stage.gradeId,stage.kind,stage.order)||hasStageBank(stage.id);
}

/** School islands through the registered start grade are initially accessible; each island's stages still require sequential clears. */
export function learnerIslandAvailable(progress: import('./progress.ts').Progress, startGrade:string, gradeId:string):boolean{
  const start=worldIslands.findIndex(g=>g.id===startGrade);
  const index=worldIslands.findIndex(g=>g.id===gradeId);
  if(start<0||index<0||! /^(preschool|e[1-6]|j[1-3]|h[1-3])$/.test(startGrade) )return false;
  if(! /^(preschool|e[1-6]|j[1-3]|h[1-3])$/.test(gradeId)){
    // Only a fully seeded all-perfect record can reveal these QA maps. No new question or save authorization.
    return worldIslands.every(island=>island.stages.every(stage=>{
      const record=progress.stages[stage.id] as import('./worldProgress.ts').FullStageProgress|undefined;
      return Boolean(record?.clearedAt&&record.perfectAt&&record.bestCorrect===10&&record.bestTotal===10);
    })&&checkpointsFor(island).every(c=>progress.checkpoints?.[c.id]?.total===10&&progress.checkpoints[c.id]?.correct===10));
  }
  if(progress.allOpen||index<=start)return true;
  return worldIslands.slice(start,index).every(island=>island.stages.slice(0,stageCounts(island).normal).every(stage=>Boolean(progress.stages[stage.id]?.clearedAt))&&priorCheckpointsPassed(progress,island,stageCounts(island).normal));
}
export function learnerStageAvailable(progress: import('./progress.ts').Progress, startGrade: string, stage: import('./worldCatalog.ts').WorldStage): boolean {
  if(! /^(preschool|e[1-6]|j[1-3]|h[1-3])$/.test(stage.gradeId)||!learnerIslandAvailable(progress,startGrade,stage.gradeId)||!stageHasQuestions(stage))return false;
  const island=worldIslands.find(g=>g.id===stage.gradeId);
  if(!island||island.stages[stage.order]?.id!==stage.id)return false;
  if(progress.allOpen)return true;
  return priorCheckpointsPassed(progress,island,stage.order)&&island.stages.slice(0,Math.min(stage.order,stageCounts(island).main)).every(s=>Boolean(progress.stages[s.id]?.clearedAt));
}
