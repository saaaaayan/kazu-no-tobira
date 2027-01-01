/** Question check results (C37): which questions the owner looked at, and what to fix. */
export type CheckResult = 'ok' | 'fix';
export type Check = { questionId: string; stageId: string; fingerprint: string; result: CheckResult; comment: string; updatedAt: string };
export type CheckState = 'unchecked' | 'ok' | 'fix' | 'changed';
// The owner judges a phone and a PC apart.
export type Device = 'phone' | 'pc';
export type DeviceResult = 'ok' | 'fix' | 'none';
export type DeviceStates = Record<Device, DeviceResult>;
export const deviceLabels: Record<DeviceResult, string> = { ok: 'OK', fix: '直し', none: '未確認' };
export const NO_STATES: DeviceStates = { phone: 'none', pc: 'none' };
export type CheckRecord = { result: CheckResult; comment: string; fingerprint: string; environment: string; recordedAt: string };
const siteNames: Record<string, string> = { dev: '開発', test: 'テスト', prod: '本番' };

/** One line of a question's history: where, when, the result and the comment. */
export function historyLine(record: CheckRecord, current: string): string {
  const when = new Date(record.recordedAt).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  return [siteNames[record.environment] ?? '場所の記録なし', when, record.fingerprint === WITHDRAWN ? '未確認に戻した' : checkLabels[record.result],
    record.fingerprint === current || record.fingerprint === WITHDRAWN ? '' : '（直す前の問題）', record.comment].filter(Boolean).join('　');
}
export const checkLabels: Record<CheckState, string> = { unchecked: '未確認', ok: 'OK', fix: '要修正', changed: '再確認' };

/** What the database records about the current version of a question. */
export type Progress = { id: string; machine: boolean; published: boolean; approved: boolean; contentCount: number;
  contentPassed: boolean; contentFail: boolean; screenPass: boolean; screenFail: boolean; stageId?: string;
  /** When the question was registered. A question renumbered without a change keeps its date. */
  createdAt?: string;
  /** When what a child reads last changed. A new number or stage alone does not count. */
  editedAt?: string };

/** The stage of QUESTION_PRODUCTION_FLOW, from the records only. Stage 9 (production) is not seen from here. */
export function stageOf(p: Progress): { number: 3 | 4 | 5 | 6 | 7 | 8; label: string } {
  if (p.contentFail || p.screenFail) return { number: 7, label: '直し中' };
  if (p.contentPassed) return { number: 8, label: p.approved ? '承認済み' : '承認待ち' };
  if (p.contentCount) return { number: 6, label: '審査中' };
  if (p.published) return { number: 5, label: 'この環境に反映' };
  return p.machine ? { number: 4, label: '機械の確認済み' } : { number: 3, label: '版あり' };
}

export type ContentState = 'none' | 'reviewing' | 'fail' | 'pass';
export const contentLabels: Record<ContentState, string> = { none: '未審査', reviewing: '審査中', fail: '不合格', pass: '合格' };

/** The content review. Who has to pass it is decided in the database: content_passed(). */
export function contentState(p: Progress | undefined): ContentState {
  if (!p) return 'none';
  if (p.contentFail) return 'fail';
  if (p.contentPassed) return 'pass';
  return p.contentCount ? 'reviewing' : 'none';
}

/** The screen: the owner's own checks together with the screen review. */
export function screenState(p: Progress | undefined, owner: CheckState): CheckState {
  if (owner === 'fix' || owner === 'changed') return owner;
  if (p?.screenFail) return 'fix';
  return owner === 'ok' || p?.screenPass ? 'ok' : 'unchecked';
}

/** The owner's check records only database questions outside the preschool island. */
export const ownerCheckable = (id: string) => id.startsWith('draft:') && !id.startsWith('draft:toc.preschool.');

/** The preschool questions made in code, to be replaced by the new ones (owner, 2027-01-02: not counted).
 * Take this away when the remade questions, which have the same kind of number, go into the database. */
export const oldPreschool = (id: string) => id.startsWith('draft:toc.preschool.');

export type Tally = { done: number; fix: number; total: number };
/** How far each of the four checks is over these questions. One to be fixed is not counted as done. */
export function checkTallies(rows: readonly { id: string; progress?: Progress }[],
  states: Readonly<Record<string, DeviceStates>>): Record<'content' | 'screen' | Device, Tally> {
  const empty = (): Tally => ({ done: 0, fix: 0, total: 0 });
  const result = { content: empty(), screen: empty(), pc: empty(), phone: empty() };
  const add = (tally: Tally, done: boolean, fix: boolean) => { tally.total++; if (fix) tally.fix++; else if (done) tally.done++; };
  for (const { id, progress } of rows) {
    if (oldPreschool(id)) continue;
    const content = contentState(progress);
    add(result.content, content === 'pass', content === 'fail');
    add(result.screen, Boolean(progress?.screenPass), Boolean(progress?.screenFail));
    if (!ownerCheckable(id)) continue;
    for (const device of ['pc', 'phone'] as const) {
      const state = states[id]?.[device] ?? 'none';
      add(result[device], state === 'ok', state === 'fix');
    }
  }
  return result;
}

export const stageText = (p: Progress) => `段階${stageOf(p).number} ${stageOf(p).label}`;

export type GradeSummary = { id: string; stages: number; filled: number; questions: number;
  content: Record<ContentState, number>; aiScreen: { ok: number; fix: number }; owner: Record<Device, Record<DeviceResult, number>>; stageCounts: [string, number][] };

