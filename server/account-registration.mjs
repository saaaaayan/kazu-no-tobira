// Sign-up with an age check and recorded agreements, and what the server keeps
// about signed-in devices. Nothing here logs an address, a password or a date of birth.

// The versions of the documents shown on the sign-up screen. The screen sends
// the versions it showed; anything else is refused so a changed text is read again.
export const DOCUMENT_VERSIONS = Object.freeze({ terms: 'draft-2026-12-31', privacy: 'draft-2026-12-31' });
export const ADULT_AGE = 18;
export const REGISTRATION_DAYS = 7;
// Attempts per hour. The overall limit holds even if a caller forges its address.
export const SIGNUP_LIMITS = Object.freeze({ mail: 3, address: 10, all: 60 });
// One attempt per address in this time, which is how often Auth sends a mail to
// it. Without it, Auth's own 429 would differ between new and registered addresses.
export const MAIL_COOLDOWN_SECONDS = 60;

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Age in full years on today's date in Japan. null for anything that is not a real past date.
export function ageInJapan(birthDate, now = new Date()) {
  const match = typeof birthDate === 'string' && birthDate.match(/^(\d{4})-(\d\d)-(\d\d)$/);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const born = new Date(Date.UTC(year, month - 1, day));
  if (born.getUTCFullYear() !== year || born.getUTCMonth() !== month - 1 || born.getUTCDate() !== day) return null;
  const today = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const before = today.getUTCMonth() + 1 < month || (today.getUTCMonth() + 1 === month && today.getUTCDate() < day);
  const age = today.getUTCFullYear() - year - (before ? 1 : 0);
  return age >= 0 && age <= 130 ? age : null;
}

export function registrationProblem(data, now = new Date()) {
  const age = ageInJapan(data.birth_date, now);
  if (age === null) return { status: 400, body: { code: 'invalid_birth_date', error: '生年月日を確認してください。' } };
  if (age < ADULT_AGE) return { status: 403, body: { code: 'under_age', error: '保護者の方にお願いしてください。' } };
  if (data.terms_version !== DOCUMENT_VERSIONS.terms || data.privacy_version !== DOCUMENT_VERSIONS.privacy) {
    return { status: 409, body: { code: 'outdated_documents', error: '画面を読み込み直してから、もう一度お試しください。' } };
  }
  if (data.agree_terms !== true || data.confirm_privacy !== true || typeof data.observation !== 'boolean') {
    return { status: 400, body: { code: 'agreement_required', error: '利用規約への同意とプライバシーポリシーの確認が必要です。' } };
  }
  const { email, password } = data;
  if (typeof email !== 'string' || email.length > 254 || !emailPattern.test(email) ||
      typeof password !== 'string' || [...password].length < 8 || new TextEncoder().encode(password).length > 72) {
    return { status: 400, body: { code: 'invalid_credentials', error: 'メールアドレスとパスワードを確認してください。' } };
  }
  return null;
}

// The connection role is narrowed to kazu_learner_api for every statement.
// user is null before anyone is signed in; then only the counters are reachable.
async function asLearnerApi(pool, user, work) {
  const c = await pool.connect();
  let broken = false;
  try {
    await c.query('begin');
    await c.query("set local statement_timeout = '5s'");
    await c.query('set local role kazu_learner_api');
    await c.query("select set_config('kazu.learner_user_id',$1,true)", [user ?? '']);
    const result = await work(c);
    await c.query('commit');
    return result;
  } catch (error) {
    try { await c.query('rollback'); } catch { broken = true; }
    throw error;
  } finally { c.release(broken); }
}

// Counts this attempt and reports whether any of its limits is already used up.
export async function overLimit(pool, buckets) {
  return asLearnerApi(pool, null, async c => {
    await c.query("delete from learner_accounts.rate_events where at < now() - interval '1 day'");
    let over = false;
    // A fixed order, so two attempts cannot wait on each other.
    for (const [bucket, limit, seconds = 3600] of buckets) {
      await c.query('select pg_advisory_xact_lock(hashtextextended($1,518203))', [bucket]);
      const used = await c.query('select count(*)::integer as n from learner_accounts.rate_events where bucket=$1 and at > now() - make_interval(secs => $2)', [bucket, seconds]);
      over ||= used.rows[0].n >= limit;
    }
    // A refused attempt is not counted, so waiting an hour is always enough.
    if (!over) for (const bucket of new Set(buckets.map(([name]) => name))) await c.query('insert into learner_accounts.rate_events(bucket) values($1)', [bucket]);
    return over;
  });
}

const sent = () => ({ status: 200, body: { status: 'sent' } });
const unavailable = () => ({ status: 503, body: { error: 'ただいま接続できません。もう一度お試しください。' } });

