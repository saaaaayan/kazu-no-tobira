// A round played through the server (development site). The player is known only by a random
// key kept in this browser, or in this installed app; the server picks, records and judges.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { BankQuestion } from './questionBank';
import { requestLearnerPlay } from './learnerProgress.ts';
import { RELEASE_VERSION } from '../releaseVersion.ts';
import { deviceNumber, followOwnerState, ownerKeyStorage, ownerPlayFields, unplayedKeyStorage } from './ownerDevice.ts';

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

async function issue(refused?: string): Promise<string> {
  const issued = await call('issue', {});
  if (!issued.ok) throw issued.error();
  // Another tab may have kept a key while this one was asking: that one is used, not replaced.
  const other = await kept();
  if (other && other !== refused) return remembered = other;
  remembered = issued.result.secret as string;
  // Where it cannot be kept, play goes on; it is then a new player next time.
  try { await AsyncStorage.setItem(storageKey, remembered); } catch { /* kept in memory */ }
  return remembered;
}

// Set once a round asks for the key: a key issued meanwhile for the number is then not unplayed.
let askedToPlay = false;

// `refused` is a key the server did not know. A key issued since then is used as it is.
async function secret(refused?: string): Promise<string> {
  askedToPlay = true;
  const read = remembered ?? await kept();
  // Another tap may have issued a key while this one was reading.
  const stored = remembered ?? read;
  // Asked for in order to play: from here on the key may hold a record.
  try { await AsyncStorage.removeItem(unplayedKeyStorage); } catch { /* storage refused */ }
  if (stored && stored !== refused) return remembered = stored;
  // Two quick taps must not make two players.
  issuing ??= issue(refused).finally(() => { issuing = undefined; });
  return issuing;
}

// The number the game's settings show a guest. A browser with no key yet gets one now, and plays
// with that same key later, so the number the administrator sees is the number shown here.
export async function guestDeviceNumber(): Promise<string> {
  let key: string | undefined;
  try { key = window.localStorage.getItem(ownerKeyStorage) ?? undefined; } catch { /* storage refused */ }
  key ??= remembered ?? await kept();
  if (!key) {
    issuing ??= issue().finally(() => { issuing = undefined; });
    key = await issuing;
    try { if (!askedToPlay) await AsyncStorage.setItem(unplayedKeyStorage, key); } catch { /* storage refused */ }
  }
  return deviceNumber(key);
}

// A signed-in player's round goes to their own record, never to this browser's guest key.
async function asPlayer(action: 'play-start' | 'play-answer' | 'play-save' | 'play-submit' | 'play-report' | 'play-departure' | 'play-growth', fields: object) {
  const { status, result } = await requestLearnerPlay(action, fields);
  return { status, result, ok: Boolean(status && status < 300 && result),
    error: () => new Error(result?.error ?? 'つながらなかったよ。もういちど おしてね。') };
}

// Goes with a guest's answers, so that the owner's own play counts as checked (server/owner-play.mjs).
function ownerFields(signedIn: boolean) {
  if (signedIn || typeof window === 'undefined') return {};
  try { return ownerPlayFields(window.localStorage); } catch { return {}; }
}

function followOwner(result: { ownerDevice?: unknown } | undefined) {
  // The answer has been accepted by now: a browser that refuses storage must not turn it into an error.
  try { if (result?.ownerDevice) followOwnerState(window.localStorage, result.ownerDevice, remembered); } catch { /* storage refused */ }
}

