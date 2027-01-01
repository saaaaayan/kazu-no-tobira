// The key of a browser the owner registered, so that what is played there counts as checked.
// Kept apart from the guest's record: 「さいしょから やりなおす」 does not remove it.
export const ownerKeyStorage = 'kazu.ownerDevice';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type ScreenKind = 'phone' | 'pc';

// The same width as the check screen.
export const screenKind = (width: number): ScreenKind => width < 640 ? 'phone' : 'pc';

export function newOwnerKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

// What goes with a guest's answer from a registered browser; nothing elsewhere.
export function ownerPlayFields(store: Store | undefined, width: number): { ownerKey?: string; ownerScreen?: ScreenKind } {
  try {
    const ownerKey = store?.getItem(ownerKeyStorage);
    return ownerKey ? { ownerKey, ownerScreen: screenKind(width) } : {};
  } catch { return {}; }
}

// A link that adds this browser: #pair=CODE. The part after # is not sent to the server by the page request.
export function inviteCodeOf(hash: string): string | undefined {
  return /^#pair=([A-HJ-KM-NP-Z2-9]{8})$/i.exec(hash)?.[1].toUpperCase();
}
