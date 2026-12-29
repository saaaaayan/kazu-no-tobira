// A round played through the server (development site). The player is known only by a random
// key kept in this browser; the server picks, records and judges.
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

async function secret(renew = false): Promise<string> {
  const stored = renew ? undefined : remembered ?? window.localStorage?.getItem(storageKey) ?? undefined;
  if (stored) return remembered = stored;
  const issued = await call('issue', {});
  if (!issued.ok) throw issued.error();
  remembered = issued.result.secret as string;
  // A browser that cannot keep it still plays; it is then a new player next time.
  try { window.localStorage?.setItem(storageKey, remembered); } catch { /* kept in memory */ }
  return remembered;
}

// Nothing comes back when the player keeps the unfinished round of another stage.
export async function startOnServer(name: string, giveUp: () => boolean) {
  const stageId = 'toc.' + name;
  let reply = await call('start', { secret: await secret(), stageId });
  if (reply.status === 401) reply = await call('start', { secret: await secret(true), stageId });
  if (reply.status === 409 && reply.result?.pending) {
    if (!giveUp()) return;
    reply = await call('start', { secret: await secret(), stageId, discard: true });
  }
  if (!reply.ok) throw reply.error();
  return reply.result as { attempt: string; questions: BankQuestion[]; results: boolean[]; usedHint: boolean };
}

export async function answerOnServer(attempt: string, seq: number, answer: string, usedHint: boolean) {
  const reply = await call('answer', { secret: await secret(), attempt, seq, answer, usedHint });
  if (!reply.ok) throw reply.error();
  return reply.result as { correct: boolean } & Pick<BankQuestion, 'answer' | 'explanation' | 'steps' | 'mistakes' | 'solutionFigure' | 'clock'>;
}
