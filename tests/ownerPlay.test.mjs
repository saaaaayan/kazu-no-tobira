// "Played and moved on" counts as the owner's check, on a registered device of the development site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createOwnerDevices, ownerPlayOn, recordOwnerPlay } from '../server/owner-play.mjs';
import { PREFIX, withPlays } from '../server/owner-check.mjs';
import { newOwnerKey, ownerKeyStorage, ownerPlayFields } from '../src/domain/ownerDevice.ts';
import { guestDeviceKeys, guestDeviceKeyPrefixes } from '../src/domain/freshStart.ts';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const key = 'k'.repeat(43);
const row = { id: 'a', review: 'r', screen: 's' };
const play = { id: 'a', review: 'r', screen: 's', device: 'phone', at: '2027-01-02T03:00:00.000Z', reported: false };
const press = (result, at) => ({ label: PREFIX + 'x', items: [], sample: [{ id: 'a', review: 'r', screen: 's', device: 'phone', result, at }] });

test('a play makes that question and device OK, and nothing else', () => {
  assert.deepEqual(withPlays([row], [], {}, [play]), { states: { a: { phone: 'ok', pc: 'none' } }, played: { a: ['phone'] } });
});

test('a changed version, and a press on the check screen, come before a play', () => {
  assert.deepEqual(withPlays([{ ...row, screen: 'new' }], [], {}, [play]), { states: {}, played: {} });
  const states = { a: { phone: 'fix', pc: 'none' } };
  assert.deepEqual(withPlays([row], [press('fix', '2027-01-01T00:00:00.000Z')], states, [play]), { states, played: {} });
  // Taken back after the play: stays open. Played again after that: OK again.
  assert.deepEqual(withPlays([row], [press('none', '2027-01-02T04:00:00.000Z')], {}, [play]).played, {});
  assert.deepEqual(withPlays([row], [press('none', '2027-01-02T02:00:00.000Z')], {}, [play]).played, { a: ['phone'] });
});

test('an unfinished report of the same version turns the play into a send-back', () => {
  assert.equal(withPlays([row], [], {}, [{ ...play, reported: true }]).states.a.phone, 'fix');
  assert.match(read('server/owner-check.mjs'), /r\.state not in \('fixed', 'wontfix'\)/);
});

test('only the development site registers a device or records a play', async () => {
  assert.equal(ownerPlayOn({ get: () => 'https://dev-game.kazu-no-tobira.com' }), true);
  for (const origin of ['https://game.kazu-no-tobira.com', 'https://test-game.example', undefined]) assert.equal(ownerPlayOn({ get: () => origin }), false);
  const pool = { query: async () => { throw new Error('not to be asked'); } };
  assert.deepEqual(await createOwnerDevices(pool, false).ownerDevice({ action: 'register', key }, 'o'), { available: false, registered: false });
  assert.match(read('supabase/functions/guest-activity/index.mjs'), /ownerPlay:ownerPlayOn\(Deno\.env\)/);
  assert.match(read('scripts/export-ui-preview.mjs'), /EXPO_PUBLIC_KAZU_OWNER_PLAY:local\?'1':'0'/);
});

test('only the hash of a key is kept, and a bad key is refused', async () => {
  const sent = [];
  const pool = { query: async (sql, values) => { sent.push([sql, values]); return { rows: sql.includes('count(*)') ? [{ active: 0 }] : [{}] }; } };
  const devices = createOwnerDevices(pool, true);
  assert.deepEqual(await devices.ownerDevice({ action: 'register', key }, 'owner'), { available: true, registered: true });
  assert.ok(sent.every(([, values]) => !values?.includes(key)));
  await assert.rejects(devices.ownerDevice({ action: 'register', key: 'short' }, 'owner'), { status: 400 });
  await assert.rejects(devices.ownerDevice({ action: 'remove' }, 'owner'), { status: 400 });
});

test('a play is recorded only with a well formed key and screen', async () => {
  const sent = [];
  const within = async run => run({ query: async (sql, values) => { sent.push(values); return { rows: [] }; } });
  await recordOwnerPlay(within, { attempt: 'a', seq: 0, ownerKey: key, ownerScreen: 'pc' });
  await recordOwnerPlay(within, { attempt: 'a', seq: 0, ownerKey: 'x', ownerScreen: 'pc' });
  await recordOwnerPlay(within, { attempt: 'a', seq: 0, ownerKey: key, ownerScreen: 'tv' });
  await recordOwnerPlay(within, { attempt: 'a', seq: 0 });
  assert.equal(sent.length, 1);
  assert.match(sent[0][2], /^[a-f0-9]{64}$/);
});

test('a registered browser sends its key; 「さいしょから やりなおす」 leaves it', () => {
  const values = new Map();
  const store = { getItem: name => values.get(name) ?? null, setItem: (name, value) => values.set(name, value), removeItem: name => values.delete(name) };
  assert.deepEqual(ownerPlayFields(store, 390), {});
  const made = newOwnerKey();
  assert.match(made, /^[A-Za-z0-9_-]{43}$/);
  store.setItem(ownerKeyStorage, made);
  assert.deepEqual(ownerPlayFields(store, 390), { ownerKey: made, ownerScreen: 'phone' });
  assert.equal(ownerPlayFields(store, 640).ownerScreen, 'pc');
  assert.ok(!guestDeviceKeys.includes(ownerKeyStorage) && !guestDeviceKeyPrefixes.some(prefix => ownerKeyStorage.startsWith(prefix)));
});

test('a play is written only through the function, never into the approvals', () => {
  const sql = read('supabase/migrations/20270102200000_owner_play.sql');
  assert.match(sql, /grant execute on function question_catalog\.record_owner_play\(uuid, integer, text, text\) to kazu_play;/);
  assert.doesNotMatch(sql, /grant (insert|update|delete)[^;]*owner_plays/i);
  assert.doesNotMatch(sql, /question_approvals \(/);
  assert.doesNotMatch(sql, /\b(drop|truncate|delete from)\b/i);
});
