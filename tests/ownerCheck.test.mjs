import test from 'node:test';
import assert from 'node:assert/strict';
import { planOwnerCheck, createOwnerCheck, fixedSince, kindOf, PREFIX } from '../server/owner-check.mjs';

const row = (id, question, more) => ({ id, stageId: 'toc.e1.n01', type: 'number', figure: null, question, review: 'r' + id, screen: 's' + id, passed: true, ...more });
const mark = item => ({ id: item.id, review: item.review, screen: item.screen });
const decision = (rows, id, result, device = 'pc', both = true) => ({ label: PREFIX + kindOf(rows[0]), items: result === 'ok' && both ? rows.filter(r => r.passed).map(mark) : [],
  sample: [{ ...mark(rows.find(r => r.id === id)), result, device }] });

test('a question sent back and changed since waits to be looked at again', () => {
  const rows = [row('a', '1と2で？')], sent = [decision(rows, 'a', 'fix', 'pc')];
  assert.deepEqual(fixedSince(rows, sent), {});
  const changed = [{ ...rows[0], review: 'new' }];
  assert.deepEqual(fixedSince(changed, sent), { a: { devices: ['pc'], review: 'ra' } });
  assert.deepEqual(fixedSince(changed, [...sent, decision(changed, 'a', 'ok', 'pc')]), {});
});

test('the owner check shows one representative of a kind and approves the rest with it', () => {
  const rows = [row('a', '1と2で？'), row('b', '123と456で いくつに なりますか？'), row('c', 'まだ', { passed: false })];
  const first = planOwnerCheck(rows, []);
  assert.deepEqual([first.queue.length, first.next.id], [1, 'b']);
  const ok = planOwnerCheck(rows, [decision(rows, 'b', 'ok')]);
  assert.deepEqual([ok.queue.length, ok.approved], [0, 2]);
  // A question that passes later is approved with its kind; a changed one is asked again.
  const added = planOwnerCheck([...rows.slice(0, 2), row('c', 'まだ')], [decision(rows, 'b', 'ok')]);
  assert.deepEqual([added.queue.length, added.approved], [0, 3]);
  const changed = planOwnerCheck([{ ...rows[0], review: 'new' }, rows[1]], [decision(rows, 'b', 'ok')]);
  assert.deepEqual([changed.queue.length, changed.next.id, changed.approved], [1, 'a', 0]);
});

test('a question sent back on the phone holds its kind until it changes, then another one is shown', () => {
  const rows = [row('a', '1と2で？'), row('b', '123と456で いくつに なりますか？')];
  const held = planOwnerCheck(rows, [decision(rows, 'b', 'fix', 'phone')]);
  assert.deepEqual([held.queue.length, held.held, held.approved], [0, 1, 0]);
  const fixed = planOwnerCheck([rows[0], { ...rows[1], screen: 'new' }], [decision(rows, 'b', 'fix', 'phone')]);
  assert.deepEqual([fixed.next.id, fixed.held], ['a', 0]);
});

test('the phone looks at every stage, the PC at one of each type, and a PC send-back stops the PC only', () => {
  const rows = [row('a', '1と2で？'), row('b', '123と456で いくつに なりますか？', { stageId: 'toc.e1.n02' })];
  const first = planOwnerCheck(rows, []);
  assert.deepEqual([first.remaining, first.queue.map(item => [item.id, item.done.pc])], [{ phone: 2, pc: 1 }, [['a', true], ['b', false]]]);
  const phone = [decision([rows[0]], 'a', 'ok', 'phone', false), decision([rows[1]], 'b', 'ok', 'phone', false)];
  // One PC OK approves both stages; the records that were there are kept as they are.
  const both = planOwnerCheck(rows, [...phone, decision([rows[1]], 'b', 'ok', 'pc', false)]);
  assert.deepEqual([both.remaining, both.approved], [{ phone: 0, pc: 0 }, 2]);
  const held = planOwnerCheck(rows, [...phone, decision([rows[1]], 'b', 'fix', 'pc')]);
  assert.deepEqual([held.heldTypes, held.queue.length, held.approved], [1, 0, 0]);
  const asked = planOwnerCheck(rows, [decision([rows[1]], 'b', 'fix', 'pc')]);
  assert.deepEqual([asked.held, asked.remaining], [0, { phone: 2, pc: 0 }]);
  const fixed = planOwnerCheck([rows[0], { ...rows[1], screen: 'new' }], [decision([rows[1]], 'b', 'fix', 'pc')]);
  assert.deepEqual([fixed.heldTypes, fixed.remaining], [0, { phone: 2, pc: 1 }]);
});

