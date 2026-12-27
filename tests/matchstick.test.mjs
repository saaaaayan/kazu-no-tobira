import test from 'node:test';
import assert from 'node:assert/strict';
import { isMatchstickSolution, oneMoveSolutions } from '../src/domain/matchstick.ts';

test('every one-stick solution of the sample puzzles is accepted', () => {
  assert.deepEqual(oneMoveSolutions('1+7=0'), ['7-7=0']);
  assert.deepEqual(oneMoveSolutions('6+4=4'), ['0+4=4', '8-4=4']);
  for (const answer of ['0+4=4', '8-4=4']) assert.equal(isMatchstickSolution({ equation: '6+4=4', moves: 1 }, answer), true);
});

test('a true equation that needs more than the allowed move is wrong', () => {
  const puzzle = { equation: '1+7=0', moves: 1 };
  for (const answer of ['1+1=2', '7-7=1', '?', '', '1+7=0']) assert.equal(isMatchstickSolution(puzzle, answer), false);
});
