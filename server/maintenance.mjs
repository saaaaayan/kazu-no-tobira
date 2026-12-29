// Maintenance switch for releases that stop the service. The value lives in the
// function secrets (never in the database) so it keeps working while the
// database is restored. It is read on every request.
//   KAZU_MAINTENANCE          closing | stopped, optionally "|<ISO time of the planned resume>"
//   KAZU_MAINTENANCE_OWNER_ID comma-separated Auth user ids allowed through for the
//                             owner's check: the owner's administrator and test learner
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isoTime = /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?(?:Z|[+-]\d\d:\d\d)$/;

export function maintenanceState(env) {
  let raw;
  // A setting that cannot be read is not a reason to stay open.
  try { raw = (env.get('KAZU_MAINTENANCE') ?? '').trim(); } catch { return { mode: 'stopped' }; }
  if (!raw) return { mode: 'open' };
  const [word, until = ''] = raw.split('|').map(part => part.trim());
  // Any unrecognised non-empty value stops the service rather than leaving it open.
  const mode = word === 'closing' ? 'closing' : 'stopped';
  return isoTime.test(until) && Number.isFinite(Date.parse(until)) ? { mode, resume: until } : { mode };
}

// Only the Auth server decides who the bearer is. An empty list, any malformed
// entry, a missing token or an unreachable Auth server all refuse everyone.
export async function isMaintenanceOwner(authorization, { env, backend, key, fetcher = fetch }) {
  if (!/^Bearer [\w.-]{1,8192}$/i.test(authorization ?? '')) return false;
  try {
    const owners = (env.get('KAZU_MAINTENANCE_OWNER_ID') ?? '').split(',').map(id => id.trim().toLowerCase());
    if (!owners.every(id => uuid.test(id))) return false;
    const response = await fetcher(backend + '/auth/v1/user', {
      headers: { apikey: key, Authorization: authorization }, signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return false;
    const user = await response.json();
    return owners.includes(String(user.id ?? '').toLowerCase()) && Boolean(user.email_confirmed_at) && !user.is_anonymous;
  } catch { return false; }
}

export async function maintenanceGate(request, options) {
  const state = maintenanceState(options.env);
  const owner = state.mode !== 'open' &&
    await isMaintenanceOwner(request.headers.get('authorization'), options);
  const mode = owner ? 'open' : state.mode;
  const stopped = { code: 'maintenance', error: 'メンテナンス中', ...(state.resume ? { resume: state.resume } : {}) };
  return {
    mode,
    owner,
    stopped: mode === 'stopped' ? stopped : null,
    status: mode === 'stopped' ? 503 : 200,
    body: mode === 'stopped' ? stopped
      : { maintenance: mode, ...(owner ? { owner: true } : {}), ...(state.resume && !owner ? { resume: state.resume } : {}) },
  };
}

export const isStatusRequest = request =>
  request.method === 'GET' && new URL(request.url).searchParams.get('status') === 'maintenance';
