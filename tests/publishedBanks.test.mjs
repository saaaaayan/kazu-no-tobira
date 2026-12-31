import test from 'node:test';
import assert from 'node:assert/strict';
import { publishedBanks } from '../server/published-bank.mjs';

test('several stages come back from one read, grouped by stage', async () => {
  const asked = [];
  const pool = { async connect() {
    return { release() {}, async query(sql, values) {
      if (!sql.startsWith('select')) return {};
      asked.push(values[0]);
      return { rows: [{ stage_id: 'toc.e1.n01', payload_text: '{"id":"a"}' }, { stage_id: 'toc.e1.n02', payload_text: '{"id":"b"}' }] };
    } };
  } };
  const [status, body] = await publishedBanks(pool, ['toc.e1.n01', 'toc.e1.n02', 'toc.e1.n03']);
  assert.deepEqual([status, Object.keys(body.banks), body.banks['toc.e1.n02'], asked.length], [200, ['toc.e1.n01', 'toc.e1.n02'], [{ id: 'b' }], 1]);
  assert.equal((await publishedBanks(pool, ['toc.e1.n01', 'x']))[0], 400);
});
