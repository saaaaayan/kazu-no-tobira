// Staging only. Node 22+. Never run with a production target or print access tokens.
// Usage: node scripts/configure-staging-auth.mjs [--apply]
// Set SUPABASE_ACCESS_TOKEN in a secure local environment, never in source or chat.
// Default is read-only. --apply patches only the explicitly listed Auth settings.
// Desired staging settings; read-only by default. Public test signup is required for flow testing.
const ref = 'tigjrzwwnqzqmwduaubm';
const endpoint = 'https://api.supabase.com/v1/projects/' + ref + '/config/auth';
const desired = Object.freeze({
  site_url: 'https://test-game.kazu-no-tobira.com',
  uri_allow_list: 'https://test-game.kazu-no-tobira.com/**,http://localhost:8081/**',
  external_email_enabled: true,
  disable_signup: false,
  mailer_autoconfirm: false,
  mailer_allow_unverified_email_sign_ins: false,
  password_min_length: 8,
  external_anonymous_users_enabled: false,
  external_phone_enabled: false,
  external_google_enabled: false,
  external_apple_enabled: false,
  refresh_token_rotation_enabled: true,
});
const args = process.argv.slice(2);
if (args.some(a => a !== '--apply') || args.length > 1) throw new Error('Only --apply is supported; project target is fixed.');
const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!token) throw new Error('A securely supplied Supabase Management API token is required.');
async function request(method, body) {
  const res = await fetch(endpoint, {
    method, redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    ...(body ? {body: JSON.stringify(body)} : {}),
  });
  if (!res.ok) throw new Error('Staging Auth management request failed: HTTP ' + res.status);
  return res.json();
}
const diff = actual => Object.fromEntries(Object.entries(desired).filter(([k,v])=>actual[k]!==v));
const before = await request('GET');
const changes = diff(before);
console.log(JSON.stringify({project: ref, mode: args.length ? 'apply' : 'read-only', pending: changes}, null, 2));
if (args.length) {
  if (Object.keys(changes).length) await request('PATCH', changes);
  const remaining = diff(await request('GET'));
  if (Object.keys(remaining).length) throw new Error('Staging Auth read-back verification failed: ' + Object.keys(remaining).join(', '));
  console.log('Staging Auth settings verified.');
}
