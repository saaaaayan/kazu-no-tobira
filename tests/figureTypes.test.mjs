import test from 'node:test';
import assert from 'node:assert/strict';
import { figureTypes } from '../scripts/figure-types.mjs';
import { FIGURE_TYPES } from '../server/figure-types.mjs';
import { localDrafts } from '../scripts/drafts-dir.mjs';

// The drafts are private (C76). Without them (GitHub's builds), the tests that read them are skipped.
const drafts = localDrafts();
const skip = !drafts && 'no question drafts on this PC';

test('the list of drawn figure types is the one the drafts give (node scripts/figure-types.mjs)', { skip }, () => {
  assert.deepEqual(FIGURE_TYPES, figureTypes());
});
