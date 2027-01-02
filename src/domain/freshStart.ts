// A guest can put this browser back to a first visit (owner, 2027-01-02).
// Registered logins, results waiting to be sent, the admin login, the admin's
// question checks and a parent's choice about usage records stay. Nothing on
// the server is touched: without its key the old guest record is never read again.
import { guestRecordKey } from './guestRecord.ts';
import { screenSizeKey } from './screenSize.ts';

export const guestDeviceKeys = [
  'kazu.playSecret',
  'kazu.playSecret.unplayed',
  guestRecordKey,
  'kazu-no-tobira:guest-start',
  'kazu-no-tobira:progress',
  'kazu:guest-activity-id-v1',
  'kazu.bgm.enabled',
  'kazu.bgm.volume',
  'kazu.soundEffects.enabled',
  'kazu.soundEffects.volume',
  screenSizeKey,
  // What the server last sent to every screen (appSettings); it is received again.
  'kazu-no-tobira:app-settings',
];
// One saved question order per stage and mode.
export const guestDeviceKeyPrefixes = ['kazu-no-tobira:question-deck:'];
export const savedLoginKey = 'kazu.learner.login.v1';

type Store = Pick<Storage, 'length' | 'key' | 'removeItem' | 'getItem'>;

// Only somebody playing without an account: not a signed-in parent or child, and
// not a browser that keeps a login.
export function showFreshStart(player: { guest: boolean; signedIn: boolean; accountName: string | null; savedLogin: boolean }) {
  return player.guest && !player.signedIn && player.accountName === null && !player.savedLogin;
}

export function clearGuestDevice(store: Store): void {
  // Read every name first: removing while counting would skip some.
  const names = Array.from({ length: store.length }, (_, index) => store.key(index));
  for (const name of names) {
    if (name !== null && (guestDeviceKeys.includes(name) || guestDeviceKeyPrefixes.some(prefix => name.startsWith(prefix)))) {
      store.removeItem(name);
    }
  }
}

// Two questions before anything is removed.
export type FreshStartStep = 'closed' | 'ask' | 'sure';
export function freshStartPress(step: FreshStartStep, press: 'open' | 'next' | 'erase' | 'cancel', store: () => Store): { step: FreshStartStep; erased: boolean } {
  if (press === 'erase' && step === 'sure') {
    const target = store();
    // Somebody may have logged in from another tab while the question was open.
    if (target.getItem(savedLoginKey) !== null) return { step: 'closed', erased: false };
    clearGuestDevice(target);
    return { step: 'closed', erased: true };
  }
  if (press === 'open' && step === 'closed') return { step: 'ask', erased: false };
  if (press === 'next' && step === 'ask') return { step: 'sure', erased: false };
  return { step: press === 'cancel' ? 'closed' : step, erased: false };
}
