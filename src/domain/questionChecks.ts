/** Question check results (C37): which questions the owner looked at, and what to fix. */
export type CheckResult = 'ok' | 'fix';
export type Check = { questionId: string; stageId: string; fingerprint: string; result: CheckResult; comment: string; updatedAt: string };
export type CheckState = 'unchecked' | 'ok' | 'fix' | 'changed';
export const checkLabels: Record<CheckState, string> = { unchecked: '未確認', ok: 'OK', fix: '要修正', changed: '再確認' };

/** Changes whenever the question (text, answer, figure) changes. */
export function fingerprint(question: unknown): string {
  const value = JSON.stringify(question);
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

export function environmentOf(hostname: string): { id: 'dev' | 'test' | 'prod' | 'local'; label: string; color: string } {
  if (hostname === 'dev-game.kazu-no-tobira.com') return { id: 'dev', label: '開発環境', color: '#1f7a4d' };
  if (hostname === 'test-game.kazu-no-tobira.com') return { id: 'test', label: 'テスト環境', color: '#a35c00' };
  if (hostname === 'game.kazu-no-tobira.com') return { id: 'prod', label: '本番環境', color: '#a4262c' };
  return { id: 'local', label: '手元の確認用', color: '#475569' };
}

export const environmentAdmins = [
  ['dev', '開発', 'https://dev-game.kazu-no-tobira.com/admin/'],
  ['test', 'テスト', 'https://test-game.kazu-no-tobira.com/admin/'],
  ['prod', '本番', 'https://game.kazu-no-tobira.com/admin/'],
] as const;
