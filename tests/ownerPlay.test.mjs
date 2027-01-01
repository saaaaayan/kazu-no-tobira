// "Played and moved on" counts as the owner's check: a switched-on browser, or a marked player.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createOwnerDevices, markOwnerPlay } from '../server/owner-play.mjs';
import { PREFIX, withPlays } from '../server/owner-check.mjs';
import { createAdminLearners } from '../server/admin-learners.mjs';
import { browserNumber, deviceNumber, followOwnerState, ownerKeyStorage, ownerPlayFields, playSecretStorage } from '../src/domain/ownerDevice.ts';
import { guestDeviceKeys, guestDeviceKeyPrefixes } from '../src/domain/freshStart.ts';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const key = 'k'.repeat(43);
const row = { id: 'a', review: 'r', screen: 's' };
const play = { id: 'a', review: 'r', screen: 's', device: 'phone', at: '2027-01-02T03:00:00.000Z', reported: false };
const press = (result, at) => ({ label: PREFIX + 'x', items: [], sample: [{ id: 'a', review: 'r', screen: 's', device: 'phone', result, at }] });
const recorder = (answer = () => ({ rows: [] })) => {
  const sent = [];
  return { sent, query: async (sql, values) => { sent.push([sql, values]); return answer(sql, values); } };
};
const memory = () => {
  const values = new Map();
  return { getItem: name => values.get(name) ?? null, setItem: (name, value) => values.set(name, value),
    removeItem: name => values.delete(name) };
};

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
  assert.match(read('server/owner-check.mjs'), /state not in \('fixed', 'wontfix'\)/);
});

test('a guest answer says whether the browser is on; a marked player uses its own function', async () => {
  const on = recorder(sql => ({ rows: sql.includes('record_owner_play') ? [{ owner: 'current' }] : [] }));
  assert.equal(await markOwnerPlay(on, { ownerKey: key, ownerScreen: 'pc', browser: 'chrome' }, 'a', [0]), 'current');
  assert.deepEqual(on.sent[1][1], ['a', [0], createHash('sha256').update(key).digest('hex'), 'pc', 'chrome']);
  const member = recorder();
  assert.equal(await markOwnerPlay(member, { member: true, ownerScreen: 'phone' }, 'a', [1, 2]), null);
  assert.match(member.sent[1][0], /record_member_check_play/);
  const quiet = recorder();
  await markOwnerPlay(quiet, { ownerKey: key }, 'a', [0]);
  await markOwnerPlay(quiet, { ownerKey: key, ownerScreen: 'pc' }, 'a', []);
  assert.equal(quiet.sent.length, 0);
});

test('a play that cannot be written is taken back without losing the answer', async () => {
  const client = recorder(sql => { if (sql.includes('record_owner_play')) throw Object.assign(new Error('x'), { code: '42883' }); return { rows: [] }; });
  assert.equal(await markOwnerPlay(client, { ownerScreen: 'pc' }, 'a', [0]), null);
  assert.equal(client.sent.at(-1)[0], 'rollback to savepoint owner_play');
});

test('only a listed guest or switch can be turned on or off', async () => {
  const pool = recorder(sql => ({ rows: sql.includes('admin_set_owner_guest') ? [{ done: true }] : [{ view: { devices: [], guests: [] } }] }));
  const devices = createOwnerDevices(pool);
  const id = '11111111-1111-4111-8111-111111111111';
  await devices.ownerDevice({ action: 'set', learner: id, on: true }, 'owner');
  assert.deepEqual(pool.sent[0][1], [id, null, true, false, null, 'owner']);
  for (const body of [{ action: 'set', on: true }, { action: 'set', learner: 'x', on: true }, { action: 'set', device: id, on: 'yes' }, { action: 'register' }]) {
    await assert.rejects(devices.ownerDevice(body, 'owner'), { status: 400 });
  }
  await assert.rejects(createOwnerDevices(recorder(() => ({ rows: [{ done: false }] }))).ownerDevice({ action: 'set', device: id, on: false }, 'o'), { status: 404 });
});

test('the game and the administrator show the same number, and the key survives a fresh start', async () => {
  const store = memory();
  assert.equal(await browserNumber(store), undefined);
  assert.deepEqual(ownerPlayFields(store, 390), { ownerScreen: 'phone' });
  store.setItem(playSecretStorage, key);
  const number = createHash('sha256').update(key).digest('hex').slice(0, 6).toUpperCase();
  assert.equal(await browserNumber(store), number);
  followOwnerState(store, 'current', key);
  store.setItem(playSecretStorage, 'n'.repeat(43));
  assert.equal(await browserNumber(store), await deviceNumber(key));
  assert.deepEqual(ownerPlayFields(store, 640), { ownerScreen: 'pc', ownerKey: key });
  // Switched off: the kept key is let go, and the number is the one it plays with.
  followOwnerState(store, 'off', 'n'.repeat(43));
  assert.equal(await browserNumber(store), await deviceNumber('n'.repeat(43)));
  assert.ok(guestDeviceKeys.includes(playSecretStorage));
  assert.ok(!guestDeviceKeys.includes(ownerKeyStorage) && !guestDeviceKeyPrefixes.some(prefix => ownerKeyStorage.startsWith(prefix)));
});

test('only the administrator marks a player, and the screen passes the size of a member screen on', async () => {
  const store = createAdminLearners(recorder(() => ({ rows: [{ question_check: true }] })));
  await assert.rejects(store.setQuestionCheck({ player_id: 'x', question_check: true }, 'o'), { status: 400 });
  assert.deepEqual(await store.setQuestionCheck({ player_id: '11111111-1111-4111-8111-111111111111', question_check: true }, 'o'), { question_check: true });
  assert.match(read('account/screen.mjs'), /owner_screen:message\.fields\?\.ownerScreen/);
  assert.match(read('supabase/functions/learner-account/index.mjs'), /ownerScreen:data\.owner_screen\},userAgent,\{member:true\}/);
});

test('plays are written only through the functions, never into the approvals, and nothing existing changes', () => {
  const sql = read('supabase/migrations/20270102200000_owner_play.sql');
  assert.doesNotMatch(sql, /grant [^;]*(insert|update|delete)[^;]*on question_catalog/i);
  assert.doesNotMatch(sql, /question_approvals \(/);
  assert.doesNotMatch(sql, /\b(drop|truncate)\b|alter table (question_catalog\.(?!owner_|guest_)|learning\.)/i);
  assert.doesNotMatch(sql, /grant execute on function question_catalog\.keep_owner_plays/);
  assert.doesNotMatch(sql, /anon;|to (anon|authenticated)\b/);
});