/** Totals by island from the records, by the stage a question is in now. A moved question keeps its id
 * (draft:toc.e1.n01:001), so the id alone would count it under the island it left. */
export function overviewByGrade(rows: readonly Progress[], states: Readonly<Record<string, DeviceStates>>,
  stages: readonly { id: string; island: string; registered: number }[]): { total: GradeSummary; grades: GradeSummary[] } {
  const empty = (id: string): GradeSummary => ({ id, stages: 0, filled: 0, questions: 0,
    content: { none: 0, reviewing: 0, fail: 0, pass: 0 }, aiScreen: { ok: 0, fix: 0 }, owner: { phone: { ok: 0, fix: 0, none: 0 }, pc: { ok: 0, fix: 0, none: 0 } }, stageCounts: [] });
  const total = empty(''), grades = new Map<string, GradeSummary>();
  const grade = (id: string) => grades.get(id) ?? grades.set(id, empty(id)).get(id)!;
  for (const stage of stages) for (const target of [total, grade(stage.island)]) {
    target.stages++;
    if (stage.registered) target.filled++;
  }
  const counted = new Map<string, number>();
  for (const row of rows) {
    const island = /toc\.([^.]+)\./.exec(row.stageId ?? row.id)?.[1] ?? '';
    for (const target of [total, grade(island)]) {
      target.questions++;
      target.content[contentState(row)]++;
      // The AI's screen check and the owner's own are counted apart, each under its own name.
      if (row.screenFail) target.aiScreen.fix++;
      else if (row.screenPass) target.aiScreen.ok++;
      for (const device of ['pc', 'phone'] as const) target.owner[device][states[row.id]?.[device] ?? 'none']++;
    }
    const label = stageText(row);
    counted.set(label, (counted.get(label) ?? 0) + 1);
  }
  total.stageCounts = [...counted].sort(([a], [b]) => a.localeCompare(b));
  return { total, grades: [...grades.values()] };
}

/** Questions whose text, answer, choices and figure are the same as another in the list. */
export function duplicateIds(questions: readonly { id: string; question: string; answer: unknown; choices?: readonly unknown[]; diagram?: unknown }[]): Set<string> {
  const groups = new Map<string, string[]>();
  for (const item of questions) {
    const key = JSON.stringify([item.question.normalize('NFKC').replace(/\s/g, ''), String(item.answer),
      [...item.choices ?? []].map(String).sort(), item.diagram ?? null]);
    groups.set(key, [...groups.get(key) ?? [], item.id]);
  }
  return new Set([...groups.values()].filter(ids => ids.length > 1).flat());
}

/** One CSV line. A cell that a spreadsheet would read as a formula is kept as text. */
export function csvLine(cells: readonly unknown[]): string {
  return cells.map(value => {
    const text = String(value ?? '');
    return '"' + (/^(?:[\s\uFEFF\u0000-\u001f]*[=+\-@|]|[\t\r\n])/.test(text) ? "'" + text : text).replaceAll('"', '""') + '"';
  }).join(',');
}

/** Changes whenever the question (text, answer, figure) changes. */
export function fingerprint(question: unknown): string {
  // The two approval marks are about the question, not part of it. A draft (it carries the marks)
  // also keeps its check when only its level changes.
  const draft = typeof question === 'object' && question !== null && 'reviewVersion' in question;
  const value = JSON.stringify(question, (key, item) => key === 'reviewVersion' || key === 'screenVersion' ||
    (draft && key === 'difficulty') ? undefined : item);
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < value.length; i++) {
    a = Math.imul(a ^ value.charCodeAt(i), 0x01000193) >>> 0;
    b = Math.imul(b ^ value.charCodeAt(value.length - 1 - i), 0x85ebca6b) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

// A random question is one still open on a device and sent back on neither; a chosen filter decides instead.
export function forRandom(states: DeviceStates, filtered: boolean): boolean {
  const both = [states.pc, states.phone];
  return filtered || (!both.includes('fix') && both.includes('none'));
}

/** A question changed after its check needs another look. */
// A record taken back with 未確認 stays as a row, marked by this in place of the version.
export const WITHDRAWN = 'withdrawn';

export function checkState(check: Check | undefined, current: string): CheckState {
  if (!check || check.fingerprint === WITHDRAWN) return 'unchecked';
  return check.fingerprint === current ? check.result : 'changed';
}

/** The list handed to whoever fixes the questions. */
export function fixReport(checks: readonly Check[]): string {
  return checks.filter(check => check.result === 'fix')
    .map(check => `- ${check.questionId}（${check.stageId}）：${check.comment.replace(/\s+/g, ' ').trim()}`).join('\n');
}

/** Which environment this screen belongs to, from the first label of the host name.
 * Links to the other environments are left out: a development export may not carry their addresses.
 */
export function environmentOf(hostname: string): { id: 'dev' | 'test' | 'prod' | 'local'; label: string; color: string } {
  const first = hostname.split('.')[0];
  if (first === 'dev-game') return { id: 'dev', label: '開発環境', color: '#1f7a4d' };
  // A prefix only: the production build rejects the test host names and marker (verify-production-output.mjs).
  if (first.startsWith('test')) return { id: 'test', label: 'テスト環境', color: '#a35c00' };
  if (first === 'game') return { id: 'prod', label: '本番環境', color: '#a4262c' };
  return { id: 'local', label: '手元の確認用', color: '#475569' };
}
