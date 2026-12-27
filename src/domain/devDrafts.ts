// DEV only (C37): review unapproved grade-one drafts on the real map and screen.
// The flag is set only by a --local-dev export that is given a drafts folder.
import type { BankQuestion } from './questionBank';

export const devDraftsEnabled = process.env.EXPO_PUBLIC_KAZU_DEV_DRAFTS === '1';

// Titles of toc.e1.n01–n10 in the approved curriculum, shown on the first ten pins.
const titles = ['1〜5の かず', '6〜10の かず', 'いくつと いくつ', '0と なんばんめ', 'かずくらべと じゅんばん',
  'あわせて いくつ', 'ふえると いくつ', '10までの たしざん', '0の たしざんと しき', 'たしざんの おはなし'];

export function devDraftTitle(gradeId: string, kind: string, order: number, enabled = devDraftsEnabled): string | undefined {
  return enabled && gradeId === 'e1' && kind === 'normal' ? titles[order] : undefined;
}

export async function loadDevDraftRound(order: number): Promise<BankQuestion[]> {
  const number = String(order + 1).padStart(2, '0');
  const response = await fetch(new URL('dev-drafts/e1.n' + number + '.json', new URL('.', window.location.href)), { cache: 'no-cache' });
  if (!response.ok) throw new Error('下書きの問題を読み込めませんでした。');
  const bank = await response.json() as { questions: BankQuestion[] };
  // Stable sort: picture and story questions (lower difficulty) come first.
  return [...bank.questions].sort((a, b) => a.difficulty - b.difficulty);
}
