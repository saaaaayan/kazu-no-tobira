// "Played and moved on" counts as the owner's check: a switched-on browser, or a marked player.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createOwnerDevices, markOwnerPlay, screenKindOf } from '../server/owner-play.mjs';
import { PREFIX, withPlays } from '../server/owner-check.mjs';
import { createAdminLearners } from '../server/admin-learners.mjs';
import { browserNumber, deviceNumber, followOwnerState, keyOfThisBrowser, ownerKeyStorage, ownerPlayFields, playSecretStorage } from '../src/domain/ownerDevice.ts';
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
  assert.equal(await markOwnerPlay(on, { ownerKey: key, screen: 'pc', browser: 'chrome' }, 'a', [0]), 'current');
  assert.deepEqual(on.sent[1][1], ['a', [0], createHash('sha256').update(key).digest('hex'), 'pc', 'chrome']);
  const member = recorder();
  assert.equal(await markOwnerPlay(member, { member: true, screen: 'phone' }, 'a', [1, 2]), null);
  assert.match(member.sent[1][0], /record_member_check_play/);
  const quiet = recorder();
  await markOwnerPlay(quiet, { ownerKey: key }, 'a', [0]);
  await markOwnerPlay(quiet, { ownerKey: key, screen: 'pc' }, 'a', []);
  assert.equal(quiet.sent.length, 0);
});

test('a play that cannot be written is taken back without losing the answer', async () => {
  const client = recorder(sql => { if (sql.includes('record_owner_play')) throw Object.assign(new Error('x'), { code: '42883' }); return { rows: [] }; });
  assert.equal(await markOwnerPlay(client, { screen: 'pc' }, 'a', [0]), null);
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
  assert.deepEqual(ownerPlayFields(store), {});
  store.setItem(playSecretStorage, key);
  const number = createHash('sha256').update(key).digest('hex').slice(0, 6).toUpperCase();
  assert.equal(await browserNumber(store), number);
  followOwnerState(store, 'current', key);
  store.setItem(playSecretStorage, 'n'.repeat(43));
  assert.equal(await browserNumber(store), await deviceNumber(key));
  assert.deepEqual(ownerPlayFields(store), { ownerKey: key });
  // Switched off: the kept key is let go, and the number is the one it plays with.
  followOwnerState(store, 'off', 'n'.repeat(43));
  assert.equal(await browserNumber(store), await deviceNumber('n'.repeat(43)));
  assert.ok(guestDeviceKeys.includes(playSecretStorage));
  assert.ok(!guestDeviceKeys.includes(ownerKeyStorage) && !guestDeviceKeyPrefixes.some(prefix => ownerKeyStorage.startsWith(prefix)));
});

test('only the administrator marks a player', async () => {
  const store = createAdminLearners(recorder(() => ({ rows: [{ question_check: true }] })));
  await assert.rejects(store.setQuestionCheck({ player_id: 'x', question_check: true }, 'o'), { status: 400 });
  assert.deepEqual(await store.setQuestionCheck({ player_id: '11111111-1111-4111-8111-111111111111', question_check: true }, 'o'), { question_check: true });
  assert.match(read('supabase/functions/learner-account/index.mjs'), /version:data\.version\},userAgent,\{member:true\}/);
});

test('plays are written only through the functions, never into the approvals, and nothing existing changes', () => {
  const sql = read('supabase/migrations/20270102200000_owner_play.sql');
  assert.doesNotMatch(sql, /grant [^;]*(insert|update|delete)[^;]*on question_catalog/i);
  assert.doesNotMatch(sql, /question_approvals \(/);
  assert.doesNotMatch(sql, /\b(drop|truncate)\b|alter table (question_catalog\.(?!owner_|guest_)|learning\.)/i);
  assert.doesNotMatch(sql, /grant execute on function question_catalog\.keep_owner_plays/);
  assert.doesNotMatch(sql, /anon;|to (anon|authenticated)\b/);
});

const agents = {
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  android: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1',
};

test('played on a PC it is the PC that is OK, played on a phone the phone, whatever the width', async () => {
  for (const [name, device] of [['windows', 'pc'], ['android', 'phone'], ['iphone', 'phone']]) {
    const client = recorder();
    // The answer carries nothing about the width of the window; only the browser says what it is.
    await markOwnerPlay(client, { ownerKey: key, screen: screenKindOf(agents[name]), browser: 'chrome' }, 'a', [0]);
    const counted = client.sent[1][1][3];
    assert.equal(counted, device, name);
    const { states, played } = withPlays([row], [], {}, [{ ...play, device: counted }]);
    assert.deepEqual(played.a, [device], name);
    assert.equal(states.a[device === 'pc' ? 'phone' : 'pc'], 'none', name);
  }
  assert.equal(screenKindOf(''), null);
  assert.match(read('server/play.mjs'), /screen: screenKindOf\(userAgent\)/);
  assert.doesNotMatch(read('src/domain/playServer.ts'), /innerWidth.*ownerScreen|ownerScreen/);
});

test('the check screen reads only columns the plays table has', () => {
  const sql = read('supabase/migrations/20270102200000_owner_play.sql');
  const table = /create table question_catalog\.owner_plays \(([\s\S]*?)\n\);/.exec(sql)[1];
  const columns = [...table.matchAll(/^  (\w+) /gm)].map(found => found[1]);
  const query = /const playsOf[\s\S]*?values\)\)\.rows/.exec(read('server/owner-check.mjs'))[0];
  const used = [...query.matchAll(/\bp\.(\w+)/g)].map(found => found[1]);
  assert.ok(used.length > 4);
  for (const column of used) assert.ok(columns.includes(column), column);
  assert.doesNotMatch(query, /owner_devices/);
});

