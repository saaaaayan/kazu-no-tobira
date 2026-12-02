import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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
 assert.match(game,/if \(preparation \|\| !round \|\| !question \|\| round.feedback/);
 assert.match(game,/!\s*preparation&&<MagicMeter/);
 assert.match(game,/const activity=useGuestActivity\(!review && !preparation && !learnerStart/);
 assert.match(game,/event.source!==window.parent\|\|data\?\.channel!==preparationGameChannel\|\|data.launch!==launch/);
 assert.match(game,/next.turn<=currentTurn.current/);
});
