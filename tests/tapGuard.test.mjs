import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createTapGuard } from '../src/domain/tapGuard.ts';

test('a second tap just after the screen changed is ignored', () => {
  let time = 1000;
  const guard = createTapGuard(600, () => time);
  assert.equal(guard.blocks(), false);
  guard.mark();
  time += 599;
  assert.equal(guard.blocks(), true);
  time += 1;
  assert.equal(guard.blocks(), false);
});

test('every screen that swaps grading and next buttons uses the guard', () => {
  for (const file of ['FullAdventure', 'components/StudyPlanner', 'components/StudyWorkshop', 'components/UnitLearning']) {
    const source = readFileSync(new URL('../src/' + file + '.tsx', import.meta.url), 'utf8');
    assert.match(source, /tapGuard\.blocks\(\)/, file);
    assert.match(source, /tapGuard\.mark\(\)/, file);
  }
});

test('title buttons stay visible when their frame cannot be measured', () => {
  const source = readFileSync(new URL('../src/components/AdventureHome.tsx', import.meta.url), 'utf8');
  assert.match(source, /!drawn&&\(gold\?styles\.frameFallbackGold:styles\.frameFallback\)/);
});
