/** Bundled approval (C47): which questions may be approved, and which ones the owner looks at. */
export type Review = { id: string; version: string; ai: string; company: string; role: 'author' | 'independent'; result: 'pass' | 'fail';
  codexChecked?: string };
export type ReviewFile = { schema: 1; reviews: Review[]; responses: { id: string; action: string }[] };
export type ReviewStatus = 'passed' | 'failed' | 'unreviewed' | 'dropped';
export const reviewLabels: Record<ReviewStatus, string> = { passed: '審査合格', failed: '審査不合格', unreviewed: '未審査', dropped: '使わない' };
export type Versioned = { id: string; review: string; screen: string };
export type Approval = { id: string; trial: boolean; gradeId: string; label: string; items: Versioned[];
  excluded: { id: string; reason: string }[]; sample: { id: string; result: 'ok' | 'fix' }[]; seconds: number; approvedAt?: string };

const isCodex = (item: Review) => /^codex/i.test(item.ai);

/** Passed: no fail on this version, and the author and two independent reviewers of three companies passed it.
 * Codex reviews a question only once (SR-D09, C03): after a fix, the author and another independent reviewer
 * pass the new version, and where Codex had failed the old one, both say they checked that fix (codexChecked
 * names the version Codex reviewed). */
export function reviewStatus(id: string, version: string, file: ReviewFile): ReviewStatus {
  if (file.responses.some(item => item.id === id && item.action === 'dropped')) return 'dropped';
  const rows = file.reviews.filter(item => item.id === id && item.version === version);
  if (rows.some(item => item.result === 'fail')) return 'failed';
  const earlier = file.reviews.filter(item => item.id === id && item.version !== version && isCodex(item));
  return rows.some(author => {
    if (author.role !== 'author') return false;
    const others = rows.filter(item => item.role === 'independent' && item.company !== author.company);
    if (new Set(others.map(item => item.company)).size >= 2) return true;
    return earlier.length > 0 && others.some(other => !isCodex(other) && earlier.every(codex =>
      codex.result === 'pass' || (author.codexChecked === codex.version && other.codexChecked === codex.version)));
  }) ? 'passed' : 'unreviewed';
}

/** A formal approval of exactly this version; a changed question is not covered. */
export function isApproved(question: Versioned, approvals: readonly Approval[]): boolean {
  return approvals.some(approval => !approval.trial && approval.items.some(item =>
    item.id === question.id && item.review === question.review && item.screen === question.screen));
}

/** Consecutive stages gathered until a bundle holds about a hundred questions. */
export function bundles<T>(stages: readonly T[], size: (stage: T) => number, target = 100): T[][] {
  const result: T[][] = [];
  let current: T[] = [], count = 0;
  for (const stage of stages) {
    current.push(stage);
    count += size(stage);
    if (count >= target) { result.push(current); current = []; count = 0; }
  }
  if (current.length) result.push(current);
  return result;
}

/** About one in ten, taken stage by stage in turn, every other pick a pictured question. */
export function pickSample<T extends { id: string; stageId: string; figure: boolean }>(questions: readonly T[],
  random: () => number = Math.random): T[] {
  const size = Math.ceil(questions.length / 10);
  const groups = new Map<string, T[]>();
  for (const question of questions) groups.set(question.stageId, [...groups.get(question.stageId) ?? [], question]);
  const stages = [...groups.values()].map(list => [...list].sort(() => random() - 0.5));
  const picked: T[] = [];
  for (let turn = 0; picked.length < size; turn++) {
    const list = stages[turn % stages.length];
    if (!list.length) continue;
    const at = list.findIndex(question => question.figure === (picked.length % 2 === 0));
    picked.push(...list.splice(Math.max(0, at), 1));
  }
  return picked;
}
