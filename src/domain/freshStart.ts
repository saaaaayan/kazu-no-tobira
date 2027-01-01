// Development site only: put this browser back to a first visit as a guest (owner, 2027-01-02).
// Registered logins, results waiting to be sent, the admin login and the admin's
// question checks stay. Nothing on the server is touched: without its key the
// old guest record is never read again.
import { guestRecordKey } from './guestRecord.ts';

export const guestDeviceKeys = [
  'kazu.playSecret',
  guestRecordKey,
  'kazu-no-tobira:guest-start',
  'kazu-no-tobira:progress',
  'kazu:guest-activity-id-v1',
  'kazu:guest-activity-consent-v1',
  'kazu.bgm.enabled',
  'kazu.bgm.volume',
  'kazu.soundEffects.enabled',
  'kazu.soundEffects.volume',
];
// One saved question order per stage and mode.
export const guestDeviceKeyPrefixes = ['kazu-no-tobira:question-deck:'];

type Store = Pick<Storage, 'length' | 'key' | 'removeItem'>;

export function clearGuestDevice(store: Store): void {
  // Read every name first: removing while counting would skip some.
  const names = Array.from({ length: store.length }, (_, index) => store.key(index));
  for (const name of names) {
    if (name !== null && (guestDeviceKeys.includes(name) || guestDeviceKeyPrefixes.some(prefix => name.startsWith(prefix)))) {
      store.removeItem(name);
    }
  }
}
