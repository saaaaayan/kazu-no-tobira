import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { advanceLesson, answerLessonCheck, expectedLessonAnswer, lessonCheckStart, newLessonProgress, unitLessons } from '../src/domain/unitLessons.ts';
import { worldGrades } from '../src/domain/worldCatalog.ts';
import { stageLessonFor, stageLessons } from '../src/domain/stageLessons.ts';

const lessons = JSON.parse(readFileSync(new URL('../src/content/stageLessons.e1.json', import.meta.url), 'utf8'));

test('each sample stage lesson belongs to one stage and can be completed', () => {
  assert.deepEqual(lessons.map(lesson => lesson.linkedStageIds),
    Array.from({ length: 20 }, (_, i) => ['e1.n' + String(i + 1).padStart(2, '0')]));
  const first = worldGrades.find(grade => grade.id === 'e1').stages.slice(0, 20);
  assert.equal(stageLessons().length, 0);
  process.env.EXPO_PUBLIC_KAZU_STAGE_LESSONS = '1';
  assert.deepEqual(stageLessons().map(lesson => lesson.linkedStageIds), first.map(stage => [stage.id]));
  assert.equal(stageLessonFor(first[2].id)?.id, 'e1.stage-n03');
  delete process.env.EXPO_PUBLIC_KAZU_STAGE_LESSONS;
  for (const lesson of lessons) {
    assert.ok(!unitLessons.some(unit => unit.id === lesson.id));
    let record = newLessonProgress();
    for (let i = 0; i < lessonCheckStart(lesson); i++) record = advanceLesson(lesson, record);
    for (const check of lesson.checks) {
      const answer = expectedLessonAnswer(check);
      assert.ok(check.choices.includes(answer), lesson.id + ' ' + check.id);
      record = advanceLesson(lesson, answerLessonCheck(lesson, record, answer, '2026-12-31T00:00:00.000Z'));
    }
    assert.ok(record.completedAt, lesson.id);
  }
});
