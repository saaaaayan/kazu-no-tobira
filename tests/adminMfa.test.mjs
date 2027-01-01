import assert from 'node:assert/strict';
import test from 'node:test';
import { createSupabaseOwnerAuth, requiresAdminMfa } from '../server/supabase-owner-auth.mjs';
import { onlineQuestionReview } from '../server/online-question-review.mjs';
import { createAdminMfa, loginLevel } from '../src/domain/adminMfa.ts';

const session_id = '12345678-1234-1234-1234-123456789012';
const tokenAt = aal => 'header.' + Buffer.from(JSON.stringify({ session_id, aal })).toString('base64url') + '.signature';
const registered = [{ id: 'f1', factor_type: 'totp', status: 'verified' }];
const origin = 'https://saaaaayan.github.io';

test('the setting is off only when unset or "off"', () => {
  assert.equal(requiresAdminMfa(undefined), false);
  assert.equal(requiresAdminMfa(''), false);
  assert.equal(requiresAdminMfa('off'), false);
  assert.equal(requiresAdminMfa(' OFF\n'), false);
  assert.equal(requiresAdminMfa('required'), true);
  assert.equal(requiresAdminMfa('requierd'), true);
});

function setup(t, requireMfa, factors, { administrator = true } = {}) {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ id: 'owner-id', factors }));
  const auth = createSupabaseOwnerAuth('sb_publishable_test', async () => administrator, undefined, { requireMfa });
  let reads = 0;
  const handler = onlineQuestionReview({ auth, store: { async list() { reads++; return { rows: [] }; } } });
  const call = async (path, aal, method = 'GET') => {
    const response = await handler(new Request('https://api.example/functions/v1/question-admin/' + path,
      { method, headers: { Origin: origin, Authorization: 'Bearer ' + tokenAt(aal) } }));
    return { status: response.status, body: await response.json() };
  };
  return { auth, call, reads: () => reads };
}

test('where 6 digits are not required, the password login keeps working, with or without a registration', async t => {
  const { call, reads } = setup(t, false, registered);
  assert.deepEqual((await call('session', 'aal1')).body, { role: 'question_admin', mfaRequired: false });
  assert.equal((await call('questions', 'aal1')).status, 200);
  assert.equal(reads(), 1);
});

test('where required, a login without the 6 digits reaches nothing but logout', async t => {
  const { call, reads, auth } = setup(t, true, registered);
  for (const path of ['session', 'questions', 'learners', 'export.json']) {
    const refused = await call(path, 'aal1');
    assert.equal(refused.status, 403);
    assert.equal(refused.body.code, 'mfa_required');
  }
  assert.equal((await call('reviews', 'aal1', 'POST')).status, 403);
  assert.equal(reads(), 0);
  assert.equal(await auth.validate({ providerToken: tokenAt('aal1'), subject: 'owner-id', sessionId: session_id }), false);
  assert.equal((await call('logout', 'aal1', 'POST')).status, 200);
  assert.deepEqual((await call('session', 'aal2')).body, { role: 'question_admin', mfaRequired: true });
  assert.equal((await call('questions', 'aal2')).status, 200);
});

test('where required, an old aal2 key stops working once the registration is removed', async t => {
  const { call } = setup(t, true, []);
  assert.equal((await call('questions', 'aal2')).status, 403);
});

test('someone who is not an administrator is not told about the 6 digits', async t => {
  const { call } = setup(t, true, registered, { administrator: false });
  const refused = await call('session', 'aal1');
  assert.equal(refused.status, 403);
  assert.equal(refused.body.code, undefined);
});

function fakeAuth(factors) {
  const calls = [];
  const mfa = createAdminMfa('https://auth.test/auth/v1', 'key', async (url, options) => {
    const path = url.slice('https://auth.test/auth/v1'.length);
    calls.push(options.method + ' ' + path);
    if (path === '/user') return Response.json({ factors });
    if (options.method === 'DELETE') return Response.json({ id: 'old' });
    if (path === '/factors') return Response.json({ id: 'new', totp: { qr_code: '<svg/>', secret: 'TESTONLY' } });
    if (path.endsWith('/challenge')) return Response.json({ id: 'c1' });
    const { challenge_id, code } = JSON.parse(options.body);
    assert.equal(challenge_id, 'c1');
    return code === '123456' ? Response.json({ access_token: tokenAt('aal2'), refresh_token: 'r' })
      : Response.json({ error_code: 'mfa_verification_failed' }, { status: 422 });
  });
  return { mfa, calls };
}

test('registration drops an unconfirmed attempt first and returns a QR image', async () => {
  const { mfa, calls } = fakeAuth([{ id: 'old', factor_type: 'totp', status: 'unverified' }, ...registered]);
  const result = await mfa.enroll('t', 'issuer');
  assert.deepEqual(calls, ['GET /user', 'DELETE /factors/old', 'POST /factors']);
  assert.equal(result.factorId, 'new');
  assert.equal(result.qr, 'data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E');
});

test('correct 6 digits return a level 2 login, wrong ones explain themselves', async () => {
  const { mfa, calls } = fakeAuth(registered);
  assert.equal(loginLevel((await mfa.verify('t', 'f1', '123456')).access_token), 'aal2');
  await assert.rejects(mfa.verify('t', 'f1', '000000'), /6桁が違います/);
  const before = calls.length;
  await assert.rejects(mfa.verify('t', 'f1', '12'), /6桁の数字/);
  assert.equal(calls.length, before);
  assert.equal(loginLevel('not-a-token'), '');
});
