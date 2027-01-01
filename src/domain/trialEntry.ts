import {worldIslands,gradeDefinitions,stageCounts,type WorldGrade,type WorldStage} from './worldCatalog.ts';
import {uiPreviewSampleKind,uiPreviewRound} from './uiPreviewRound.ts';
import {checkpointsFor,type Checkpoint} from './stageStructure.ts';
import {hasDevDraftRound} from './devDrafts.ts';
import {CHECK_GRADES,EXAM_GRADES,checkWaived,passed,preparing,testGates} from './serverStages.ts';
import {hasStageBank} from './questionBank.ts';
import type {Progress} from './progress.ts';

// A check test, a midterm or a final: eight in ten, whatever its length was.
export function checkpointPassed(progress:Progress,id:string):boolean{
  const result=progress.checkpoints?.[id];
  return Boolean(result&&passed(result.correct,result.total));
}
const clearedIn=(progress:Progress)=>(id:string)=>Boolean(progress.stages[id as WorldStage['id']]?.clearedAt);
// What the midterm and final of an island still hold back (B03 §3).
export function examGates(progress:Progress,grade:WorldGrade){
  const ids=grade.stages.map(stage=>stage.id), normal=stageCounts(grade).normal;
  const played=clearedIn(progress);
  const wentOn=worldIslands.slice(worldIslands.findIndex(g=>g.id===grade.id)+1).some(g=>g.stages.some(s=>played(s.id)));
  const gates=testGates(grade.id,ids.slice(0,normal),ids.slice(normal),played,wentOn);
  const midterm=checkpointPassed(progress,gates.midterm), final=checkpointPassed(progress,gates.final);
  return {...gates,
    midtermOpen:!gates.needsMidterm||midterm,
    allOpen:!gates.needsExams||(midterm&&final)};
}
// Whether a midterm or final can be taken now.
export function learnerExamAvailable(progress:Progress,startGrade:string,grade:WorldGrade,kind:'midterm'|'final'):boolean{
  if(!EXAM_GRADES.includes(grade.id)||!learnerIslandAvailable(progress,startGrade,grade.id))return false;
  if(progress.allOpen)return true;
  const end=kind==='midterm'?25:50;
  return grade.stages.slice(0,end).every(s=>progress.stages[s.id]?.clearedAt)&&priorCheckpointsPassed(progress,grade,end)
    &&(kind==='midterm'||examGates(progress,grade).midtermOpen);
}
function priorCheckpointsPassed(progress:Progress,grade:WorldGrade,order:number):boolean{
  // Where an island has no check tests yet, the road cannot wait for one.
  if(!CHECK_GRADES.includes(grade.id))return true;
  const ids=grade.stages.map(stage=>stage.id), normal=stageCounts(grade).normal;
  const played=clearedIn(progress);
  const wentOn=worldIslands.slice(worldIslands.findIndex(g=>g.id===grade.id)+1).some(g=>g.stages.some(s=>played(s.id)));
  return checkpointsFor(grade).filter(c=>c.after.order<order).every(c=>checkpointPassed(progress,c.id)||
    checkWaived(grade.id,c.number,ids.slice(0,normal),ids.slice(normal),played,wentOn));
}
// A place still being made holds nobody back.
export function stageAwaited(stage:WorldStage):boolean{
  return !(stage.kind==='extra'&&preparing(stage.gradeId,'t',Number(stage.id.slice(stage.id.lastIndexOf('.')+2))));
}
export function learnerCheckpointAvailable(progress:Progress,startGrade:string,item:Checkpoint):boolean{
  const island=worldIslands.find(g=>g.id===item.after.gradeId);
  if(!island||!CHECK_GRADES.includes(island.id)||!learnerIslandAvailable(progress,startGrade,island.id))return false;
  const canonical=checkpointsFor(island).find(c=>c.id===item.id);
  if(progress.allOpen)return Boolean(canonical);
  return Boolean(canonical&&island.stages.slice(0,canonical.after.order+1).every(s=>progress.stages[s.id]?.clearedAt)&&priorCheckpointsPassed(progress,island,canonical.after.order)
    &&(canonical.after.order<25||examGates(progress,island).midtermOpen));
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
  return worldIslands.slice(start,index).every(island=>island.stages.slice(0,stageCounts(island).normal).every(stage=>Boolean(progress.stages[stage.id]?.clearedAt))&&priorCheckpointsPassed(progress,island,stageCounts(island).normal)&&examGates(progress,island).allOpen);
}
export function learnerStageAvailable(progress: import('./progress.ts').Progress, startGrade: string, stage: import('./worldCatalog.ts').WorldStage): boolean {
  if(! /^(preschool|e[1-6]|j[1-3]|h[1-3])$/.test(stage.gradeId)||!learnerIslandAvailable(progress,startGrade,stage.gradeId)||!stageHasQuestions(stage))return false;
  const island=worldIslands.find(g=>g.id===stage.gradeId);
  if(!island||island.stages[stage.order]?.id!==stage.id)return false;
  if(progress.allOpen)return true;
  const gates=examGates(progress,island);
  if(stage.order>=25&&!gates.midtermOpen)return false;
  if(stage.order>=stageCounts(island).normal&&!gates.allOpen)return false;
  return priorCheckpointsPassed(progress,island,stage.order)&&island.stages.slice(0,Math.min(stage.order,stageCounts(island).main)).filter(stageAwaited).every(s=>Boolean(progress.stages[s.id]?.clearedAt));
}
