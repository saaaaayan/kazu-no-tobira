// The word under a question. There are six difficulty levels and three words; a level without a word
// left the label empty and, where grade one turns it into kana, stopped the screen (2026-12-31).
export const difficultyLabel = (difficulty: number): string =>
  difficulty <= 2 ? '● きほん' : difficulty === 3 ? '● ひょうじゅん' : '★ おうよう';