// Nothing comes back when the player keeps the unfinished round of another stage.
export async function startOnServer(name: string, giveUp: () => boolean, signedIn = false, startGrade?: string) {
  const stageId = 'toc.' + name;
  const send = async (discardAttempt?: string) => {
    if (signedIn) return asPlayer('play-start', { stageId, discardAttempt });
    const used = await secret();
    const first = await call('start', { secret: used, stageId, discardAttempt, start_grade: startGrade });
    // Only a key the server says it does not know is replaced.
    return first.result?.code === 'unknown_player'
      ? call('start', { secret: await secret(used), stageId, discardAttempt, start_grade: startGrade }) : first;
  };
  let reply = await send();
  if (reply.status === 409 && reply.result?.pendingAttempt) {
    if (!giveUp()) return;
    reply = await send(reply.result.pendingAttempt);
  }
  if (!reply.ok) throw reply.error();
  return reply.result as { attempt: string; questions: BankQuestion[]; results: boolean[]; usedHint: boolean;
    // A midterm or final: what was put down so far, by place, and where the player was.
    exam?: { answers: [number, string | null][]; position: number; rev?: number } };
}

// A midterm or final: an answer is kept, not judged. `answer` is null for a skipped question
// and left out when the player only moved.
export async function saveTestAnswer(attempt: string, seq: number, answer: string | null | undefined,
  rev: number, position: number, signedIn = false) {
  const fields = { attempt, seq, answer, rev, position };
  const reply = signedIn ? await asPlayer('play-save', fields) : await call('save', { secret: await secret(), ...fields });
  if (!reply.ok) throw reply.error();
}

export type TestReview = { seq: number; input: string | null; correct: boolean; answer: string; explanation: string };
export async function submitTest(attempt: string, signedIn = false) {
  const owner = ownerFields(signedIn);
  const reply = signedIn ? await asPlayer('play-submit', { attempt, ...owner }) : await call('submit', { secret: await secret(), attempt, ...owner });
  if (!reply.ok) throw reply.error();
  followOwner(reply.result);
  return reply.result as { correct: number; total: number; review: TestReview[] };
}

export async function answerOnServer(attempt: string, seq: number, answer: string, usedHint: boolean, signedIn = false) {
  const fields = { attempt, seq, answer, usedHint };
  const owner = ownerFields(signedIn);
  const reply = signedIn ? await asPlayer('play-answer', { ...fields, ...owner }) : await call('answer', { secret: await secret(), ...fields, ...owner });
  if (!reply.ok) throw reply.error();
  followOwner(reply.result);
  return reply.result as { correct: boolean; withheld?: boolean } & Pick<BankQuestion, 'answer' | 'explanation' | 'steps' | 'mistakes' | 'solutionFigure' | 'clock'>;
}

// The growth path (C72), for a signed-in player only.
export type GrowthUnit = { unit: string; name: string; grade: string; count: number };
export type GrowthChecks = { due: number; next: { days: number; count: number } | null };
export async function growthHome() {
  const reply = await asPlayer('play-growth', { op: 'home' });
  if (!reply.ok) throw reply.error();
  return reply.result as { weak: GrowthUnit[]; checks: GrowthChecks; teacher: string | null };
}

// Nothing comes back when the player keeps the unfinished round of something else.
export type GrowthDaily = { minutes: number; done: number; rounds: number; size: number; count: number;
  kinds: Record<'weak' | 'retention' | 'strong' | 'new' | 'basic', number>; unfinished: boolean };
export async function chooseTeacher(teacher: string) {
  const reply = await asPlayer('play-growth', { op: 'teacher', teacher });
  if (!reply.ok) throw reply.error();
}

// What today's next round would hold; a time given here is remembered.
export async function growthPreview(minutes?: number) {
  const reply = await asPlayer('play-growth', { op: 'preview', minutes });
  if (!reply.ok) throw reply.error();
  return reply.result as GrowthDaily;
}

export async function startGrowthRound(round: { kind: 'daily' | 'check' } | { kind: 'weak'; unit: string }, giveUp: () => boolean) {
  const send = (discardAttempt?: string) => asPlayer('play-growth', round.kind === 'weak'
    ? { op: 'start', unit: round.unit, discardAttempt } : { op: round.kind, discardAttempt });
  let reply = await send();
  if (reply.status === 409 && reply.result?.pendingAttempt) {
    if (!giveUp()) return;
    reply = await send(reply.result.pendingAttempt);
  }
  if (!reply.ok) throw reply.error();
  return reply.result as { attempt: string; grade: string; unitName: string; questions: BankQuestion[]; results: boolean[]; usedHint: boolean };
}

