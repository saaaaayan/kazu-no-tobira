import test from 'node:test';
import assert from 'node:assert/strict';
import { isEqualLineSums, judgedByLines } from '../src/domain/lineSums.ts';
import { drawProposed } from '../scripts/dev-draft-figures.mjs';

const diagram = { kind: 'proposed', proposedKind: 'magicTriangle', cards: [1, 2, 3, 4, 5, 6], judge: 'equalLineSums', lines: [[0, 1, 2], [2, 3, 4], [4, 5, 0]] };

test('any placing with equal sides is right', () => {
  const puzzle = judgedByLines(drawProposed(diagram));
  assert.ok(puzzle);
  for (const answer of ['4,3,5,1,6,2', '1,6,2,4,3,5']) assert.equal(isEqualLineSums(puzzle, answer), true, answer);
  for (const answer of ['1,2,3,4,5,6', '4,3,5,1,6', '4,3,5,1,6,6', '', '12']) assert.equal(isEqualLineSums(puzzle, answer), false, answer);
});
