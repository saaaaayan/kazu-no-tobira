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
  const saved = decodeGuestRecord(await AsyncStorage.getItem(guestRecordKey), now);
  if (!saved) {
    await AsyncStorage.removeItem(guestRecordKey);
    return emptyProgress;
  }
  // Opening the game counts as use, so the 90 days start again.
  await saveGuestRecord(saved, now);
  return saved;
}

export async function saveGuestRecord(progress: Progress, now = new Date()): Promise<void> {
  await AsyncStorage.setItem(guestRecordKey, encodeGuestRecord(progress, now));
}
