import lessons from '../content/stageLessons.e1.json' with { type: 'json' };
import { lessonMark } from './lessonReview.ts';
import type { UnitLesson } from './unitLessons.ts';
import { worldGrades, type StageId780 } from './worldCatalog.ts';

/** Sample of one study page per stage (owner's decision, 2026-12-31). Only the development build sets the
 * flag; it is shown beside the unit lessons so the two can be compared. Nothing about them is recorded. */
export function stageLessons(): readonly UnitLesson[] {
  return process.env.EXPO_PUBLIC_KAZU_STAGE_LESSONS === '1' ? sample : [];
}

// The sample names stages as the drafts number them (e1.n01 is the island's first adventure stage),
// which is not the game's stage ID.
function gameStageId(draftId: string): StageId780 {
  const [, grade, number] = /^(\w+)\.n(\d+)$/.exec(draftId)!;
  return worldGrades.find(item => item.id === grade)!.stages[Number(number) - 1].id;
}
const sample = (lessons as unknown as UnitLesson[]).map(lesson =>
  ({ ...lesson, linkedStageIds: lesson.linkedStageIds.map(gameStageId) }));

/** The mark of each page, worked out from the text as it is written. */
export const stageLessonMarks = () => Object.fromEntries((lessons as unknown as UnitLesson[]).map(lesson => [lesson.id, lessonMark(lesson)]));

export const stageLessonFor = (stageId: string) =>
  stageLessons().find(lesson => lesson.linkedStageIds.some(linked => linked === stageId));
