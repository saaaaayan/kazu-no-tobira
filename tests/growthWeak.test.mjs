// The growth path, first part (C72). The SQL itself is run against PostgreSQL by hand before a
// release; these keep the parts that need no database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkQuestions, checkSchedule, dailyCounts, dailyRounds, openRoadStages, shareOut, unitState, growthRoundSize, similarQuestions, weakUnits } from '../server/growth.mjs';

const row = (question_id, unit_id, grade_id, unit_position, stage_id = 'toc.e1.n01') =>
  ({ question_id, unit_id, unit_name: unit_id, grade_id, unit_position, stage_id });

test('the list is grouped by unit, in school order, without any stage id', () => {
  const units = weakUnits([row('a', 'e2.u01', 'e2', 1), row('b', 'e1.u02', 'e1', 2), row('c', 'e1.u02', 'e1', 2)]);
  assert.deepEqual(units, [{ unit: 'e1.u02', name: 'e1.u02', grade: 'e1', count: 2 }, { unit: 'e2.u01', name: 'e2.u01', grade: 'e2', count: 1 }]);
});

test('similar questions share the pattern, never repeat, and go round the missed ones', () => {
  const question = (id, pattern) => ({ question: { id, pattern }, versionId: id });
  const missed = [{ row: row('m1', 'e1.u01', 'e1', 1), question: { id: 'm1', pattern: 'p' } },
    { row: row('m2', 'e1.u01', 'e1', 1), question: { id: 'm2', pattern: 'q' } }];
  const banks = new Map([['toc.e1.n01', [question('m1', 'p'), question('a', 'p'), question('b', 'p'), question('c', 'q'), question('d', 'x'), question('e')]]]);
  const picked = similarQuestions(missed, banks, 8);
  assert.deepEqual(picked.map(item => item.question.id).sort(), ['a', 'b', 'c']);
  assert.equal(picked.find(item => item.question.id === 'c').weak, 'm2');
  assert.equal(similarQuestions(missed, banks, 1).length, 1);
  assert.equal(growthRoundSize('preschool'), 5);
  assert.equal(growthRoundSize('e1'), 10);
});

test('the records are written only by functions, and finishing a round enters it', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20270103300000_growth_weak.sql', import.meta.url), 'utf8');
  for (const table of ['weak_items', 'weak_events', 'question_stats']) {
    assert.match(sql, new RegExp('alter table learning\\.' + table + ' enable row level security'));
    assert.doesNotMatch(sql, new RegExp('grant[^;]*on learning\\.' + table));
  }
  const play = readFileSync(new URL('../server/play.mjs', import.meta.url), 'utf8');
  assert.equal(play.match(/await reflect\(client, attempt\)/g).length, 2);
});

test('a registered player is offered the growth path', () => {
  const screen = readFileSync(new URL('../src/FullAdventure.tsx', import.meta.url), 'utf8');
  const open = screen.match(/const growthOpen = Boolean\(([^\n]*)\);/)[1];
  assert.match(open, /accountProgress/);
  // The registered player's frame plays with playMode 'test'.
  assert.doesNotMatch(open, /testing/);
});

test('checks are counted by Japan day, and use a question the player has not been given', () => {
  assert.deepEqual(checkSchedule([{ days_left: -2 }, { days_left: 0 }, { days_left: 3 }, { days_left: 1 }, { days_left: 1 }]),
    { due: 2, next: { days: 1, count: 2 } });
  assert.deepEqual(checkSchedule([]), { due: 0, next: null });
  const question = id => ({ question: { id, pattern: 'p' }, versionId: id });
  const due = [{ row: row('m1', 'e1.u01', 'e1', 1), question: { id: 'm1', pattern: 'p' } },
    { row: row('m2', 'e1.u01', 'e1', 1), question: { id: 'm2', pattern: 'p' } }];
  const banks = new Map([['toc.e1.n01', [question('m1'), question('m2'), question('seen'), question('fresh')]]]);
  const picked = checkQuestions(due, banks, ['seen']);
  assert.deepEqual(picked.map(item => [item.question.id, item.weak, item.purpose]), [['fresh', 'm1', 'retention'], ['m2', 'm2', 'retention']]);
});

test("today's study shares a round as designed and fills what is missing", () => {
  const list = (kind, n) => Array.from({ length: n }, (_, i) => ({ id: kind + i }));
  const pools = { weak: list('w', 20), retention: list('r', 20), strong: list('s', 20), new: list('n', 20), basic: list('b', 20) };
  assert.deepEqual(dailyCounts(shareOut(pools, 10)), { weak: 4, retention: 2, strong: 2, new: 1, basic: 1 });
  assert.deepEqual(dailyCounts(shareOut(pools, 5)), { weak: 2, retention: 1, strong: 1, new: 1, basic: 0 });
  // A new player has nothing missed, due or strong: basics first, then new ones.
  const newcomer = { weak: [], retention: [], strong: [], new: list('n', 3), basic: list('b', 3) };
  assert.deepEqual(dailyCounts(shareOut(newcomer, 10)), { weak: 0, retention: 0, strong: 0, new: 3, basic: 3 });
  assert.equal(new Set(shareOut({ ...pools, basic: pools.weak }, 10).map(item => item.id)).size, 10);
  assert.deepEqual([5, 15, 30, 60].map(minutes => [dailyRounds(minutes, Math.min(10, minutes === 5 ? 5 : 10)), dailyRounds(minutes, 5)]),
    [[1, 1], [1, 2], [2, 4], [4, 8]]);
});

test('only open road stages are used, and a unit is strong by its latest results', () => {
  const stages = openRoadStages('e1', [], false);
  assert.ok(stages.includes('toc.e1.n01'));
  assert.ok(!stages.includes('toc.e1.n20') && !stages.includes('toc.e2.n01'));
  assert.ok(openRoadStages('e1', [], true).includes('toc.e2.n50'));
  const history = (unit_id, results) => results.map(right_last => ({ unit_id, right_last, source_stage_id: 'toc.e1.n01', answered_at: '2027-01-02' }));
  const units = unitState([...history('a', [true, true, true, true, false]), ...history('b', [true, true, true, true]),
    ...history('c', [true, true, true, false, false])]);
  assert.deepEqual(['a', 'b', 'c'].map(id => units.get(id).strong), [true, false, false]);
});

test('eight teachers differ only in words and picture', async () => {
  const { teachers, teacherIds, teacherSpeech } = await import('../src/domain/teachers.ts');
  assert.deepEqual(teachers.map(teacher => teacher.id), [...teacherIds]);
  assert.equal(teachers.length, 8);
  for (const teacher of teachers) {
    assert.ok(teacher.lines.ready.length > 5 && teacher.lines.correct.length > 5 && teacher.lines.incorrect.length > 5);
    // No line gives an answer away.
    assert.doesNotMatch(Object.values(teacher.lines).flat().join(''), /[0-9０-９]/);
    assert.ok(teacher.lines.correct.includes(teacherSpeech(teacher, 'correct', 13)));
  }
  // The way questions are chosen never reads the teacher.
  const server = readFileSync(new URL('../server/growth.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(server.slice(server.indexOf('async function dailyPick'), server.indexOf('export async function growth(')), /teacher/);
});
