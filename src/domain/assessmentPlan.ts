import { worldIslands, stageCounts } from './worldCatalog.ts';

export type Assessment = {
  kind: 'checkpoint' | 'final';
  sourceStageIds: readonly string[];
};

const sageTopics = [
  'algebra', 'numberTheory', 'probability', 'sequences', 'proof',
  'functions', 'calculus', 'geometry', 'vectors', 'complexLoci',
] as const;

function assessmentStages(ids: readonly string[], normal: number, main: number) {
  return ids.map((id, index) => {
    const number = index + 1;
    let assessment: Assessment | undefined;
    if (number === normal) {
      assessment = { kind: 'final', sourceStageIds: ids.slice(0, normal).filter((_, i) => (i + 1) % 5 !== 0) };
    } else if (number < normal && number % 5 === 0) {
      assessment = { kind: 'checkpoint', sourceStageIds: ids.slice(index - 4, index) };
    }
    const track = number <= normal ? 'normal' : number <= main ? 'extra' : 'secret';
    return { id, number, track, assessment, bankSize: 100, roundSize: 10 } as const;
  });
}

export const assessmentIslands = worldIslands.map(grade => ({
  id: grade.id,
  name: grade.island,
  stages: assessmentStages(grade.stages.map(stage => stage.id), stageCounts(grade).normal, stageCounts(grade).main),
  ...(grade.id === 'sage' ? { topics: sageTopics } : {}),
}));