test('the list of users says who is marked for checking, and the marking is in one place only', async () => {
  const marked = '11111111-1111-4111-8111-111111111111';
  const store = createAdminLearners({ async query(text) {
    if (text.includes('admin_question_check_players')) return { rows: [{ player_id: marked }] };
    if (text.includes('admin_learners()')) return { rows: [{ player_id: marked }, { player_id: '22222222-2222-4222-8222-222222222222' }] };
    return { rows: [] };
  } });
  assert.deepEqual((await store.listLearners()).map(row => row.question_check), [true, false]);
  const source = name => readFileSync(new URL('../src/components/' + name, import.meta.url), 'utf8');
  assert.match(source('OwnerDevicePanel.web.tsx'), /<PlayerChoices /);
  assert.doesNotMatch(source('LearnerList.web.tsx'), /<h3>問題の確認に使う/);
});

test('a user booked for removal is marked in the list and cannot be chosen as a checker', async () => {
  const gone = '11111111-1111-4111-8111-111111111111';
  const store = createAdminLearners({ async query(text) {
    if (text.includes('admin_deletion_marks')) return { rows: [{ player_id: gone, email: 'a@example.com', requested_at: 'X' }, { player_id: null, email: 'c@example.com', requested_at: 'Y' }] };
    if (text.includes('admin_learners()')) return { rows: [{ player_id: gone, email: 'a@example.com' }, { player_id: '22222222-2222-4222-8222-222222222222', email: 'b@example.com' }, { player_id: null, email: 'c@example.com' }] };
    return { rows: [] };
  } });
  assert.deepEqual((await store.listLearners()).map(row => row.deleted_at), ['X', null, 'Y']);
  const panel = readFileSync(new URL('../src/components/OwnerDevicePanel.web.tsx', import.meta.url), 'utf8');
  assert.match(panel, /player\.player_id && !player\.deleted_at/);
  const sql = readFileSync(new URL('../supabase/migrations/20270102500000_admin_deletion_marks.sql', import.meta.url), 'utf8');
  assert.match(sql, /revoke all on function question_catalog\.admin_deletion_marks\(\) from public, anon, authenticated, service_role/);
});

test('the user page is ordered history, users, checkers, and each box folds', () => {
  const source = name => readFileSync(new URL('../src/components/' + name, import.meta.url), 'utf8');
  assert.match(source('ServerQuestionReview.web.tsx'), /<GuestActivityPanel\/><LearnerList /);
  const list = source('LearnerList.web.tsx');
  assert.ok(list.indexOf('id="learners"') < list.indexOf('<OwnerDevicePanel '));
  assert.match(source('OwnerDevicePanel.web.tsx'), /<AdminFold id="checkers"/);
  assert.match(source('AdminFold.web.tsx'), /aria-expanded=\{open\}/);
});

test('the browser with the admin page is switched on by its own key, without a number', async () => {
  const seen = [];
  const store = createOwnerDevices({ async query(text, values) { seen.push([text, values]); return { rows: [{ done: true, view: { devices: [], guests: [] } }] }; } });
  await assert.rejects(store.ownerDevice({ action: 'here', key: 'short', agent: 'Mozilla Chrome/1' }, 'o'), { status: 400 });
  const key = 'k'.repeat(43);
  await store.ownerDevice({ action: 'here', key, agent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/140.0' }, 'o');
  assert.deepEqual(seen[0][1], [createHash('sha256').update(key).digest('hex'), 'pc', 'chrome', 'o']);
  const values = new Map([['kazu.playSecret', 'p'.repeat(43)]]);
  assert.equal(keyOfThisBrowser({ getItem: name => values.get(name) ?? null }), 'p'.repeat(43));
  assert.match(keyOfThisBrowser({ getItem: () => null }), /^[A-Za-z0-9_-]{43}$/);
});
