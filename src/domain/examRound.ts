// Which questions make a midterm or final test (DD_QUIZ 3 and 4). No device imports: the
// server uses it.
export type ExamCandidate = { id: string; stage: string; difficulty: number };

// Difficulty 2, 3 and 4 as 30, 50 and 20 percent (DD_QUIZ 3.1).
const quotas: Record<number, readonly [number, number, number]> = {
  10: [3, 5, 2], 15: [5, 7, 3], 20: [6, 10, 4], 30: [9, 15, 6],
};

// From as many stages as possible. A difficulty that runs short is filled from its neighbour,
// the easier first (3.2). Nothing comes back when difficulties 2 to 4 cannot fill the test.
export function pickExam<T extends ExamCandidate>(candidates: readonly T[], size: number,
  random: () => number = Math.random): T[] | undefined {
  const quota = quotas[size];
  if (!quota) return;
  const pool = candidates.map(item => ({ item, at: random() })).sort((a, b) => a.at - b.at).map(({ item }) => item);
  const used = new Map<string, number>(), picked = new Set<T>();
  const take = (difficulty: number) => {
    let best: T | undefined;
    for (const item of pool) {
      if (item.difficulty === difficulty && !picked.has(item) &&
          (!best || (used.get(item.stage) ?? 0) < (used.get(best.stage) ?? 0))) best = item;
    }
    if (!best) return false;
    picked.add(best);
    used.set(best.stage, (used.get(best.stage) ?? 0) + 1);
    return true;
  };
  let short: number[] = [];
  quota.forEach((count, index) => {
    for (let i = 0; i < count; i += 1) if (!take(index + 2)) short.push(index + 2);
  });
  for (const wanted of short) {
    const near = [2, 3, 4].sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted) || a - b);
    if (!near.some(take)) return;
  }
  return [...picked];
}
