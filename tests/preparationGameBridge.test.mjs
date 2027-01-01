import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {preparationLaunch,readPreparationPresentation} from '../src/domain/preparationGameBridge.ts';
import {preparationGrades} from '../src/domain/preparationQuest.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const launch='12345678-1234-4234-8234-123456789abc',release='a'.repeat(40);
test('preparation frame is bound to the current release and account parent',()=>{
 const q='?preparation_game='+launch+'&learner_release='+release;
 assert.equal(preparationLaunch(q,release,true),launch);
 assert.equal(preparationLaunch(q,release,false),undefined);
 assert.equal(preparationLaunch(q,'b'.repeat(40),true),undefined);
 assert.equal(preparationLaunch(q+'&preparation_game='+launch,release,true),undefined);
 assert.equal(preparationLaunch(q+'&learner_trial_grade=e1',release,true),undefined);
});
test('convert only the current presentation into the canonical normal stage with no answers or tokens',()=>{
 for(const grade of preparationGrades){
   const c={turn:1,grade,preview:true,card:{id:grade+'-fixture',type:grade==='preschool'?'choice':'number',prompt:'こたえてね',question:'いくつ？',...(grade==='preschool'?{choices:['1','2','3'],tokens:['bear','bear']}: {})}};
   const p=readPreparationPresentation(c);
   assert.ok(p,grade);assert.equal(p.stage.order,0);assert.equal(p.stage.gradeId,grade);
   const expected=grade==='preschool'?'幼児':({e:'小学',j:'中学',h:'高校'}[grade[0]]+grade.slice(1)+'年生');
   assert.equal(p.gradeLabel,expected);
   if(grade==='e1')assert.equal(p.stage.id,'e1.n04');
   assert.equal(p.question.answer,'');assert.equal(p.question.hint,'');assert.equal(p.question.explanation,'');
   assert.equal(Object.hasOwn(p.question,'question_token'),false);
   if(grade==='preschool')assert.deepEqual(p.diagram,{kind:'countingBoard',guide:true,rows:[{tokens:['bear','bear']}]});
   assert.equal(readPreparationPresentation({...c,card:{...c.card,question_token:'secret'}}),undefined);
   assert.equal(readPreparationPresentation({...c,card:{...c.card,answer:'2'}}),undefined);
   assert.equal(readPreparationPresentation({...c,turn:0}),undefined);
 }
});
test('the account embeds the original game and uses an isolated nonce-bound bridge',()=>{
 const html=read('account/index.html'),screen=read('account/screen.mjs'),game=read('src/FullAdventure.tsx'),css=read('account/account.css');
 assert.match(html,/id="preparation-game" hidden/);assert.doesNotMatch(html,/data-prep-card|data-prep-pass/);
 assert.match(screen,/frame.src='\/\?preparation_game='\+launch\+'&learner_release='\+manifest.version/);
 assert.match(screen,/event.origin!==location.origin\|\|event.source!==game.frame.contentWindow\|\|data\?\.channel!==preparationGameChannel\|\|data.launch!==game.launch/);
 assert.match(screen,/data.turn===game.turn/);
 assert.match(screen,/card:\{id:card.id,type:card.type,prompt:card.prompt,question:card.question,choices:card.choices,tokens:card.tokens\}/);
 assert.match(screen,/if\(receivePreparationGame\(event\)\)return/);
 assert.match(screen,/setExistingGameAudio\(true\)/);assert.match(screen,/setExistingGameAudio\(false\)/);
 assert.match(css,/#preparation-game:not\(\[hidden\]\)\{position:fixed;inset:0/);
 assert.match(game,/<AdventureWorld preparation=\{\{/);
 assert.match(game,/const round=preparation\?\.round\?\?normalRound/);
 assert.match(game,/const isolated = uiPreview \|\| Boolean\(review\) \|\| Boolean\(preparation\)/);
 assert.match(game,/if\(preparation\)\{preparation.onAnswer\(submittedAnswer\);return;\}/);
 assert.ok(game.indexOf('if(preparation){preparation.onAnswer(submittedAnswer);return;}')<game.indexOf('await requestLiveGrade'));
 assert.match(game,/const hints = preparation \? \[\]/);
 assert.ok(game.includes("preparation.island+'（'+preparation.gradeLabel+'）'"));
 assert.match(game,/if \(preparation \|\| !round \|\| !question \|\| round.feedback/);
 assert.match(game,/!\s*preparation&&<MagicMeter/);
 assert.match(game,/const activity=useGuestActivity\(!review && !learnerStart && !__DEV__ && !preparation && !adminPlay\)/);
 assert.match(game,/event.source!==window.parent\|\|data\?\.channel!==preparationGameChannel\|\|data.launch!==launch/);
 assert.match(game,/next.turn<=currentTurn.current/);
});

test('account bridge accepts only the current frame and turn, and never forwards tokens',()=>{
 const screen=read('account/screen.mjs');
 const snippet=screen.slice(screen.indexOf('function renderPreparation('),screen.indexOf('function prepError('))+
  screen.slice(screen.indexOf('function receivePreparationGame('),screen.indexOf("byId('cancel-preparation-load').addEventListener"));
 const form={dataset:{enrollmentStep:'quest'}},source={},calls=[],sent=[];
 const preparationGame={form,frame:{contentWindow:source,hidden:true},launch,ready:false,presented:false,turn:0,preview:true};
 const preparationRuns=new WeakMap([[form,{grade:'preschool',answers:[],deck:[{id:'q',type:'choice',prompt:'かぞえてね',question:'いくつ？',choices:['1','2'],tokens:['bear','bear'],question_token:'secret',answer:'2'}]}]]);
 const ctx={preparationGame,preparationRuns,preparationGameChannel:'kazu-preparation-game-v1',location:{origin:'https://game.kazu-no-tobira.com'},busy:false,learnerSignedIn:()=>true,learnerSessionWasReplaced:()=>false,discardReplacedLearnerLogin(){},show(){},clearTimeout(){},byId:()=>({hidden:false}),preparationMessage:(g,p)=>sent.push(p),answerPreparation:(f,a)=>calls.push(['answer',a]),stopPreparation:f=>calls.push(['stop']),prepError(){calls.push(['error']);},PreparationUnavailable:Error};
 const {render,receive}=runInNewContext(snippet+';({render:renderPreparation,receive:receivePreparationGame})',ctx);
 const event=(action,fields={},overrides={})=>({origin:ctx.location.origin,source,data:{channel:ctx.preparationGameChannel,launch,action,...fields},...overrides});
 render(form);assert.equal(preparationGame.turn,1);
 assert.equal(sent.length,0);
 assert.equal(receive(event('ready',{}, {source:{}})),false);
 assert.equal(receive(event('ready',{}, {origin:'https://elsewhere.example'})),false);
 assert.equal(receive(event('ready',{launch:'wrong'})),false);
 assert.equal(receive(event('ready')),true);assert.equal(sent.length,1);
 assert.equal(Object.hasOwn(sent[0].card,'question_token'),false);
 assert.equal(Object.hasOwn(sent[0].card,'answer'),false);
 receive(event('answer',{turn:1,answer:'2'}));assert.equal(calls.length,0);
 receive(event('presented',{turn:1}));assert.equal(preparationGame.presented,true);
 receive(event('answer',{turn:0,answer:'2'}));assert.equal(calls.length,0);
 receive(event('answer',{turn:1,answer:'2'}));assert.deepEqual(calls,[['answer','2']]);
 ctx.busy=true;receive(event('answer',{turn:1,answer:'1'}));assert.equal(calls.length,1);
 ctx.busy=false;render(form,true);receive(event('answer',{turn:1,answer:'2'}));assert.equal(calls.length,1);
 receive(event('answer',{turn:2,answer:null}));assert.deepEqual(calls.at(-1),['answer',null]);
 receive(event('stop',{turn:2}));assert.deepEqual(calls.at(-1),['stop']);
});
