import { reportMaintenanceRefusal } from './gameMaintenance';
const backend = 'https://jxitjcfgavemddlbygzx.supabase.co';
const publicKey = 'sb_publishable_RS7TMRvjDnDhUpxlKBJ3sA_-hmDryOT';

export const onlineReview = process.env.EXPO_PUBLIC_KAZU_ONLINE_REVIEW === '1';
// Both keys stay in memory only: closing or reloading the page ends the login.
type Login = { token: string; refresh?: string; expiresAt: number };
let login: Login | undefined;
let renewing: Promise<void> | undefined;

export function clearOnlineSession() {
  login = undefined;
}

type TokenResponse = { access_token?: string; refresh_token?: string; expires_in?: number };
const loginFrom = (result: TokenResponse & { access_token: string }): Login => ({ token: result.access_token,
  refresh: result.refresh_token, expiresAt: Date.now() + (Number(result.expires_in) || 3600) * 1000 });

const keepsLogin = () => typeof window !== 'undefined' && /^(dev|test)-game\./.test(window.location.hostname);

async function renew(current: Login) {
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
    if (result.access_token && login === current) login = loginFrom({ ...result, access_token: result.access_token });
  } catch {
    // A lost connection leaves the current key; the next request tries again.
  }
}

// The login key lasts about an hour. The development and test sites renew it shortly before that, so a long
// check is not cut off. Production does not: its login ends when the key does.
async function accessToken() {
  if (keepsLogin() && login?.refresh && Date.now() > login.expiresAt - 120_000) {
    // One renewal at a time: a renewal key can be used only once.
    renewing ??= renew(login).finally(() => { renewing = undefined; });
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

export async function onlineReviewLogin(credentials: { email: string; password: string }) {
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
  const session = await reviewFetch('session', result.access_token);
  if (session.status === 403) throw new Error('このアカウントには管理者権限がありません。');
  if (!session.ok) throw new Error('管理者の権限確認に失敗しました。');
  const verified: { role?: string } = await session.json();
  if (verified.role !== 'question_admin') throw new Error('このアカウントには管理者権限がありません。');
  login = loginFrom({ ...result, access_token: result.access_token });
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
