// Which preschool questions make one round (C62). The game and the server both use it, and it
// keeps what the game did while it picked on the device: the authored order, and for the first
// stage, which holds more than one round, ten varied questions.
import type { BankQuestion } from './questionBank';

export function pickPreschoolRound(questions: readonly BankQuestion[], random: () => number = Math.random): BankQuestion[] {
  const authored = [...questions].sort((a, b) => a.id < b.id ? -1 : 1);
  return authored.length > 10 ? randomCountingRound(authored, random) : authored;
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

export function randomCountingRound(bank: readonly BankQuestion[], random: () => number): BankQuestion[] {
  const picked: BankQuestion[]=[];
  const pictures=new Set<string>();
  // 答え1・2・3を各3問ずつ出し、残り1問も無作為に選ぶ。
  for(const answer of ['1','2','3']){
    let count=0;
    for(const question of shuffled(bank.filter(q=>q.answer===answer),random)){
      const picture=pictureKey(question);
      if(pictures.has(picture)) continue;
      picked.push(question);
      pictures.add(picture);
      if(++count===3) break;
    }
  }
  const extra=shuffled(bank.filter(q=>!picked.includes(q)&&!pictures.has(pictureKey(q))),random)[0];
  if(extra) picked.push(extra);
  // A bank without all three answers, or with questions withdrawn, still makes a full round.
  if(picked.length<10) picked.push(...shuffled(bank.filter(q=>!picked.includes(q)),random).slice(0,10-picked.length));
  return shuffled(picked,random);
}
