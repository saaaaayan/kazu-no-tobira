// Sign-up by mail link and what the server keeps about signed-in devices.
// Nothing here logs an address, a password or a date of birth.
//
// The account is created only when the person who received the mail sets a
// password on the linked page, agrees to the documents and says whether the
// account is for themself or for a family. Nobody is asked their age.

// The versions of the documents shown on the registration screen. The screen sends
// the versions it showed; anything else is refused so a changed text is read again.
export const DOCUMENT_VERSIONS = Object.freeze({ terms: 'draft-2026-12-31', privacy: 'draft-2026-12-31' });
// Attempts per hour. The overall limit holds even if a caller forges its address.
export const SIGNUP_LIMITS = Object.freeze({ mail: 3, address: 10, all: 60, burst: 15 });
// Auth limits sign-ups and reset mails from one source to 30 in five minutes, and
// every call from this server comes from one source. A confirmed address takes two
// calls, so half of that is allowed here.
export const BURST_SECONDS = 300;
// Per signed-in link user, per hour.
export const LINK_LIMIT = 30;
export const COMPLETE_LIMIT = 10;
// Every registration answer waits at least this long, so that a second call to
// Auth for a confirmed address is not visible. Provisional until measured on test.
export const MIN_ANSWER_MS = 1500;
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