export type ReportReason = 'answer' | 'text' | 'figure' | 'other';
// "This question looks wrong". The round goes on whether or not it arrives.
// A round the server recorded is named by itself and the place in it. For any other round
// the question as shown goes with the report (DD_QUESTION_REPORT 1.1).
export type ReportTarget = { attempt: string; seq: number } | { shown: ShownQuestion };
export type ShownQuestion = { stage: string; questionId: string; question: string; choices?: readonly string[]; answer?: string; figure?: string };

export function shownQuestion(stage: string, question: { id: string; question: string; choices?: readonly string[]; answer?: string },
  figure?: object): ShownQuestion {
  const shown: ShownQuestion = { stage, questionId: question.id.slice(0, 120), question: question.question.slice(0, 1000),
    choices: question.choices?.slice(0, 12).map(choice => String(choice).slice(0, 200)), answer: question.answer?.slice(0, 200) };
  const drawn = figure && Object.values(figure).some(Boolean) ? JSON.stringify(figure) : undefined;
  // A figure too large to keep is left out, so that the rest still arrives.
  if (drawn) shown.figure = drawn.length <= 3000 && JSON.stringify({ ...shown, figure: drawn }).length <= 4000 ? drawn : '（大きいので省略）';
  // Very long choices must not lose the whole report.
  if (JSON.stringify(shown).length > 4000) delete shown.choices;
  return shown;
}

export async function reportOnServer(target: ReportTarget, reason: ReportReason, note: string, signedIn = false) {
  // Opened from the home screen, or the installed app.
  const app = typeof window === 'undefined' || typeof window.matchMedia !== 'function'
    || window.matchMedia('(display-mode: standalone)').matches;
  // Where it happened, to follow the report up: the screen's size and the game's version.
  const screen = typeof window === 'undefined' ? undefined : `${window.innerWidth}x${window.innerHeight}`;
  const fields = { ...target, reason, note, app, screen, version: RELEASE_VERSION };
  try {
    if (signedIn) return (await asPlayer('play-report', fields)).ok;
    const used = await secret();
    const first = await call('report', { secret: used, ...fields });
    // A device round may be the first thing this key is used for after a long time.
    return first.result?.code === 'unknown_player' && 'shown' in target
      ? (await call('report', { secret: await secret(used), ...fields })).ok : first.ok;
  } catch { return false; }
}

// The departure door (DD_QUIZ 6). What was right comes back only with the final result.
export type DepartureView = { state: 'none' | 'open' | 'result' | 'confirmed' | 'void'; grade?: string; own?: string;
  island?: string; error?: string; block?: number; blockGrade?: string; recommended?: string;
  questions?: (BankQuestion & { stageId: string })[];
  review?: { grade: string; stageId: string; question: BankQuestion; input: string; correct: boolean; answer: string; explanation: string }[] };

export async function departureOnServer(op: 'status' | 'start' | 'submit' | 'abandon' | 'confirm',
  fields: { grade?: string; block?: number; answers?: string[]; island?: string } = {}, signedIn = false): Promise<DepartureView> {
  let reply;
  if (signedIn) reply = await asPlayer('play-departure', { op, ...fields });
  else {
    const used = await secret();
    const first = await call('departure', { secret: used, op, ...fields });
    // Only a key the server says it does not know is replaced.
    reply = first.result?.code === 'unknown_player'
      ? await call('departure', { secret: await secret(used), op, ...fields }) : first;
  }
  if (!reply.ok) throw Object.assign(reply.error(), { index: reply.result?.index as number | undefined });
  return reply.result as DepartureView;
}
