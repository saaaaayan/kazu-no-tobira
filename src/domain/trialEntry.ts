import {worldIslands,type WorldGrade} from './worldCatalog.ts';
import {uiPreviewSampleKind} from './uiPreviewRound.ts';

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
