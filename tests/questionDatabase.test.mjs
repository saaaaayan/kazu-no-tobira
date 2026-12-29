import test from 'node:test';
import assert from 'node:assert/strict';
import { publishedBank } from '../server/published-bank.mjs';

function fakePool(rows) {
  const log = [];
  return { log, connect: async () => ({ release() {}, query: async (sql, values) => {
    log.push({ sql, values });
    return { rows: sql.startsWith('select') ? rows : [] };
  } }) };
}

test('returns the published payloads of one stage under the read-only role', async () => {
  const pool = fakePool([{ payload_text: '{"id":"draft:toc.e1.n01:001"}' }]);
  const [status, body] = await publishedBank(pool, 'toc.e1.n01');
  assert.equal(status, 200);
  assert.deepEqual(body.questions, [{ id: 'draft:toc.e1.n01:001' }]);
  assert.ok(pool.log.some(entry => entry.sql === 'set local role kazu_question_serve'));
  assert.equal(pool.log[0].sql, 'begin read only');
});

test('says the stage is in preparation when nothing is published', async () => {
  assert.equal((await publishedBank(fakePool([]), 'toc.e3.n01'))[0], 404);
});

test('rejects anything but a stage id without touching the database', async () => {
  const pool = fakePool([]);
  assert.equal((await publishedBank(pool, "toc.e1.n01' or 1=1"))[0], 400);
  assert.equal(pool.log.length, 0);
});
