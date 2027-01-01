// Which preschool questions make one round (C62). The game and the server both use it, and it
// keeps what the game did while it picked on the device: the authored order, and for the first
// stage, which holds more than one round, ten varied questions.
import type { BankQuestion } from './questionBank';

export function pickPreschoolRound(questions: readonly BankQuestion[], size = 10,
  random: () => number = Math.random): BankQuestion[] {
  const authored = [...questions].sort((a, b) => a.id < b.id ? -1 : 1);
  if (authored.length <= size) return authored;
  // The first stage holds many rounds of the same shape: pictures must not repeat.
  if (authored.length > 10) return randomCountingRound(authored, random, size);
  // One of each kind first (each digit to trace, each answer), so a short round stays varied.
  const kinds = new Map<string, BankQuestion[]>();
  for (const question of shuffled(authored, random)) {
    const kind = question.preschoolTrace !== undefined ? 'trace:' + question.preschoolTrace : 'answer:' + question.answer;
    kinds.set(kind, [...(kinds.get(kind) ?? []), question]);
  }
  const groups = shuffled([...kinds.values()], random), picked = new Set<BankQuestion>();
  for (let i = 0; picked.size < size; i += 1) {
    for (const group of groups) if (group[i] && picked.size < size) picked.add(group[i]);
  }
  return authored.filter(question => picked.has(question));
}

export function shuffled<T>(values: readonly T[], random: () => number): T[] {
  const result=[...values];
  for(let i=result.length-1;i>0;i--){
    const raw=random();
    const fraction=Number.isFinite(raw) ? Math.max(0,Math.min(0.999999999,raw)) : 0;
    const j=Math.floor(fraction*(i+1));
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}

// 偏りが少ない10問を、毎回ランダムに出す。1回の挑戦では図柄も重複させない。
function pictureKey(question: BankQuestion) {
  return question.diagram?.kind==='countingBoard'
    ? question.diagram.rows[0]?.tokens[0] ?? question.id
    : question.id;
}

export function randomCountingRound(bank: readonly BankQuestion[], random: () => number, size = 10): BankQuestion[] {
  const picked: BankQuestion[]=[];
  const pictures=new Set<string>();
  // 答え1・2・3を同じ数ずつ出し、残りは無作為に選ぶ。
  for(const answer of ['1','2','3']){
    let count=0;
    for(const question of shuffled(bank.filter(q=>q.answer===answer),random)){
      if(count===Math.floor(size/3)) break;
      const picture=pictureKey(question);
      if(pictures.has(picture)) continue;
      picked.push(question);
      pictures.add(picture);
      count++;
    }
  }
  for(const question of shuffled(bank.filter(q=>!picked.includes(q)),random)){
    if(picked.length>=size) break;
    if(pictures.has(pictureKey(question))) continue;
    picked.push(question);
    pictures.add(pictureKey(question));
  }
  // A bank without enough pictures, or with questions withdrawn, still makes a full round.
  if(picked.length<size) picked.push(...shuffled(bank.filter(q=>!picked.includes(q)),random).slice(0,size-picked.length));
  return shuffled(picked,random);
}
