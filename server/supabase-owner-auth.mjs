import { projectHost } from './environment.mjs';
import { Buffer } from 'node:buffer';

const api='https://jxitjcfgavemddlbygzx.supabase.co/auth/v1';

// The per-environment setting KAZU_ADMIN_MFA. Unset or "off" leaves the password login as it is.
// Any other value requires the 6 digits, so a mistyped "required" does not silently switch it off.
export const requiresAdminMfa = value => !['','off'].includes(String(value ?? '').trim().toLowerCase());

export function createSupabaseOwnerAuth(publishableKey,isAdministratorSession,projectUrl=globalThis.process?.env?.KAZU_SUPABASE_URL,{requireMfa=false}={}) {
  const endpoint = projectUrl === undefined ? api : 'https://' + projectHost(projectUrl) + '/auth/v1';
  if (!/^(?:sb_publishable_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.test(publishableKey ?? '')) {
    throw new Error('A publishable key for the dedicated Kazu project is required.');
  }
  async function request(path,options) {
    const response=await fetch(endpoint+path,{
      ...options,
      headers:{apikey:publishableKey,...options.headers},
      signal:AbortSignal.timeout(8000),
      redirect:'error',
    });
    if (response.status===401 || response.status===403 || response.status===400 || response.status===422) return null;
    if (!response.ok) throw new Error('Supabase Auth could not complete the request.');
    return response.status===204 ? {} : response.json();
  }
  // The key must say the 6 digits were accepted, and the authenticator app must still be registered:
  // a key issued before the registration was removed keeps saying aal2 until it expires.
  const passesMfa=(token,user)=>!requireMfa || (readClaims(token).aal==='aal2' &&
    !!user?.factors?.some(factor=>factor.factor_type==='totp' && factor.status==='verified'));
  return {
    mfaRequired: requireMfa,
    async login({email,password}) {
      if (typeof email!=='string' || email.length>254 || typeof password!=='string' || password.length>1024) return null;
      const result=await request('/token?grant_type=password',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password}),
      });
      const expires=result?.expires_at*1000;
      const sessionId=readSessionId(result?.access_token);
      if (!Number.isFinite(expires) || expires<=Date.now() || !result?.access_token || !result?.user?.id ||
          !sessionId || !passesMfa(result.access_token,result.user) || !await isAdministratorSession(result.user.id,sessionId)) return null;
      return {subject:result.user.id,role:'question_admin',providerToken:result.access_token,sessionId,expires};
    },
    async authenticate(providerToken) {
      const sessionId = readSessionId(providerToken);
      if (!sessionId) return null;
      const user = await request('/user',{headers:{Authorization:'Bearer '+providerToken}});
      if (!user?.id) return null;
      const isAdministrator = await isAdministratorSession(user.id, sessionId);
      return { subject:user.id, isAdministrator, mfaMissing: isAdministrator && !passesMfa(providerToken, user) };
    },
    async validate(session) {
      const user=await request('/user',{headers:{Authorization:'Bearer '+session.providerToken}});
      return user?.id===session.subject && passesMfa(session.providerToken,user) && await isAdministratorSession(session.subject,session.sessionId);
    },
    async logout(session) {
      await request('/logout?scope=local',{method:'POST',headers:{Authorization:'Bearer '+session.providerToken}});
    },
  };
}

function readSessionId(token) {
  const id = readClaims(token).session_id;
  return typeof id==='string' && /^[a-f0-9-]{36}$/i.test(id) ? id : null;
}

// Only read after Supabase Auth has accepted the same token.
function readClaims(token) {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8')) ?? {};
  } catch { return {}; }
}