test('a PC OK writes the approval of the stages that were waiting for it', async () => {
  const rows = [row('a', '1と2で？'), row('b', '123と456で いくつに なりますか？', { stageId: 'toc.e1.n02' })];
  const records = [];
  const store = createOwnerCheck({ async query(sql, values) {
    if (sql.includes('select q.id, q.stage_id')) return { rows };
    if (sql.includes('owner_plays')) return { rows: [] };
    if (sql.startsWith('select label')) return { rows: records };
    records.push({ label: values[2], items: JSON.parse(values[3]), sample: JSON.parse(values[4]) });
    return { rows: [] };
  } });
  const send = (id, device) => store.saveOwnerCheck({ id, result: 'ok', review: 'r' + id, screen: 's' + id, seconds: 1, device, on: device }, 'owner');
  assert.equal((await send('a', 'phone')).completed, false);
  const pc = await send('b', 'pc');
  assert.deepEqual([pc.completed, pc.approved, pc.remaining], [false, 1, { phone: 1, pc: 0 }]);
  assert.deepEqual(records.at(-1).items.map(item => item.id), ['a']);
  assert.equal((await send('b', 'phone')).completed, true);
  assert.deepEqual(records.at(-1).items.map(item => item.id), ['b']);
});

test('a phone and a PC are judged apart, and the PC is asked the one most likely to break', () => {
  const rows = [row('a', '1と2で？'), row('b', '123と456で いくつに なりますか？')];
  const phone = decision(rows, 'b', 'ok', 'phone', false);
  const plan = planOwnerCheck([...rows, row('d', '1234567と 7654321で いくつに なりますか？')], [phone], 'pc');
  assert.deepEqual([plan.next.id, plan.next.done, plan.remaining, plan.approved], ['d', { phone: true, pc: false }, { phone: 0, pc: 1 }, 0]);
  const both = planOwnerCheck(rows, [phone, decision(rows, 'b', 'ok', 'pc')]);
  assert.deepEqual([both.remaining, both.approved], [{ phone: 0, pc: 0 }, 2]);
  // Sent back on the PC: nothing is approved, and the phone's OK stays.
  const held = planOwnerCheck(rows, [phone, decision(rows, 'b', 'fix', 'pc')]);
  assert.deepEqual([held.heldTypes, held.held, held.queue.length, held.approved], [1, 0, 0, 0]);
});

test('a question judged from the list shows which devices passed it, and approves others only if it passed the AI checks', async () => {
  const rows = [row('a', '1と2で？', { passed: false }), row('b', '123と456で いくつに なりますか？')];
  const records = [];
  const store = createOwnerCheck({ async query(sql, values) {
    if (sql.includes('select q.id, q.stage_id')) return { rows };
    if (sql.includes('owner_plays')) return { rows: [] };
    if (sql.startsWith('select label')) return { rows: records };
    records.push({ label: values[2], items: JSON.parse(values[3]), sample: JSON.parse(values[4]) });
    return { rows: [] };
  } });
  const send = (device, list) => store.saveOwnerCheck({ id: 'a', result: 'ok', review: 'ra', screen: 'sa', seconds: 1, device, on: device, list }, 'owner');
  await assert.rejects(send('phone'), /変わりました/);
  assert.equal((await send('phone', true)).completed, false);
  assert.deepEqual((await store.ownerCheckQuestion('a')).question.state, { phone: 'ok', pc: 'none' });
  assert.equal((await send('pc', true)).completed, true);
  assert.deepEqual(records.at(-1).items, []);
  assert.deepEqual(await store.ownerCheckQuestion('none'), { question: null });
});

test('a press is taken back with 未確認: the approval and a send-back go with it', () => {
  const rows = [row('a', '1と2で？'), row('b', '123と456で いくつに なりますか？')];
  const both = [decision(rows, 'b', 'ok', 'phone', false), decision(rows, 'b', 'ok', 'pc')];
  const undone = planOwnerCheck(rows, [...both, decision(rows, 'b', 'none', 'phone')]);
  assert.deepEqual([undone.approved, undone.next.id, undone.next.state], [0, 'b', { phone: 'none', pc: 'ok' }]);
  const unsent = planOwnerCheck(rows, [decision(rows, 'b', 'ok', 'phone', false), decision(rows, 'b', 'fix', 'pc'), decision(rows, 'b', 'none', 'pc')]);
  assert.equal(unsent.next, undefined);
  assert.deepEqual([unsent.held, planOwnerCheck(rows, [decision(rows, 'b', 'ok', 'phone', false), decision(rows, 'b', 'fix', 'pc'), decision(rows, 'b', 'none', 'pc')], 'pc').next.state],
    [0, { phone: 'ok', pc: 'none' }]);
});

test('a fix of the screen alone brings a sent-back question up again, once', () => {
  const rows = [row('a', '1と2で？'), row('b', '123と456で いくつに なりますか？')];
  const sent = decision(rows, 'b', 'fix', 'pc');
  sent.sample[0].at = '2027-01-01T01:00:00Z';
  const fixes = [{ id: 'b', devices: ['pc'], at: '2027-01-01T02:00:00Z', version: '0.0.0', note: 'test' }];
  assert.deepEqual(fixedSince(rows, [sent], []), {});
  assert.deepEqual(fixedSince(rows, [sent], fixes), { b: { devices: ['pc'], review: 'rb' } });
  assert.equal(planOwnerCheck(rows, [sent], 'pc', []).heldTypes, 1);
  assert.equal(planOwnerCheck(rows, [sent], 'pc', fixes).heldTypes, 0);
  // Sent back again after the fix: held again.
  const again = decision(rows, 'b', 'fix', 'pc');
  again.sample[0].at = '2027-01-01T03:00:00Z';
  assert.deepEqual(fixedSince(rows, [sent, again], fixes), {});
  assert.equal(planOwnerCheck(rows, [sent, again], 'pc', fixes).heldTypes, 1);
});

