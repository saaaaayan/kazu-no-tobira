import test from 'node:test';
import assert from 'node:assert/strict';
import { difficultyLabel } from '../src/domain/difficultyLabel.ts';

test('every one of the six difficulty levels has a word', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(difficultyLabel),
    ['● きほん', '● きほん', '● ひょうじゅん', '★ おうよう', '★ おうよう', '★ おうよう']);
});
