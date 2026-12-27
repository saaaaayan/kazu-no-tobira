import { decodeProgress, emptyProgress, recordAttempt, type Attempt, type Progress } from './progress.ts';
import { finishWorldStage } from './worldProgress.ts';
import type { WorldStage } from './worldCatalog.ts';

/**
 * Records of a player who has not signed in. They stay in this browser only:
 * nothing here is sent to a server, and they are never merged into an account.
 */
export const guestRecordKey = 'kazu-no-tobira:guest-record';
/** A record left unused for this long is discarded (SR-D27). */
export const guestRecordDays = 90;
// Scores and stars are kept separately, so only the raw answer log is trimmed.
const keptAttempts = 1000;

export function encodeGuestRecord(progress: Progress, now: Date): string {
  return JSON.stringify({
    lastUsedAt: now.toISOString(),
    progress: { ...progress, attempts: progress.attempts.slice(-keptAttempts) },
  });
}

/** Returns undefined when there is nothing usable: no record, expired or unreadable. */
export function decodeGuestRecord(data: string | null, now: Date): Progress | undefined {
  if (data === null) return undefined;
  try {
    const saved = JSON.parse(data) as { lastUsedAt?: unknown; progress?: unknown };
    const lastUsed = typeof saved.lastUsedAt === 'string' ? Date.parse(saved.lastUsedAt) : NaN;
    if (!(now.getTime() - lastUsed < guestRecordDays * 86_400_000)) return undefined;
    return decodeProgress(JSON.stringify(saved.progress));
  } catch {
    return undefined;
  }
}

/** One graded answer. A checkpoint keeps its own score and never clears a stage. */
export function progressAfterGuestAnswer(
  progress: Progress | undefined,
  attempt: Attempt,
  finished?: { stage: WorldStage; checkpointId?: string; correct: number; total: number; usedHint: boolean },
): Progress {
  const attempted = recordAttempt(progress ?? emptyProgress, attempt, false);
  if (!finished) return attempted;
  if (finished.checkpointId) {
    return { ...attempted, checkpoints: { ...attempted.checkpoints,
      [finished.checkpointId]: { correct: finished.correct, total: finished.total, completedAt: attempt.answeredAt } } };
  }
  return finishWorldStage(attempted, finished.stage, finished.correct, finished.usedHint, attempt.answeredAt);
}
