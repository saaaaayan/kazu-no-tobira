// The assessment engine has no registration, storage, progress or entitlement effects.
// A recommendation is advisory only. Never use an unavailable stage as a failure.
export const preparationGrades=['preschool','e1','e2','e3','e4','e5','e6','j1','j2','j3','h1','h2','h3'] as const;
export type PreparationGrade=typeof preparationGrades[number];
type Outcome='continue'|'advance'|'recommend';
export function preparationOutcome(answers:readonly boolean[]):Outcome{
  if(answers.length>7||answers.some(a=>typeof a!=='boolean'))throw new Error('Invalid preparation answers');
  let right=0,wrong=0;
  for(let i=0;i<answers.length;i++){
    if(answers[i])right++;else wrong++;
    let outcome:Outcome='continue';
    if(i<5){
      if(right===3)outcome='advance';
      else if(wrong===4)outcome='recommend';
    }else{
      if(!answers[i])outcome='recommend';
      else if(i===6)outcome='advance';
    }
    if(outcome!=='continue'){
      if(i!==answers.length-1)throw new Error('Assessment already ended');
      return outcome;
    }
  }
  return 'continue';
}
export function preparationNext(grade:PreparationGrade,answers:readonly boolean[]){
  const index=preparationGrades.indexOf(grade);
  if(index<0)throw new Error('Invalid grade');
  const result=preparationOutcome(answers);
  if(result==='continue')return {kind:'question' as const,grade,index:answers.length};
  // Start on the last island the learner independently passed, not the first
  // island they could not pass. Preschool is the minimum recommendation.
  if(result==='recommend')return {kind:'recommendation' as const,grade:preparationGrades[Math.max(0,index-1)]};
  if(index===preparationGrades.length-1)return {kind:'recommendation' as const,grade};
  return {kind:'next-grade' as const,grade:preparationGrades[index+1]};
}
export type PreparationDeck={grade:PreparationGrade;stageId:string;questionIds:readonly string[]};
// Readiness is separate from assessment. Only call this with server-verified ready questions.
export function preparationDecksReady(decks:readonly PreparationDeck[]):boolean{
  return decks.length===preparationGrades.length&&preparationGrades.every((grade,index)=>{
    const deck=decks[index];
    const stageId=grade==='e1'?'e1.n04':grade+'.n01';
    return deck?.grade===grade&&deck.stageId===stageId&&new Set(deck.questionIds.filter(id=>typeof id==='string'&&id.length>0)).size>=7;
  });
}
