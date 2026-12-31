import test from 'node:test';
import assert from 'node:assert/strict';
import { sharedRead } from '../server/shared-read.mjs';

test('a read asked again while running is shared, and the next one runs anew', async () => {
  let runs = 0;
  const read = sharedRead(async () => ++runs);
  assert.deepEqual(await Promise.all([read(), read()]), [1, 1]);
  assert.equal(await read(), 2);
});
