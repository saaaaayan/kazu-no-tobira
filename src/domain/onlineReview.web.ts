import { reportMaintenanceRefusal } from './gameMaintenance';
import { createAdminMfa, type MfaTokens } from './adminMfa';
const backend = 'https://jxitjcfgavemddlbygzx.supabase.co';
const publicKey = 'sb_publishable_RS7TMRvjDnDhUpxlKBJ3sA_-hmDryOT';

export const onlineReview = process.env.EXPO_PUBLIC_KAZU_ONLINE_REVIEW === '1';
// Production keeps both keys in memory only: closing or reloading the page ends the login.
// The development and test sites also save them in this browser, so the login stays until logout.
type Login = { token: string; refresh?: string; expiresAt: number };
let login: Login | undefined;
let renewing: Promise<void> | undefined;
// A password login still waiting for its 6 digits. Kept in memory only, on every site.
let pending: string | undefined;
export const adminMfa = createAdminMfa(backend + '/auth/v1', publicKey);

export const keepsLogin = () => typeof window !== 'undefined' && /^(dev|test)-game\./.test(window.location.hostname);
const storageKey = 'kazu-admin-login-v1';

function savedLogin(): Login | undefined {
  if (!keepsLogin()) return undefined;
  try {
    const value = JSON.parse(window.localStorage.getItem(storageKey) ?? '') as Partial<Login>;
    return typeof value.token === 'string' && typeof value.refresh === 'string' && typeof value.expiresAt === 'number'
      ? value as Login : undefined;
  } catch { return undefined; }
}

function setLogin(value: Login) {
  login = value;
  if (!keepsLogin()) return;
  // A browser that refuses to save still stays logged in until the page is closed.
  try { window.localStorage.setItem(storageKey, JSON.stringify(value)); } catch {}
}

export function clearOnlineSession() {
  login = undefined;
  if (keepsLogin()) try { window.localStorage.removeItem(storageKey); } catch {}
}

type TokenResponse = { access_token?: string; refresh_token?: string; expires_in?: number };
const loginFrom = (result: TokenResponse & { access_token: string }): Login => ({ token: result.access_token,
  refresh: result.refresh_token, expiresAt: Date.now() + (Number(result.expires_in) || 3600) * 1000 });

async function renew() {
  // Another tab may have renewed already; a renewal key that was used must not be sent again.
  const saved = savedLogin();
  if (saved && saved.refresh !== login?.refresh) login = saved;
  const current = login;
  if (!current?.refresh || Date.now() <= current.expiresAt - 120_000) return;
  try {
    const response = await fetch(backend + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { apikey: publicKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: current.refresh }),
      credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return;
    const result: TokenResponse = await response.json();
    // A logout or a new login while waiting wins over this answer.
    if (result.access_token && login === current) setLogin(loginFrom({ ...result, access_token: result.access_token }));
  } catch {
    // A lost connection leaves the current key; the next request tries again.
  }
}

// The login key lasts about an hour. The development and test sites renew it shortly before that, so a long
// check is not cut off. Production does not: its login ends when the key does.
async function accessToken() {
  if (keepsLogin() && login?.refresh && Date.now() > login.expiresAt - 120_000) {
    // One renewal at a time: a renewal key can be used only once.
    // The browser lock makes other tabs wait their turn as well.
    const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
    renewing ??= Promise.resolve(locks ? locks.request(storageKey, renew) : renew()).finally(() => { renewing = undefined; });
    await renewing;
  }
  return login?.token;
}

function reviewFetch(path: string, accessToken: string, body?: unknown, signal?: AbortSignal) {
  const headers: Record<string, string> = { apikey: publicKey, Authorization: 'Bearer ' + accessToken };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(backend + '/functions/v1/question-admin/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: signal ?? AbortSignal.timeout(30000),
    credentials: 'omit', cache: 'no-store', redirect: 'error',
  });
}

