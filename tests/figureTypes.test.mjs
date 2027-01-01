import test from 'node:test';
import assert from 'node:assert/strict';
import { figureTypes } from '../scripts/figure-types.mjs';
import { FIGURE_TYPES } from '../server/figure-types.mjs';

test('the list of drawn figure types is the one the drafts give (node scripts/figure-types.mjs)', () => {
  assert.deepEqual(FIGURE_TYPES, figureTypes());
});