test('drawn figures are PC types of their own, and one not in the list shares none', () => {
  const drawn = (id, question) => row(id, question, { figure: 'devFigure' });
  const rows = [drawn('x', '1と2で？'), drawn('y', '123と456で いくつに なりますか？')];
  assert.equal(planOwnerCheck(rows, []).types, 2);
  // An earlier PC OK counts for the type of that question only.
  const plan = planOwnerCheck(rows, [decision(rows, 'y', 'ok', 'phone', false), decision(rows, 'y', 'ok', 'pc', false)]);
  assert.deepEqual([plan.approved, plan.remaining], [1, { phone: 0, pc: 1 }]);
});

test('a question to be made later holds nothing, is not approved, and does not pass its type by itself', () => {
  const rows = [row('draft:toc.e1.t13:009', 'カードを ならべて、いちばん 大きい かずは？', { stageId: 'toc.e1.t13' }), row('b', '123と456で？'), row('c', '12と34で？')];
  const before = [decision([rows[1]], 'b', 'ok', 'pc', false), decision([rows[0]], 'draft:toc.e1.t13:009', 'fix', 'pc')];
  const plan = planOwnerCheck(rows, before);
  assert.deepEqual([plan.held, plan.heldTypes, plan.later, plan.approved, plan.remaining], [0, 0, 1, 0, { phone: 1, pc: 1 }]);
  // Another one than the one passed before.
  assert.equal(planOwnerCheck(rows, before, 'pc').next.id, 'c');
  const after = planOwnerCheck(rows, [...before, decision([rows[1]], 'b', 'ok', 'phone', false), decision([rows[2]], 'c', 'ok', 'pc', false)]);
  assert.deepEqual([after.approved, after.remaining], [2, { phone: 0, pc: 0 }]);
});

test('a question already OK on the device in hand is not asked for again', () => {
  const rows = [row('a', '1と2で？'), row('b', '123と456で いくつに なりますか？'), row('c', 'x', { stageId: 'toc.e1.n02' })];
  const presses = [decision(rows, 'b', 'ok', 'phone', false), decision(rows, 'b', 'ok', 'pc'),
    decision([rows[2]], 'c', 'fix', 'pc'), decision([{ ...rows[2], screen: 'old' }], 'c', 'fix', 'pc')];
  // The PC send-back took the type's OK: another question is asked, never the one already passed.
  const plan = planOwnerCheck(rows, presses, 'pc');
  assert.equal(plan.queue.filter(entry => !entry.done.pc && entry.state.pc === 'ok').length, 0);
  assert.notEqual(plan.next?.id, 'b');
  assert.equal(planOwnerCheck([rows[0]], [decision(rows, 'a', 'ok', 'pc', false)], 'pc').next, undefined);
});


// The screen shows the next question at the press from what it was told beforehand, so that has to be
// what a reading after the press says, on either device and also with the other device pressed too.
test('what is told to come after an OK is what is asked once it is pressed', async () => {
  const rows = [row('a', '1と2で？'), row('b', '123と456で いくつに なりますか？', { stageId: 'toc.e1.n02' }),
    row('c', 'x', { stageId: 'toc.e1.n03', type: 'choice' }), row('d', 'やや ながい もんだい 12と34', { stageId: 'toc.e1.n04', type: 'choice' })];
  for (const device of ['phone', 'pc']) for (const both of [false, true]) {
    const records = [];
    const store = createOwnerCheck({ async query(sql, values) {
      if (sql.includes('select q.id, q.stage_id')) return { rows };
      if (sql.includes('owner_plays')) return { rows: [] };
      if (sql.startsWith('select label')) return { rows: records };
      records.push({ label: values[2], items: JSON.parse(values[3]), sample: JSON.parse(values[4]) });
      return { rows: [] };
    } });
    for (let shown = await store.ownerCheck(device), turns = 0; shown.next; turns++) {
      assert.ok(turns < 10);
      const { id, review, screen } = shown.next;
      for (const pressed of both ? [device, device === 'pc' ? 'phone' : 'pc'] : [device]) {
        await store.saveOwnerCheck({ id, result: 'ok', review, screen, seconds: 1, device: pressed, on: pressed, list: true }, 'owner');
      }
      const then = await store.ownerCheck(device);
      assert.deepEqual([then.next?.id, then.remaining[device]], [shown.after.next?.id, shown.after.remaining[device]], device + both + id);
      shown = then;
    }
  }
});
