// update.json: { payload: '{"version":"0.2.1","files":[[name, sha256], …]}', signature: base64 }.
// Only a payload signed with our key is read (ECDSA P-256, SHA-256; the key is SPKI in base64).
export type Update = { version: string; files: [string, string][] };

const bytes = (base64: string) => Uint8Array.from(atob(base64), character => character.charCodeAt(0));
const version = /^\d{1,4}\.\d{1,4}\.\d{1,6}$/;
const name = /^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))[^\\\0]{1,300}$/;

export async function readUpdate(received: unknown, publicKey: string): Promise<Update | undefined> {
  const { payload, signature } = (received ?? {}) as { payload?: unknown; signature?: unknown };
  if (typeof payload !== 'string' || typeof signature !== 'string') return undefined;
  const key = await crypto.subtle.importKey('spki', bytes(publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes(signature), new TextEncoder().encode(payload))) return undefined;
  const update = JSON.parse(payload) as Update;
  const files = Array.isArray(update.files) && update.files.every(file => Array.isArray(file)
    && typeof file[0] === 'string' && name.test(file[0]) && /^[0-9a-f]{64}$/.test(String(file[1])));
  return version.test(String(update.version)) && files && update.files.some(file => file[0] === 'index.html') ? update : undefined;
}

export function newerThan(candidate: string, current: string): boolean {
  const a = candidate.split('.').map(Number), b = current.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}