// A refusal because of the maintenance switch brings up the stop screen at once.
const watched = (response: Response) => { reportMaintenanceRefusal(response.status); return response; };

export async function onlineReviewFetch(path: string, body?: unknown, signal?: AbortSignal) {
  const token = await accessToken();
  if (!token) return new Response('{}', { status: 401 });
  return reviewFetch(path, token, body, signal).then(watched);
}

// askCode shows the 6-digit step where this environment does not require it (to try it out).
// True: the password was right and the 6 digits are still needed.
export async function onlineReviewLogin(credentials: { email: string; password: string }, askCode = false) {
  cancelCodeStep();
  const response = await fetch(backend + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { apikey: publicKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
    credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  if (response.status === 429) throw new Error('少し時間をおいてから、もう一度お試しください。');
  if (!response.ok) throw new Error('メールアドレスとパスワードを確認してください。');
  const result: TokenResponse = await response.json();
  if (!result.access_token) throw new Error('認証情報を確認できませんでした。');
  if (await checkAdministrator(result.access_token) === 'code' || askCode) { pending = result.access_token; return true; }
  setLogin(loginFrom({ ...result, access_token: result.access_token }));
  return false;
}

async function checkAdministrator(token: string) {
  const session = await reviewFetch('session', token);
  const answer: { role?: string; code?: string } = await session.json().catch(() => ({}));
  if (session.status === 403 && answer.code === 'mfa_required') return 'code';
  if (session.status === 403) throw new Error('このアカウントには管理者権限がありません。');
  if (!session.ok) throw new Error('管理者の権限確認に失敗しました。');
  if (answer.role !== 'question_admin') throw new Error('このアカウントには管理者権限がありません。');
  return 'ready';
}

// The key the 6-digit screen works with.
export const adminMfaToken = async () => pending ?? await accessToken();

// Takes the keys returned for correct 6 digits as the login.
export async function acceptMfaTokens(tokens: MfaTokens) {
  // The 6 digits are already accepted. If the check below fails, the screen can try again with this key.
  if (pending) pending = tokens.access_token;
  if (await checkAdministrator(tokens.access_token) !== 'ready') throw new Error('6桁の確認ができませんでした。');
  pending = undefined;
  setLogin(loginFrom(tokens));
}

// Leaving the 6-digit step ends the unfinished login.
export function cancelCodeStep() {
  const token = pending;
  pending = undefined;
  if (token) void fetch(backend + '/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: publicKey, Authorization: 'Bearer ' + token },
    credentials: 'omit', cache: 'no-store', keepalive: true }).catch(() => {});
}

// Takes up the login saved in this browser. False where none is saved, or it no longer works.
export async function restoreOnlineSession() {
  const saved = savedLogin();
  if (!saved) return false;
  login = saved;
  try {
    const response = await onlineReviewFetch('session');
    if (response.status === 401 || response.status === 403) clearOnlineSession();
    return response.ok;
  } catch {
    // A lost connection: the saved login is kept for the next visit.
    return false;
  }
}

// The check screen needs the answers, which only an administrator's request receives.
export async function onlineBankFetch(name:string) {
  const token=await accessToken();
  if (!token) return new Response('{}',{status:401});
  return fetch(backend+'/functions/v1/guest-activity?bank=toc.'+name,{headers:{apikey:publicKey,Authorization:'Bearer '+token},signal:AbortSignal.timeout(30000),credentials:'omit',cache:'no-store',redirect:'error'}).then(watched);
}

export async function onlineGuestActivityFetch(signal?:AbortSignal) {
  const token=await accessToken();
  if (!token) return new Response('{}',{status:401});
  return fetch(backend+'/functions/v1/guest-activity',{headers:{apikey:publicKey,Authorization:'Bearer '+token},signal:signal??AbortSignal.timeout(15000),credentials:'omit',cache:'no-store',redirect:'error'}).then(watched);
}
