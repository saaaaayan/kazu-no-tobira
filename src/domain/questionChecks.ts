/** Question check results (C37): which questions the owner looked at, and what to fix. */
export type CheckResult = 'ok' | 'fix';
export type Check = { questionId: string; stageId: string; fingerprint: string; result: CheckResult; comment: string; updatedAt: string };
export type CheckState = 'unchecked' | 'ok' | 'fix' | 'changed';
export type CheckRecord = { result: CheckResult; comment: string; fingerprint: string; environment: string; recordedAt: string };
const siteNames: Record<string, string> = { dev: '開発', test: 'テスト', prod: '本番' };

/** One line of a question's history: where, when, the result and the comment. */
export function historyLine(record: CheckRecord, current: string): string {
  const when = new Date(record.recordedAt).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  return [siteNames[record.environment] ?? '場所の記録なし', when, checkLabels[record.result],
    record.fingerprint === current ? '' : '（直す前の問題）', record.comment].filter(Boolean).join('　');
}
export const checkLabels: Record<CheckState, string> = { unchecked: '未確認', ok: 'OK', fix: '要修正', changed: '再確認' };

/** What the database records about the current version of a question. */
export type Progress = { id: string; machine: boolean; published: boolean; approved: boolean; contentCount: number;
  contentCompanies: number; contentFail: boolean; screenPass: boolean; screenFail: boolean };

/** The stage of QUESTION_PRODUCTION_FLOW, from the records only. Stage 9 (production) is not seen from here. */
export function stageOf(p: Progress): { number: 3 | 4 | 5 | 6 | 7 | 8; label: string } {
  if (p.contentFail || p.screenFail) return { number: 7, label: '直し中' };
  if (p.contentCompanies >= 2) return { number: 8, label: p.approved ? '承認済み' : '承認待ち' };
  if (p.contentCount) return { number: 6, label: '審査中' };
  if (p.published) return { number: 5, label: 'この環境に反映' };
  return p.machine ? { number: 4, label: '機械の確認済み' } : { number: 3, label: '版あり' };
}

export function contentVerdict(p: Progress): string {
  if (p.contentFail) return '不合格';
  if (p.contentCompanies >= 2) return '合格';
  return p.contentCount ? `審査中（${p.contentCompanies}/2社）` : '未審査';
}

/** The screen is judged by the screen review and by the owner's own checks. */
export function screenVerdict(p: Progress, owner: CheckState): string {
  if (p.screenFail || owner === 'fix') return '不合格';
  if (owner === 'ok') return '合格（本人が確認）';
  return p.screenPass ? '合格' : '未確認';
}

export function progressLine(p: Progress, owner: CheckState): string {
  const stage = stageOf(p);
  return `段階${stage.number} ${stage.label}　内容の審査：${contentVerdict(p)}　画面の確認：${screenVerdict(p, owner)}`;
}

/** Changes whenever the question (text, answer, figure) changes. */
export function fingerprint(question: unknown): string {
  // The two approval marks are about the question, not part of it.
  const value = JSON.stringify(question, (key, item) => key === 'reviewVersion' || key === 'screenVersion' ? undefined : item);
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < value.length; i++) {
    a = Math.imul(a ^ value.charCodeAt(i), 0x01000193) >>> 0;
    b = Math.imul(b ^ value.charCodeAt(value.length - 1 - i), 0x85ebca6b) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/** A question changed after its check needs another look. */
export function checkState(check: Check | undefined, current: string): CheckState {
  if (!check) return 'unchecked';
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
  if (first === 'test-game') return { id: 'test', label: 'テスト環境', color: '#a35c00' };
  if (first === 'game') return { id: 'prod', label: '本番環境', color: '#a4262c' };
  return { id: 'local', label: '手元の確認用', color: '#475569' };
}
