import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { updateOf } from '../scripts/make-live-update.mjs';
import { newerThan, readUpdate } from '../src/domain/updateFeed.ts';

test('only an update signed with our key is read', async () => {
  const site = mkdtempSync(join(tmpdir(), 'kazu-update-'));
  writeFileSync(join(site, 'index.html'), '<p>x</p>');
  // Throwaway keys that live only for this test.
  const ours = generateKeyPairSync('ec', { namedCurve: 'P-256' }), other = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const publicKey = ours.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const signed = updateOf(site, '0.2.1', ours.privateKey);
  assert.equal((await readUpdate(signed, publicKey)).files[0][0], 'index.html');
  assert.equal(await readUpdate(updateOf(site, '0.2.1', other.privateKey), publicKey), undefined);
  assert.equal(await readUpdate({ ...signed, payload: signed.payload.replace('0.2.1', '9.9.9') }, publicKey), undefined);
});

test('only a newer version is taken', () => {
  assert.equal(newerThan('0.2.10', '0.2.9'), true);
  assert.equal(newerThan('0.2.9', '0.2.9'), false);
  assert.equal(newerThan('0.2.8', '0.2.9'), false);
});
