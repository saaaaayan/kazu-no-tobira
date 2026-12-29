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

export async function startOnServer(name: string) {
  let reply = await call('start', { secret: await secret(), stageId: 'toc.' + name });
  if (reply.status === 401) reply = await call('start', { secret: await secret(true), stageId: 'toc.' + name });
  if (!reply.ok) throw reply.error();
  return reply.result as { attempt: string; questions: BankQuestion[] };
}

export async function answerOnServer(attempt: string, seq: number, answer: string) {
  const reply = await call('answer', { secret: await secret(), attempt, seq, answer });
  if (!reply.ok) throw reply.error();
  return reply.result as { correct: boolean } & Pick<BankQuestion, 'answer' | 'explanation' | 'steps' | 'mistakes' | 'solutionFigure' | 'clock'>;
}
