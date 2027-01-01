// Supabase's authenticator-app (TOTP) calls for the administrator login.
// The QR code, its key and the 6 digits are only passed through: nothing here stores or logs them.
export type MfaTokens = { access_token: string; refresh_token?: string; expires_in?: number };
export type MfaFactor = { id: string; factor_type: string; status: string };
export type MfaEnrollment = { factorId: string; qr: string; secret: string };

const messages: Record<string, string> = {
  mfa_verification_failed: '6桁が違います。認証アプリの今の数字を入れてください。',
  mfa_challenge_expired: '時間が切れました。もう一度入れてください。',
  mfa_totp_enroll_not_enabled: 'この環境の認証の設定で、認証アプリの登録が無効になっています。',
  mfa_totp_verify_not_enabled: 'この環境の認証の設定で、認証アプリの確認が無効になっています。',
  insufficient_aal: '先に6桁を入れてください。',
};

// The level written in a login key: "aal2" once the 6 digits have been accepted.
export function loginLevel(token: string): string {
  try {
    const claims = JSON.parse(atob(token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')));
    return typeof claims.aal === 'string' ? claims.aal : '';
  } catch { return ''; }
}

export function createAdminMfa(authUrl: string, apikey: string, fetcher: typeof fetch = (...args) => fetch(...args)) {
  async function call<T>(token: string, path: string, method: 'GET' | 'POST' | 'DELETE' = 'GET', body?: unknown): Promise<T> {
    const headers: Record<string, string> = { apikey, Authorization: 'Bearer ' + token };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetcher(authUrl + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000) });
    if (!response.ok) {
      if (response.status === 429) throw new Error('少し時間をおいてから、もう一度お試しください。');
      if (response.status === 401) throw new Error('ログインが切れました。ログインし直してください。');
      const problem: { error_code?: string } = await response.json().catch(() => ({}));
      throw new Error(messages[problem.error_code ?? ''] ?? '2段階認証の操作に失敗しました。');
    }
    return response.json() as Promise<T>;
  }

  async function factors(token: string): Promise<MfaFactor[]> {
    const user = await call<{ factors?: MfaFactor[] }>(token, '/user');
    return (user.factors ?? []).filter(factor => factor.factor_type === 'totp');
  }
  const remove = async (token: string, factorId: string) => { await call(token, '/factors/' + factorId, 'DELETE'); };

  return {
    factors,
    remove,
    // A registration that was started but never confirmed is dropped first, so a new QR code can be made.
    async enroll(token: string, issuer: string): Promise<MfaEnrollment> {
      for (const factor of await factors(token)) {
        if (factor.status !== 'verified') await remove(token, factor.id);
      }
      const result = await call<{ id: string; totp?: { qr_code?: string; secret?: string } }>(token, '/factors', 'POST',
        { factor_type: 'totp', issuer, friendly_name: 'kazu-admin' });
      const svg = result.totp?.qr_code;
      if (!result.id || !svg) throw new Error('2段階認証の操作に失敗しました。');
      return { factorId: result.id, secret: result.totp?.secret ?? '',
        qr: svg.startsWith('data:') ? svg : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) };
    },
    // Success returns new login keys at level aal2. Supabase ends this account's other logins that lack it.
    async verify(token: string, factorId: string, code: string): Promise<MfaTokens> {
      if (!/^\d{6}$/.test(code)) throw new Error('6桁の数字を入れてください。');
      const challenge = await call<{ id: string }>(token, '/factors/' + factorId + '/challenge', 'POST', {});
      const result = await call<MfaTokens>(token, '/factors/' + factorId + '/verify', 'POST', { challenge_id: challenge.id, code });
      if (!result.access_token) throw new Error('2段階認証の操作に失敗しました。');
      return result;
    },
  };
}
