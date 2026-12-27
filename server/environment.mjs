// A configured origin replaces the hosted defaults. Never reflect arbitrary origins.
export function allowedOrigins(value, defaults) {
  if (value === undefined) return defaults;
  const url = new URL(value);
  if (url.origin !== value || !(url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))) {
    throw new Error('Expected an exact HTTPS or local development origin.');
  }
  return new Set([value]);
}

export function projectHost(url) {
  if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)) {
    throw new Error('Expected a hosted Supabase project URL.');
  }
  return new URL(url).hostname;
}

// Edge Functions fail closed unless the runtime, API and database all belong to one project.
export function assertOwnProject(env) {
  const host = projectHost(env.get('SUPABASE_URL') ?? '');
  const ref = host.split('.')[0];
  if (!(env.get('DENO_DEPLOYMENT_ID') ?? '').startsWith(ref + '_')) {
    throw new Error('Project mismatch; API disabled.');
  }
  let db;
  // The parse error would echo the connection string, so it is replaced.
  try { db = new URL(env.get('SUPABASE_DB_URL') ?? ''); } catch { throw new Error('Database mismatch; API disabled.'); }
  const direct = db.hostname === 'db.' + host;
  const pooler = db.hostname.endsWith('.pooler.supabase.com') && db.username.endsWith('.' + ref);
  if (!['postgres:', 'postgresql:'].includes(db.protocol) || !(direct || pooler)) {
    throw new Error('Database mismatch; API disabled.');
  }
}
