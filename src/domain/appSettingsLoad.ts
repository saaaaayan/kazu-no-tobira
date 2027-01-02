import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { applySettings, currentSettings, onSettings, readSettings } from './appSettings';
import { questionDatabaseEnabled } from './devDrafts';

const backend = 'https://jxitjcfgavemddlbygzx.supabase.co';
const publicKey = 'sb_publishable_RS7TMRvjDnDhUpxlKBJ3sA_-hmDryOT';
const storageKey = 'kazu-no-tobira:app-settings';

// What was received last is used at once; the server is asked behind it. Without a connection nothing changes.
export async function loadAppSettings(): Promise<void> {
  if (!questionDatabaseEnabled) return;
  let held = '';
  try {
    const saved = JSON.parse(await AsyncStorage.getItem(storageKey) ?? 'null') as { revision?: unknown; settings?: unknown } | null;
    if (saved && typeof saved.revision === 'string' && saved.settings) {
      held = saved.revision;
      applySettings(readSettings(saved.settings));
    }
  } catch { /* A broken record is replaced below. */ }
  try {
    // Only the revision held is sent: nothing that tells one device from another.
    const response = await fetch(backend + '/functions/v1/guest-activity?settings=' + encodeURIComponent(held),
      { headers: { apikey: publicKey }, cache: 'no-store', credentials: 'omit' });
    if (!response.ok) return;
    const answer = await response.json() as { revision?: unknown; settings?: unknown };
    if (typeof answer.revision !== 'string' || !answer.settings) return;
    applySettings(readSettings(answer.settings));
    await AsyncStorage.setItem(storageKey, JSON.stringify(answer));
  } catch { /* Never in the way of practising. */ }
}

export function useAppSettings() {
  return useSyncExternalStore(onSettings, currentSettings, currentSettings);
}
