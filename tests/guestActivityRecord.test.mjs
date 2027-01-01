import test from 'node:test';
import assert from 'node:assert/strict';
import { dayLimit, eventRecorder, guestLimit } from '../server/guest-activity.mjs';

function database({ day = 0, own = 0, accessed = true } = {}) {
  const log = [];
  return { log, query: async sql => {
    log.push(sql);
    if (sql.includes('where guest_id = $1 and recorded_at')) return { rows: [{ total: own }] };
    if (sql.startsWith('select count(*)')) return { rows: [{ total: day }] };
    if (sql.includes('pg_try_advisory')) return { rows: [{ held: true }] };
    if (sql.startsWith('select 1')) return { rowCount: accessed ? 1 : 0, rows: [] };
    return { rowCount: 1, rows: [] };
  } };
}
const event = { event_id: 'e', guest_id: 'g', session_id: 's', event_type: 'access', stage_id: null };
const dayCounts = db => db.log.filter(sql => sql.startsWith('select count(*)') && !sql.includes('guest_id')).length;
const deletes = db => db.log.filter(sql => sql.startsWith('delete')).length;

test('the whole day is not counted and old rows are not deleted for every event', async () => {
  let now = 0;
  const record = eventRecorder(() => now), db = database();
  for (let i = 0; i < 3; i += 1) assert.equal(await record(db, event), true);
  assert.deepEqual([dayCounts(db), deletes(db)], [1, 1]);
  now = 60000;
  await record(db, event);
  assert.deepEqual([dayCounts(db), deletes(db)], [2, 1]);
  now = 3600000;
  await record(db, event);
  assert.equal(deletes(db), 2);
});

test('the limits of the day and of one guest still refuse', async () => {
  const record = eventRecorder(() => 0), db = database({ day: dayLimit - 1 });
  assert.equal(await record(db, event), true);
  assert.equal(await record(db, event), false);
  assert.equal(record.full(), true);
  assert.equal(await eventRecorder(() => 0)(database({ own: guestLimit }), event), false);
  assert.equal(await eventRecorder(() => 0)(database({ accessed: false }), { ...event, event_type: 'stage_start' }), false);
});
