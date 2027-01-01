// The owner's own browsers: what is played there counts as checked. The administrator switches a
// browser on by the short number the game shows; nothing is typed in the browser itself.
export const ownerKeyStorage = 'kazu.ownerDevice';
export const playSecretStorage = 'kazu.playSecret';
type Store = Pick<Storage, 'getItem' | 'setItem'>;
export type ScreenKind = 'phone' | 'pc';

// The same width as the check screen.
export const screenKind = (width: number): ScreenKind => width < 640 ? 'phone' : 'pc';

// What goes with a guest's answer.
export function ownerPlayFields(store: Store | undefined, width: number): { ownerKey?: string; ownerScreen: ScreenKind } {
  let ownerKey: string | undefined;
  try { ownerKey = store?.getItem(ownerKeyStorage) ?? undefined; } catch { /* storage refused */ }
  return { ownerScreen: screenKind(width), ...(ownerKey && { ownerKey }) };
}

// The key of a switched-on browser is kept apart from the guest's record, so that
// 「さいしょから やりなおす」 does not switch it off. One that no longer is on is let go.
export function followOwnerState(store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined, state: unknown, secret?: string) {
  try {
    if (state === 'current' && secret) store?.setItem(ownerKeyStorage, secret);
    if (state === 'off') store?.removeItem(ownerKeyStorage);
  } catch { /* storage refused */ }
}

// The number shown in the game and on the administrator screen: the start of the hash of the key.
export async function deviceNumber(secret: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return [...new Uint8Array(digest)].slice(0, 3).map(byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
}

// The number of this browser: of the key kept when it was switched on, otherwise of the one it plays with.
export async function browserNumber(store: Store): Promise<string | undefined> {
  try {
    const secret = store.getItem(ownerKeyStorage) ?? store.getItem(playSecretStorage);
    return secret ? await deviceNumber(secret) : undefined;
  } catch { return undefined; }
}
