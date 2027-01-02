import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { purgeUnfinishedSignups, register } from '../server/account-registration.mjs';

const id = '11111111-2222-4333-8444-555555555555';
const pool = (log, failOn) => ({
  connect: async () => ({
    query: async (sql, values) => {
      log.push([sql, values]);
      if (failOn && sql.includes(failOn)) throw Object.assign(new Error('no'), { code: 'XX000' });
      return { rows: [{ n: 0 }], rowCount: 1 };
    },
    release: () => {},
  }),
});
const signUp = (log, user, failOn) => register({ adult: true, email: 'a@example.com' }, {
  pool: pool(log, failOn), backend: 'http://auth.test', key: 'k', origin: 'http://localhost', address: '::1',
  hash: async () => 'abc', sleep: async () => {},
  fetcher: async () => ({ ok: true, status: 200, json: async () => user }),
});
const noted = log => log.filter(([sql]) => sql.includes('note_signup')).map(([, values]) => values[0]);

test('a sign-up that reached Auth is noted, and a failure to note it changes no answer', async () => {
  for (const failOn of [undefined, 'note_signup']) {
    const log = [];
    const result = await signUp(log, { id, identities: [{}] }, failOn);
    assert.deepEqual(result, { status: 200, body: { status: 'sent' } });
    assert.deepEqual(noted(log), [id]);
  }
});

test('a registered address, answered with a placeholder user, is not noted', async () => {
  const log = [];
  await signUp(log, { id, identities: [] });
  assert.deepEqual(noted(log), []);
});

test('cleanup failing stops nothing, and the database keeps everyone who is more than an unfinished sign-up', async () => {
  await purgeUnfinishedSignups(pool([], 'purge_unfinished_signups'));
  const sql = readFileSync('supabase/migrations/20270103100000_unfinished_signups.sql', 'utf8');
  for (const table of ['accounts', 'players', 'registrations', 'consent_events']) assert.match(sql, new RegExp(`not exists \\(select 1 from learner_accounts\\.${table} `));
  assert.match(sql, /not exists \(select 1 from question_catalog\.administrators /);
  const fixed = readFileSync('supabase/migrations/20270103200000_unfinished_signups_review.sql', 'utf8');
  for (const table of ['accounts', 'players', 'registrations', 'consent_events']) assert.match(fixed, new RegExp(`not exists \\(select 1 from learner_accounts\\.${table} `));
  assert.match(fixed, /not exists \(select 1 from question_catalog\.administrators /);
  // Only a user made just now, or one already marked, is ever marked; opening a link marks nobody.
  assert.match(fixed, /u\.created_at > now\(\) - interval '10 minutes'/);
  assert.match(fixed, /after insert on learner_accounts\.accounts/);
  const server = readFileSync('supabase/functions/learner-account/index.mjs', 'utf8');
  assert.doesNotMatch(server, /noteSignup/);
});
