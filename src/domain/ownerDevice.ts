// The key of a browser the owner registered, so that what is played there counts as checked
// (development only). Kept apart from the guest's record: 「さいしょから やりなおす」 does not remove it.
export const ownerKeyStorage = 'kazu.ownerDevice';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function newOwnerKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

// What goes with an answer from a registered browser; nothing elsewhere. Same width as the check screen.
export function ownerPlayFields(store: Store | undefined, width: number): { ownerKey?: string; ownerScreen?: 'phone' | 'pc' } {
  try {
    const ownerKey = store?.getItem(ownerKeyStorage);
    return ownerKey ? { ownerKey, ownerScreen: width < 640 ? 'phone' : 'pc' } : {};
  } catch { return {}; }
}
