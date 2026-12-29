import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { allowedOrigins } from '../server/environment.mjs';
import { createSupabaseOwnerAuth } from '../server/supabase-owner-auth.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writePagesAdminEntry } from '../scripts/pages-admin-entry.mjs';
import { buildLearnerAccount } from '../scripts/build-learner-account.mjs';
import { developmentText, localizePreview } from '../scripts/development-preview.mjs';
import { coordinates } from '../scripts/release-environment.mjs';

const origin = 'http://localhost:8081';
const url = 'https://' + 'a'.repeat(20) + '.supabase.co';
const key = 'sb_publishable_' + 'fixture';
const env = {KAZU_WEB_ORIGIN:origin, KAZU_SUPABASE_URL:url, KAZU_DEV_PUBLISHABLE_KEY:key};

test('explicit development origin replaces defaults and cannot include a path', () => {
  const defaults = new Set(['https://example.org']);
  assert.equal(allowedOrigins(undefined, defaults), defaults);
  assert.deepEqual([...allowedOrigins(origin, defaults)], [origin]);
  for (const value of ['*', '', origin + '/', 'http://example.org', 'null']) {
    assert.throws(() => allowedOrigins(value, defaults));
  }
});

test('only the dedicated development site is accepted as a hosted origin', () => {
  assert.doesNotThrow(() => developmentText({...env,KAZU_WEB_ORIGIN:'https://dev-game.kazu-no-tobira.com'}));
  const hosted = developmentText({...env,KAZU_WEB_ORIGIN:'https://dev-game.kazu-no-tobira.com'});
  assert.equal(hosted('https://game.kazu-no-tobira.com/a'), 'https://dev-game.kazu-no-tobira.com/a');
  for (const value of ['https://game.kazu-no-tobira.com','https://test-game.kazu-no-tobira.com','https://example.org']) {
    assert.throws(() => developmentText({...env,KAZU_WEB_ORIGIN:value}));
  }
});

test('development export changes client, redirects, origin checks and CSP together', () => {
  const transform = developmentText(env);
  for (const name of ['learnerAccount','guestActivity','onlineReview']) {
    const source = readFileSync(new URL('../src/domain/' + name + '.web.ts', import.meta.url), 'utf8');
    const result = transform(source);
    assert.ok(result.includes(url) && result.includes(key));
    if (name !== 'onlineReview') assert.ok(result.includes(origin));
  }
  const html = transform(readFileSync(new URL('../account/index.html', import.meta.url), 'utf8'));
  assert.ok(html.includes(url + '/auth/v1/') && html.includes(url + '/functions/v1/learner-account'));
  for (const field of Object.keys(env)) assert.throws(() => developmentText({...env,[field]:undefined}));
  assert.throws(() => developmentText({...env,KAZU_DEV_PUBLISHABLE_KEY:coordinates[1][0]}));
  assert.throws(() => developmentText({...env,KAZU_SUPABASE_URL:'https://' + coordinates[0][0] + '.supabase.co'}));
});

test('owner auth uses the configured project and rejects malformed endpoints', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => new Response(null, {status:401}));
  await createSupabaseOwnerAuth(key, () => false, url).login({email:'',password:''});
  assert.equal(request.mock.calls[0].arguments[0], url + '/auth/v1/token?grant_type=password');
  assert.throws(() => createSupabaseOwnerAuth(key, () => false, url + '/other'));
});

test('local preview updates all CSP entries and both account copies', t => {
  const root = mkdtempSync(join(tmpdir(),'local-preview-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  const version = 'b'.repeat(40);
  writeFileSync(join(root,'index.html'), '<head></head>');
  writePagesAdminEntry(root);
  buildLearnerAccount(root, {enabled:true,registrationTest:true,version});
  writeFileSync(join(root,'entry.js'),readFileSync(new URL('../src/domain/guestActivity.web.ts',import.meta.url)));
  localizePreview(root,'entry.js',version,developmentText(env));
  for (const dir of ['', 'admin', 'account', 'account/' + version]) {
    const html = readFileSync(join(root,dir,'index.html'),'utf8');
    assert.ok(html.includes('connect-src') && html.includes(url));
  }
  for (const file of ['entry.js','account/client.mjs','account/' + version + '/client.mjs']) {
    const client = readFileSync(join(root,file),'utf8');
    assert.ok(client.includes(key) && client.includes(url) && client.includes(origin));
  }
});

test('関数は自分のプロジェクトとDBが一致しないと起動しない', async () => {
  const { assertOwnProject } = await import('../server/environment.mjs');
  const ref = 'a'.repeat(20);
  const env = (over = {}) => new Map(Object.entries({
    SUPABASE_URL: `https://${ref}.supabase.co`,
    DENO_DEPLOYMENT_ID: `${ref}_fn_1`,
    SUPABASE_DB_URL: `postgresql://postgres:x@db.${ref}.supabase.co:5432/postgres`,
    ...over,
  }));
  assertOwnProject(env());
  assertOwnProject(env({ SUPABASE_DB_URL: `postgresql://postgres.${ref}:x@aws-0-x.pooler.supabase.com:6543/postgres` }));
  const other = 'b'.repeat(20);
  for (const over of [
    { DENO_DEPLOYMENT_ID: `${other}_fn_1` },
    { SUPABASE_DB_URL: `postgresql://postgres:x@db.${other}.supabase.co:5432/postgres` },
    { SUPABASE_DB_URL: `postgresql://postgres.${other}:x@aws-0-x.pooler.supabase.com:6543/postgres` },
    { SUPABASE_DB_URL: 'not a url' },
    { SUPABASE_URL: 'http://localhost:54321' },
  ]) assert.throws(() => assertOwnProject(env(over)));
});
