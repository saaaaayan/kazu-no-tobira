import type { MathQuestion } from './worldQuestions.ts';
import type { BankDiagram,CountingToken } from './questionBank.ts';
import { countingTokenArt } from './countingTokens.ts';
import { preparationGrades,type PreparationGrade } from './preparationQuest.ts';
import { worldIslands,type WorldStage } from './worldCatalog.ts';
import { approvedWorldMapAreaNames } from './approvedWorldMap.ts';

// The account frame retains all credentials, answer tokens, and the assessment
// engine. The game receives only one presentation card at a time.
export const preparationGameChannel='kazu-preparation-game-v1';
export const preparationAudioChannel='kazu-preparation-audio-v1';
export function preparationLaunch(search:string,release:string|undefined,accountParent:boolean):string|undefined{
  if(!accountParent||!release||!/^[0-9a-f]{40}$/.test(release))return;
  const p=new URLSearchParams(search),ids=p.getAll('preparation_game'),versions=p.getAll('learner_release');
  if(ids.length!==1||versions.length!==1||versions[0]!==release||p.has('learner_trial_grade'))return;
  if(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(ids[0]))return ids[0];
}
const text=(v:unknown,max=1000):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const object=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==='object'&&!Array.isArray(v));
export type PreparationPresentation={turn:number;grade:PreparationGrade;stage:WorldStage;question:MathQuestion;diagram?:BankDiagram;island:string;gradeLabel:string;preview:boolean;previousCorrect?:boolean};
export function readPreparationPresentation(input:unknown):PreparationPresentation|undefined{
  if(!object(input)||!Number.isSafeInteger(input.turn)||Number(input.turn)<1||typeof input.grade!=='string'||!preparationGrades.some(g=>g===input.grade)||!object(input.card))return;
  const grade=input.grade as PreparationGrade,index=preparationGrades.indexOf(grade);
  const island=worldIslands.find(island=>island.id===grade),stage=island?.stages[0],c=input.card;
  if(!island||!stage||stage.kind!=='normal'||stage.order!==0||!text(c.id,250)||!text(c.question)||!text(c.prompt)||!(c.type==='choice'||c.type==='number'))return;
  // Reject accidental exposure of any answer-bearing or privileged field.
  if(['answer','hint','explanation','steps','question_token','token','payload'].some(key=>Object.hasOwn(c,key)))return;
  let choices:string[]|undefined;
  if(c.type==='choice'){
    if(!Array.isArray(c.choices)||c.choices.length<2||c.choices.length>8||!c.choices.every(value=>text(value,250))||new Set(c.choices).size!==c.choices.length)return;
    choices=c.choices;
  }
  let diagram:BankDiagram|undefined;
  if(grade==='preschool'){
    if(!Array.isArray(c.tokens)||c.tokens.length<1||c.tokens.length>10||!c.tokens.every(token=>typeof token==='string'&&Object.hasOwn(countingTokenArt,token)))return;
    diagram={kind:'countingBoard',guide:true,rows:[{tokens:c.tokens as CountingToken[]}]};
  }else if(c.tokens!==undefined)return;
  const question:MathQuestion={id:c.id,type:c.type,prompt:c.prompt,question:c.question,choices,answer:'',hint:'',explanation:'',skillId:stage.gradeId+'.preparation' as MathQuestion['skillId']};
  return {turn:Number(input.turn),grade,stage,question,diagram,island:approvedWorldMapAreaNames[index],gradeLabel:grade==='preschool'?'幼児':island.title,preview:input.preview===true,
    ...(typeof input.previousCorrect==='boolean'?{previousCorrect:input.previousCorrect}:{})};
}