// The school grade for a date of birth (SR-G10). A school year runs April to March in
// Japan and takes those born from April 2 to the next April 1.
const gradeOrder = ['preschool', 'e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'j1', 'j2', 'j3', 'h1', 'h2', 'h3', 'adult'];
export function standardGrade(birthDate, now = new Date()) {
  if (ageInJapan(birthDate, now) === null) return null;
  const [year, month, day] = birthDate.split('-').map(Number);
  const cohort = month > 4 || (month === 4 && day > 1) ? year : year - 1;
  const today = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const school = today.getUTCFullYear() - (today.getUTCMonth() < 3 ? 1 : 0);
  return gradeOrder[Math.min(Math.max(school - cohort - 6, 0), gradeOrder.length - 1)];
}
// A lower grade may be chosen for a child, never a higher one. 'other' is not a school grade.
export function gradeAbove(grade, birthDate, now = new Date()) {
  const standard = standardGrade(birthDate, now);
  return standard !== null && gradeOrder.indexOf(grade) > gradeOrder.indexOf(standard);
}

// REQ-0180: a new player starts on the island of the present school grade, or where the
// preparation quest recommends. Without a school grade (adults) that is the first island.
export function ownIsland(grade) {
  return gradeOrder.indexOf(grade) >= 0 && grade !== 'adult' ? grade : 'preschool';
}
// The first island is also what the quest recommends to someone who passes none.
export function needsQuest(startGrade, grade) {
  return startGrade !== 'preschool' && startGrade !== ownIsland(grade);
}

// The same pass rule as preparationOutcome on the screen (a test holds them together):
// three right within five, or the sixth and seventh right.
export function questPassed(answers) {
  let right = 0, wrong = 0;
  for (let i = 0; i < answers.length; i++) {
    if (answers[i]) right++; else wrong++;
    const passed = i < 5 ? right === 3 : answers[i] && i === 6;
    const failed = i < 5 ? wrong === 4 : !answers[i];
    if (passed || failed) return passed && i === answers.length - 1;
  }
  return false;
}

export const accountKinds = ['individual', 'family'];
const refusal = (status, code, error) => ({ status, body: { code, error } });
const reload = () => refusal(409, 'outdated_documents', '画面を読み込み直してから、もう一度お試しください。');
const validPassword = password => typeof password === 'string' && [...password].length >= 8 && new TextEncoder().encode(password).length <= 72;

export function registrationProblem(data) {
  // An old screen still sends a password here: it must be read again.
  if (data.password !== undefined || data.adult !== undefined) return reload();
  if (typeof data.email !== 'string' || data.email.length > 254 || !emailPattern.test(data.email)) {
    return refusal(400, 'invalid_credentials', 'メールアドレスを確認してください。');
  }
  return null;
}

export function completionProblem(data) {
  if (data.terms_version !== DOCUMENT_VERSIONS.terms || data.privacy_version !== DOCUMENT_VERSIONS.privacy) return reload();
  // A screen from before the choice does not say which: read it again.
  if (!accountKinds.includes(data.kind)) return reload();
  if (data.agree_terms !== true || data.confirm_privacy !== true) {
    return refusal(400, 'agreement_required', '利用規約への同意とプライバシーポリシーの確認が必要です。');
  }
  if (!validPassword(data.password)) return refusal(400, 'invalid_password', 'パスワードは8文字以上、UTF-8で72バイト以内にしてください。');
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

// A sign-up not finished within seven days is removed (owner, 2027-01-02). Only
// what noteSignup marked can be removed, and the database decides that; touching
// restarts the seven days and marks nobody. None of these may stop its request.
const aside = (pool, sql, values, what) => asLearnerApi(pool, null, c => c.query(sql, values))
  .catch(error => console.error(what, error?.code ?? error?.name));
export async function noteSignup(pool, userId) {
  await aside(pool, 'select learner_accounts.note_signup($1)', [userId], 'Sign-up not noted');
}
export async function touchSignup(pool, userId) {
  await aside(pool, 'select learner_accounts.touch_signup($1)', [userId], 'Sign-up not touched');
}
export async function purgeUnfinishedSignups(pool) {
  await aside(pool, 'select learner_accounts.purge_unfinished_signups(true)', undefined, 'Unfinished sign-ups were not removed');
}

const sent = () => ({ status: 200, body: { status: 'sent' } });
const unavailable = () => ({ status: 503, body: { error: 'ただいま接続できません。もう一度お試しください。' } });

// 32 random bytes, plus one of each kind of character a password rule may ask for.
// Nobody ever learns it: the person sets their own on the linked page.
function throwawayPassword() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') + 'aA1!';
}

// Asks Auth to send one mail: a confirmation to a new or unconfirmed address, a
// password reset to a confirmed one. Records nothing. The answer is the same
// whichever it was, and also when Auth says too many mails were asked for.
export async function register(data, { pool, fetcher = fetch, backend, key, origin, address, hash,
  now = () => Date.now(), sleep = ms => new Promise(done => setTimeout(done, ms)) }) {
  const problem = registrationProblem(data);
  if (problem) return problem;
  const mail = 'mail:' + await hash('mail:' + data.email.toLowerCase());
  const buckets = [
    ['all:', SIGNUP_LIMITS.all],
    ['all:', SIGNUP_LIMITS.burst, BURST_SECONDS],
    ['address:' + await hash('address:' + address), SIGNUP_LIMITS.address],
    [mail, SIGNUP_LIMITS.mail],
    [mail, 1, MAIL_COOLDOWN_SECONDS],
  ];
  if (await overLimit(pool, buckets)) return refusal(429, 'rate_limited', '少し時間をおいて、もう一度お試しください。');
  const started = now();
  // First whoever is signing up again keeps their days, then the overdue ones go.
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data.email.toLowerCase()))), byte => byte.toString(16).padStart(2, '0')).join('');
  await aside(pool, 'select learner_accounts.touch_signup_email($1)', [digest], 'Sign-up not touched');
  await purgeUnfinishedSignups(pool);
  const redirect = '?redirect_to=' + encodeURIComponent((origin === 'https://saaaaayan.github.io' ? 'https://game.kazu-no-tobira.com' : origin) + '/account/');
  const call = async (path, payload) => {
    const response = await fetcher(backend + path + redirect, {
      method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(10000),
    });
    const result = await response.json().catch(() => ({}));
    return { response, result, code: result.error_code ?? result.code };
  };
  // Status and code only: the message from Auth can contain the address.
  const note = (what, status, code) => console.error(what, status, typeof code === 'string' ? code : '');
  const answer = async result => {
    const wait = MIN_ANSWER_MS - (now() - started);
    if (wait > 0) await sleep(wait);
    return result;
  };
  const resetInstead = async () => {
    try {
      const { response, code } = await call('/auth/v1/recover', { email: data.email });
      if (!response.ok) note('Reset mail refused by Auth', response.status, code);
    } catch { note('Reset mail not requested', 0, ''); }
    return answer(sent());
  };
  const { response, result, code } = await call('/auth/v1/signup', { email: data.email, password: throwawayPassword() });
  if (!response.ok) {
    if (code === 'user_already_exists') return resetInstead();
    note('Sign-up refused by Auth', response.status, code);
    if (response.status === 429) return answer(sent());
    return answer(response.status >= 500 ? unavailable() : refusal(400, 'signup_refused', '登録できませんでした。入力内容を確認してください。'));
  }
  // A session here means email confirmation is switched off. Do not keep it.
  if (result.access_token) {
    await fetcher(backend + '/auth/v1/logout?scope=global', { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + result.access_token }, signal: AbortSignal.timeout(5000) }).catch(() => null);
    console.error('Sign-up returned a session; email confirmation must be on');
    return answer(unavailable());
  }
  // Auth answers a confirmed address with a placeholder user that has no identities.
  const user = result.user ?? result;
  if (!uuid.test(user.id ?? '') || !Array.isArray(user.identities) || !user.identities.length) return resetInstead();
  await noteSignup(pool, user.id);
  return answer(sent());
}

// Writes the account and what was agreed to, in the caller's transaction, after
// the password was set and every sign-in ended. False if an account exists.
export async function createAccount(c, userId, kind) {
  const made = await c.query("insert into learner_accounts.accounts(user_id,membership,kind) values($1,'free',$2) on conflict(user_id) do nothing", [userId, kind]);
  if (!made.rowCount) return false;
  // The versions agreed to are kept here; the column names are from the first design.
  await c.query(
    `insert into learner_accounts.registrations(user_id,terms_version,privacy_version,observation,expires_at)
     values($1,$2,$3,false,now())
     on conflict(user_id) do update set terms_version=excluded.terms_version,
       privacy_version=excluded.privacy_version,observation=false,expires_at=excluded.expires_at`,
    [userId, DOCUMENT_VERSIONS.terms, DOCUMENT_VERSIONS.privacy]);
  for (const [item, kind, version] of [['terms', 'required', DOCUMENT_VERSIONS.terms], ['privacy', 'confirmed', DOCUMENT_VERSIONS.privacy]]) {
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
