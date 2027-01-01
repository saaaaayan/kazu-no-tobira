// "Played and moved on" counts as the owner's check: a registered browser, or a marked player.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createOwnerDevices, invitePattern, joinOwnerDevice, markOwnerPlay } from '../server/owner-play.mjs';
import { PREFIX, withPlays } from '../server/owner-check.mjs';
import { createAdminLearners } from '../server/admin-learners.mjs';
import { inviteCodeOf, newOwnerKey, ownerKeyStorage, ownerPlayFields } from '../src/domain/ownerDevice.ts';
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

test('a guest sends the hash of a key, a marked player none, and nothing else is asked', async () => {
  const client = recorder();
  await markOwnerPlay(client, { ownerKey: key, ownerScreen: 'pc' }, 'a', [0]);
  assert.match(client.sent[1][0], /record_owner_play/);
  assert.match(client.sent[1][1][2], /^[a-f0-9]{64}$/);
  await markOwnerPlay(client, { member: true, ownerScreen: 'phone' }, 'a', [1, 2]);
  assert.match(client.sent[4][0], /record_member_check_play/);
  assert.deepEqual(client.sent[4][1], ['a', [1, 2], 'phone']);
  const quiet = recorder();
  for (const bad of [{ ownerKey: 'x', ownerScreen: 'pc' }, { ownerKey: key, ownerScreen: 'tv' }, {}, { member: false, ownerScreen: 'pc' }]) await markOwnerPlay(quiet, bad, 'a', [0]);
  await markOwnerPlay(quiet, { ownerKey: key, ownerScreen: 'pc' }, 'a', []);
  assert.equal(quiet.sent.length, 0);
});

test('a play that cannot be written is taken back without losing the answer', async () => {
  const client = recorder(sql => { if (sql.includes('record_owner_play')) throw Object.assign(new Error('x'), { code: '42883' }); return { rows: [] }; });
  await markOwnerPlay(client, { ownerKey: key, ownerScreen: 'pc' }, 'a', [0]);
  assert.equal(client.sent.at(-1)[0], 'rollback to savepoint owner_play');
});

test('only hashes of keys and codes are kept, and bad requests are refused', async () => {
  const pool = recorder(() => ({ rows: [] }));
  const devices = createOwnerDevices(pool);
  await devices.ownerDevice({ action: 'register', key, screen: 'pc' }, 'owner');
  const { invite } = await devices.ownerDevice({ action: 'invite' }, 'owner');
  assert.match(invite.code, invitePattern);
  assert.ok(pool.sent.every(([, values]) => !values?.includes(key) && !values?.includes(invite.code)));
  for (const body of [{ action: 'register', key: 'short', screen: 'pc' }, { action: 'register', key }, { action: 'remove', id: 'x' }, { action: 'other' }, { action: 'invite', name: 'あ'.repeat(41) }]) {
    await assert.rejects(devices.ownerDevice(body, 'owner'), { status: 400 });
  }
  const joining = recorder(() => ({ rows: [{ joined: false }] }));
  assert.equal((await joinOwnerDevice(joining, { code: 'abc', key, screen: 'pc' }, 'n'))[0], 400);
  assert.equal(joining.sent.length, 0);
  assert.equal((await joinOwnerDevice(joining, { code: 'ABCD2345', key, screen: 'pc' }, 'n'))[0], 404);
  assert.equal(inviteCodeOf('#pair=abcd2345'), 'ABCD2345');
  assert.equal(inviteCodeOf('#pair=ABCD234'), undefined);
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

test('only the administrator marks a player, and the screen passes the size of a member screen on', async () => {
  const store = createAdminLearners(recorder(() => ({ rows: [{ question_check: true }] })));
  await assert.rejects(store.setQuestionCheck({ player_id: 'x', question_check: true }, 'o'), { status: 400 });
  assert.deepEqual(await store.setQuestionCheck({ player_id: '11111111-1111-4111-8111-111111111111', question_check: true }, 'o'), { question_check: true });
  assert.match(read('account/screen.mjs'), /owner_screen:message\.fields\?\.ownerScreen/);
  assert.match(read('supabase/functions/learner-account/index.mjs'), /ownerScreen:data\.owner_screen\},userAgent,\{member:true\}/);
});

test('plays are written only through the functions, never into the approvals, and nothing existing changes', () => {
  const sql = read('supabase/migrations/20270102200000_owner_play.sql');
  assert.doesNotMatch(sql, /grant (insert|update|delete)[^;]*owner_plays/i);
  assert.doesNotMatch(sql, /question_approvals \(/);
  assert.doesNotMatch(sql, /\b(drop|truncate)\b|alter table [a-z_.]+ (add|drop|alter)/i);
  assert.doesNotMatch(sql, /grant execute on function question_catalog\.keep_owner_plays/);
  assert.match(sql, /to kazu_member_play;/);
});
