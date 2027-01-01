import AsyncStorage from '@react-native-async-storage/async-storage';
import { decodeProgress, emptyProgress, type Progress } from './domain/progress';
import { decodeGuestRecord, encodeGuestRecord, guestRecordKey } from './domain/guestRecord';

const key = 'kazu-no-tobira:progress';

export async function loadProgress(): Promise<Progress> {
  return decodeProgress(await AsyncStorage.getItem(key));
}

export async function saveProgress(progress: Progress): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(progress));
}

export async function loadGuestRecord(now = new Date()): Promise<Progress> {
  const stored = await AsyncStorage.getItem(guestRecordKey);
  const saved = decodeGuestRecord(stored, now);
  if (!saved) {
    await AsyncStorage.removeItem(guestRecordKey);
    // A record that ran out takes the chosen island with it, so the guest starts afresh.
    if (stored !== null) await AsyncStorage.removeItem(guestStartKey);
    return emptyProgress;
  }
  // Opening the game counts as use, so the 90 days start again.
  await saveGuestRecord(saved, now);
  return saved;
}

const guestStartKey = 'kazu-no-tobira:guest-start';
/** The island a guest first chose. It is kept as long as the guest's record is. */
export async function loadGuestStart(): Promise<string | undefined> {
  return await AsyncStorage.getItem(guestStartKey) ?? undefined;
}
export async function saveGuestStart(grade: string): Promise<void> {
  await AsyncStorage.setItem(guestStartKey, grade);
}

export async function saveGuestRecord(progress: Progress, now = new Date()): Promise<void> {
  await AsyncStorage.setItem(guestRecordKey, encodeGuestRecord(progress, now));
}
