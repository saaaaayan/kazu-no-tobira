// A round played through the server (development site). The player is known only by a random
// key kept in this browser, or in this installed app; the server picks, records and judges.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { BankQuestion } from './questionBank';

// Replaced by the development values when a development build is made.
const backend = 'https://jxitjcfgavemddlbygzx.supabase.co';
const publicKey = 'sb_publishable_RS7TMRvjDnDhUpxlKBJ3sA_-hmDryOT';
const storageKey = 'kazu.playSecret';

async function call(action: string, body: object) {
  const response = await fetch(backend + '/functions/v1/guest-activity?play=' + action, { method: 'POST',
    headers: { apikey: publicKey, 'Content-Type': 'application/json' }, cache: 'no-store',
    body: JSON.stringify(body) }).catch(() => undefined);
  const result = await response?.json().catch(() => undefined);
  return { status: response?.status, result, ok: Boolean(response?.ok && result),
    error: () => new Error(result?.error ?? 'つながらなかったよ。もういちど おしてね。') };
}

let remembered: string | undefined;
let issuing: Promise<string> | undefined;

// The same storage as the progress: the browser's on the web, the app's own on a device.
async function kept(): Promise<string | undefined> {
  // Some browsers refuse to read their storage at all.
  try { return await AsyncStorage.getItem(storageKey) ?? undefined; } catch { return undefined; }
}

async function issue(): Promise<string> {
  const issued = await call('issue', {});
  if (!issued.ok) throw issued.error();
  remembered = issued.result.secret as string;
  // Where it cannot be kept, play goes on; it is then a new player next time.
  try { await AsyncStorage.setItem(storageKey, remembered); } catch { /* kept in memory */ }
  return remembered;
}

// `refused` is a key the server did not know. A key issued since then is used as it is.
async function secret(refused?: string): Promise<string> {
  const read = remembered ?? await kept();
  // Another tap may have issued a key while this one was reading.
  const stored = remembered ?? read;
  if (stored && stored !== refused) return remembered = stored;
  // Two quick taps must not make two players.
  issuing ??= issue().finally(() => { issuing = undefined; });
  return issuing;
}

// Nothing comes back when the player keeps the unfinished round of another stage.
export async function startOnServer(name: string, giveUp: () => boolean) {
  const stageId = 'toc.' + name;
  const used = await secret();
  let reply = await call('start', { secret: used, stageId });
  // Only a key the server says it does not know is replaced.
  if (reply.result?.code === 'unknown_player') reply = await call('start', { secret: await secret(used), stageId });
  if (reply.status === 409 && reply.result?.pendingAttempt) {
    if (!giveUp()) return;
    reply = await call('start', { secret: await secret(), stageId, discardAttempt: reply.result.pendingAttempt });
  }
  if (!reply.ok) throw reply.error();
  return reply.result as { attempt: string; questions: BankQuestion[]; results: boolean[]; usedHint: boolean };
}

export async function answerOnServer(attempt: string, seq: number, answer: string, usedHint: boolean) {
  const reply = await call('answer', { secret: await secret(), attempt, seq, answer, usedHint });
  if (!reply.ok) throw reply.error();
  return reply.result as { correct: boolean } & Pick<BankQuestion, 'answer' | 'explanation' | 'steps' | 'mistakes' | 'solutionFigure' | 'clock'>;
}
