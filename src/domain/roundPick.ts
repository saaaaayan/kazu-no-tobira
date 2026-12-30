// Which questions make one round, and in what order. The game and the server both use it.
import type { BankQuestion } from './questionBank';

// Order within one round (DD_QUIZ 4.3): easy to hard; inside one difficulty, worded or
// pictured questions before bare calculations, then choice before number input.
export function devDraftOrder(questions: readonly BankQuestion[]): BankQuestion[] {
  return [...questions].sort((a, b) => a.difficulty - b.difficulty ||
    Number(bareCalculation(a)) - Number(bareCalculation(b)) ||
    Number(a.type !== 'choice') - Number(b.type !== 'choice'));
}

function bareCalculation(item: BankQuestion): boolean {
  if (item.diagram) return false;
  const text = (item.question ?? '').replace(/｜([^｜《》]+)《[^《》]+》/g, '$1').replace(/\s/g, '');
  return !text.replace(/(の)?(答え|こたえ)は|を(計算|けいさん)しましょう|は(いくつ|どれ|なん)(ですか)?|いくつですか/g, '')
    .replace(/[0-9０-９\s＋－−×÷+\-*=＝□（）()？?。、]/g, '');
}

// Ten questions a round (five on the trial road), picked at random with at most three
// (two) of one shape; the cap gives way only when the bank cannot fill the round.
export function pickDevDraftRound(questions: readonly BankQuestion[], size: number,
  random: () => number = Math.random): BankQuestion[] {
  const cap = size >= 10 ? 3 : 2;
  const shuffled = [...questions];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const used = new Map<string, number>(), picked: BankQuestion[] = [], over: BankQuestion[] = [];
  for (const item of shuffled) {
    const shape = (item as BankQuestion & { pattern?: string }).pattern;
    const count = shape ? used.get(shape) ?? 0 : 0;
    if (picked.length >= size) break;
    if (shape && count >= cap) { over.push(item); continue; }
    if (shape) used.set(shape, count + 1);
    picked.push(item);
  }
  return devDraftOrder([...picked, ...over.slice(0, size - picked.length)]);
}