// The only way to sign up: the server checks the age and the agreements, asks
// Auth to create the user and records the result. The answer is the same whether
// or not the address was already registered.
export async function register(data, { pool, fetcher = fetch, backend, key, origin, address, hash, now = new Date() }) {
  const problem = registrationProblem(data, now);
  if (problem) return problem;
  const mail = 'mail:' + await hash('mail:' + data.email.toLowerCase());
  const buckets = [
    ['all:', SIGNUP_LIMITS.all],
    ['address:' + await hash('address:' + address), SIGNUP_LIMITS.address],
    [mail, SIGNUP_LIMITS.mail],
    [mail, 1, MAIL_COOLDOWN_SECONDS],
  ];
  const tooMany = { status: 429, body: { code: 'rate_limited', error: '少し時間をおいて、もう一度お試しください。' } };
  if (await overLimit(pool, buckets)) return tooMany;
  const redirect = encodeURIComponent((origin === 'https://saaaaayan.github.io' ? 'https://game.kazu-no-tobira.com' : origin) + '/account/');
  const response = await fetcher(backend + '/auth/v1/signup?redirect_to=' + redirect, {
    method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: data.email, password: data.password }), signal: AbortSignal.timeout(10000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code = result.error_code ?? result.code;
    if (code === 'user_already_exists') return sent();
    if (response.status === 429) return tooMany;
    if (code === 'weak_password') return { status: 400, body: { code: 'invalid_credentials', error: 'このパスワードは使えません。別のパスワードにしてください。' } };
    // Status and code only: the message from Auth can contain the address.
    console.error('Sign-up refused by Auth', response.status, typeof code === 'string' ? code : '');
    return response.status >= 500 ? unavailable() : { status: 400, body: { code: 'signup_refused', error: '登録できませんでした。入力内容を確認してください。' } };
  }
  // A session here means email confirmation is switched off. Do not keep it.
  if (result.access_token) {
    await fetcher(backend + '/auth/v1/logout?scope=global', { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + result.access_token }, signal: AbortSignal.timeout(5000) }).catch(() => null);
    console.error('Sign-up returned a session; email confirmation must be on');
    return unavailable();
  }
  const user = result.user ?? result;
  // Auth answers an address that is already registered with a placeholder user
  // that has no identities. Nothing is recorded for it.
  if (!uuid.test(user.id ?? '') || !Array.isArray(user.identities) || !user.identities.length) return sent();
  await asLearnerApi(pool, user.id, c => c.query(
    `insert into learner_accounts.registrations(user_id,terms_version,privacy_version,observation,expires_at)
     values($1,$2,$3,$4,now()+make_interval(days => $5))
     on conflict(user_id) do update set adult_confirmed_at=now(),terms_version=excluded.terms_version,
       privacy_version=excluded.privacy_version,observation=excluded.observation,expires_at=excluded.expires_at
     where learner_accounts.registrations.expires_at<=now()`,
    [user.id, data.terms_version, data.privacy_version, data.observation, REGISTRATION_DAYS]));
  return sent();
}

// Creates the account only for a user who signed up through register. Returns
// false for one that did not: such a user can do nothing.
export async function createAccount(c, userId) {
  const found = await c.query('select terms_version,privacy_version,observation from learner_accounts.registrations where user_id=$1 and expires_at>now()', [userId]);
  const registration = found.rows[0];
  if (!registration) return false;
  await c.query("insert into learner_accounts.accounts(user_id,membership) values($1,'free') on conflict(user_id) do nothing", [userId]);
  const items = [['terms', 'required', registration.terms_version], ['privacy', 'confirmed', registration.privacy_version]];
  if (registration.observation) items.push(['observation', 'optional', registration.privacy_version]);
  for (const [item, kind, version] of items) {
    await c.query('insert into learner_accounts.agreements(user_id,item,kind,version) values($1,$2,$3,$4) on conflict(user_id,item,version) do nothing', [userId, item, kind, version]);
  }
  return true;
}

// liveSessions is read by the caller with the connection role, because
// Auth's own row protection may hide its sessions from the narrowed role.
export async function noteSession(c, identity, liveSessions) {
  // Rows for sessions that Auth has ended are no longer needed.
  await c.query('delete from learner_accounts.sessions where user_id=$1 and not (session_id=any($2::uuid[]))', [identity.id, liveSessions]);
  await c.query('insert into learner_accounts.sessions(session_id,user_id) values($1,$2) on conflict(session_id) do update set last_seen_at=now()', [identity.session, identity.id]);
}

// A change of player starts a new generation: later stages refuse answers sent for the old one.
export async function noteSelectedPlayer(c, identity, playerId) {
  await c.query(`insert into learner_accounts.sessions(session_id,user_id,player_id) values($1,$2,$3)
    on conflict(session_id) do update set player_id=excluded.player_id,generation=learner_accounts.sessions.generation+1,last_seen_at=now()`,
    [identity.session, identity.id, playerId]);
}

// Ends every other device's sign-in and whatever it had been allowed to do.
export async function revokeOtherSessions(c, identity) {
  await c.query('update learner_accounts.accounts set auth_generation=auth_generation+1 where user_id=$1', [identity.id]);
  await c.query('delete from learner_accounts.sessions where user_id=$1 and session_id<>$2', [identity.id, identity.session]);
  await c.query('delete from learner_accounts.enrollment_permits where user_id=$1 and session_id<>$2', [identity.id, identity.session]);
}
