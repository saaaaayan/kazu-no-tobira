import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { stripTypeScriptTypes } from 'node:module';

function load(fetchStub, hostname = 'dev-game.kazu-no-tobira.com') {
  const source = readFileSync(new URL('../src/domain/onlineReview.web.ts', import.meta.url), 'utf8');
  const code = stripTypeScriptTypes(source)
    .replace(/^import .*$/m, "const reportMaintenanceRefusal = () => {};")
    .replace(/^export /gm, '');
  return new Function('process', 'fetch', 'window', code + '\nreturn { onlineReviewLogin, onlineReviewFetch, onlineBankFetch, clearOnlineSession };')({ env: {} }, fetchStub, { location: { hostname } });
}
const reply = body => new Response(JSON.stringify(body), { status: 200 });

test('the admin login is renewed before its key runs out, once for requests made together', async () => {
  const calls = [];
  const api = load(async (url, options) => {
    calls.push([url, options.headers.Authorization, options.body]);
    if (url.includes('grant_type=password')) return reply({ access_token: 'first', refresh_token: 'r1', expires_in: 1 });
    if (url.includes('grant_type=refresh_token')) return reply({ access_token: 'second', refresh_token: 'r2', expires_in: 3600 });
    return reply({ role: 'question_admin' });
  });
  await api.onlineReviewLogin({ email: 'a@example.test', password: 'test' });
  await Promise.all([api.onlineReviewFetch('checks'), api.onlineBankFetch('e1.n01')]);
  assert.equal(calls.filter(call => call[0].includes('refresh_token')).length, 1);
  assert.deepEqual(calls.slice(-2).map(call => call[1]), ['Bearer second', 'Bearer second']);
  api.clearOnlineSession();
  assert.equal((await api.onlineReviewFetch('checks')).status, 401);
});

test('the production login is not renewed', async () => {
  const urls = [];
  const api = load(async url => {
    urls.push(url);
    return reply(url.includes('grant_type=password') ? { access_token: 'first', refresh_token: 'r1', expires_in: 1 } : { role: 'question_admin' });
  }, 'game.kazu-no-tobira.com');
  await api.onlineReviewLogin({ email: 'a@example.test', password: 'test' });
  await api.onlineReviewFetch('checks');
  assert.equal(urls.filter(url => url.includes('refresh_token')).length, 0);
});
