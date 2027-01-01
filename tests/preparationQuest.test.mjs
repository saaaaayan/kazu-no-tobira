import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {preparationGrades,preparationOutcome,preparationNext,preparationDecksReady} from '../src/domain/preparationQuest.ts';
import {worldIslands} from '../src/domain/worldCatalog.ts';
import {approvedWorldMapAreaNames} from '../src/domain/approvedWorldMap.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('preparation uses three correct and a two-question rescue without skipped grades',()=>{
 assert.equal(preparationOutcome([true,true,true]),'advance');
 assert.equal(preparationOutcome([true,false,true,true]),'advance');
 assert.equal(preparationOutcome([false,true,false,true,true]),'advance');
 assert.equal(preparationOutcome([false,false,false,false]),'recommend');
 assert.equal(preparationOutcome([true,false,true,false,false]),'continue');
 assert.equal(preparationOutcome([true,false,true,false,false,true]),'continue');
 assert.equal(preparationOutcome([true,false,true,false,false,true,true]),'advance');
 assert.equal(preparationOutcome([true,false,true,false,false,false]),'recommend');
 assert.equal(preparationOutcome([true,false,true,false,false,true,false]),'recommend');
 assert.throws(()=>preparationOutcome([true,true,true,false]));
 for(let i=0;i<preparationGrades.length;i++){
   const g=preparationGrades[i];
   assert.deepEqual(preparationNext(g,[false,false,false,false]),{kind:'recommendation',grade:preparationGrades[Math.max(0,i-1)]});
   assert.deepEqual(preparationNext(g,[true,true,true]),i===12?{kind:'recommendation',grade:g}:{kind:'next-grade',grade:preparationGrades[i+1]});
 }
});
test('all possible answer sequences terminate at 3–7 questions, with no excess questions',()=>{
 let leaves=0,max=0,min=7;
 function walk(answers){
  const out=preparationOutcome(answers);
  if(out==='continue'){assert.ok(answers.length<7);walk([...answers,true]);walk([...answers,false]);return;}
  leaves++;max=Math.max(max,answers.length);min=Math.min(min,answers.length);
  const initial=answers.slice(0,5).filter(Boolean).length;
  const pass=initial>=3||(answers.length===7&&initial===2&&answers.slice(5).every(Boolean));
  assert.equal(out,pass?'advance':'recommend');
 }
 walk([]);assert.ok(leaves>0);assert.equal(min,3);assert.equal(max,7);
});
test('readiness requires seven distinct approved stage-01 IDs per grade, including canonical e1 first stage',()=>{
 const decks=preparationGrades.map(grade=>({grade,stageId:worldIslands.find(g=>g.id===grade).stages[0].id,questionIds:Array.from({length:7},(_,i)=>grade+i)}));
 assert.ok(preparationDecksReady(decks));
 assert.equal(decks[1].stageId,'e1.n04');
 assert.equal(preparationDecksReady(decks.slice(0,-1)),false);
 assert.equal(preparationDecksReady(decks.map((d,i)=>i===1?{...d,questionIds:Array(7).fill('same')}:d)),false);
});
test('both enrollment flows use explicit final confirmation; unavailable preparation does not expose fake tests',()=>{
 const html=read('account/index.html'),screen=read('account/screen.mjs');
 for(const id of ['player-form','add-player-form']){
  const form=html.slice(html.indexOf('<form id="'+id+'"'),html.indexOf('</form>',html.indexOf('<form id="'+id+'"')));
  assert.match(form,/data-enrollment-step="profile"/);
  for(const step of ['profile','method','quest','recommend','confirm'])assert.ok(form.includes('data-step="'+step+'"'));
  assert.doesNotMatch(form,/data-step="island"/); // REQ-0180: two ways in, no island to pick
  assert.equal([...form.matchAll(/data-enrollment-action="own"/g)].length,2);
  assert.equal([...form.matchAll(/type="submit"/g)].length,1);
  assert.ok(form.indexOf('type="submit"')>form.indexOf('data-step="confirm"'));
  assert.match(form,/ただいま じゅんびちゅう/);
  assert.doesNotMatch(form,/name="start_grade"/); // created as explicit radio choices in script
 }
 assert.ok(screen.includes("form.dataset.enrollmentStep!=='confirm'"));
 assert.match(screen,/radio.name='start_grade';radio.value=id;radio.required=true/);
 assert.match(screen,/if\(step==='confirm'&&!selected\)/);
 for(const name of approvedWorldMapAreaNames.slice(0,13))assert.ok(screen.includes("'"+name+"'"),name);
 assert.match(screen,/const enrolling=!byId\('add-player'\).hidden\|\|!byId\('player'\).hidden/);
});

test('preparation UI only enables server-approved decks, supports pass/stop, and requires final confirmation',()=>{
 const html=read('account/index.html'),screen=read('account/screen.mjs'),build=read('scripts/build-learner-account.mjs');
 assert.equal([...html.matchAll(/data-prep-start hidden/g)].length,2);
 assert.match(screen,/const \{available,preview\}=await preparationReady\(\)/);
 assert.match(screen,/start.hidden=!available;status.hidden=available/);
 assert.match(screen,/previewLabel.hidden=!\(available&&preview\)/);
 assert.equal([...html.matchAll(/data-prep-preview hidden/g)].length,2);
 assert.match(screen,/const correct=await gradePreparationAnswer\(card,answer\)/);
 assert.match(screen,/const next=preparationNext\(state.grade,answers\)/);
 assert.match(screen,/preparationRuns.set\(form,\{recommended:next.grade\}\)/);
 assert.match(screen,/chooseIsland\(form,recommended\)/);
 assert.match(screen,/resumeFirstEnrollmentAfterParent=true;show\('parent-auth'/);
 assert.match(screen,/resumeEnrollmentAfterParent=true;show\('parent-auth'/);
 assert.match(build,/\['preparationQuest.ts','countingTokens.ts'\]/);
 const prep=screen.slice(screen.indexOf('async function checkPreparation'),screen.indexOf('for(const form of enrollmentForms){\n  const list='));
 assert.doesNotMatch(prep,/saveLearnerProgress|firstLearnerPlayer|addLearnerPlayer|localStorage|sessionStorage|innerHTML/);
});

test('question controller advances all thirteen grades in 39 answers and recommends without registration',async()=>{
 const s=read('account/screen.mjs');
 const code=s.slice(s.indexOf('async function answerPreparation('),s.indexOf('for(const form of enrollmentForms){\n  const list='));
 const nodes=new Map(),form={dataset:{enrollmentStep:'quest'},querySelector(key){if(!nodes.has(key))nodes.set(key,{textContent:'',replaceChildren(){}});return nodes.get(key);}};
 const preparationRuns=new WeakMap(),loaded=[];
 const deck=grade=>Array.from({length:7},(_,i)=>({id:grade+i}));
 preparationRuns.set(form,{grade:'preschool',deck:deck('preschool'),answers:[]});
 let calls=0,errors=0,failNext=false;
 const answer=runInNewContext(code+';answerPreparation',{busy:false,maintenanceAllows:async()=>true,preparationRuns,preparationNext,preparationGrades,enrollmentIslandNames:approvedWorldMapAreaNames,grades:preparationGrades.map(g=>[g,g]),run:async fn=>fn(),gradePreparationAnswer:async()=>{calls++;if(failNext){failNext=false;throw Error('offline');}return true;},loadPreparationDeck:async grade=>{loaded.push(grade);return deck(grade);},enrollmentStep:(f,step)=>f.dataset.enrollmentStep=step,renderPreparation(){},prepError(){errors++;}});
 failNext=true;await answer(form,'1');assert.equal(errors,1);assert.equal(preparationRuns.get(form).answers.length,0);
 for(let i=0;i<39;i++)await answer(form,'1');
 assert.deepEqual(loaded,Array.from(preparationGrades.slice(1)));
 assert.equal(calls,40);assert.equal(form.dataset.enrollmentStep,'recommend');
 assert.equal(preparationRuns.get(form).recommended,'h3');
 assert.equal(nodes.get('[data-prep-recommended]').textContent,approvedWorldMapAreaNames[12]);
});
test('question controller treats pass as no independent correct answer and does not count network errors',async()=>{
 const s=read('account/screen.mjs');
 const code=s.slice(s.indexOf('async function answerPreparation('),s.indexOf('for(const form of enrollmentForms){\n  const list='));
 const form={dataset:{enrollmentStep:'quest'},querySelector:()=>({textContent:'',replaceChildren(){}})};
 const preparationRuns=new WeakMap(),deck=Array.from({length:7},(_,i)=>({id:'p'+i}));
 preparationRuns.set(form,{grade:'preschool',deck,answers:[]});
 let gradesCalled=0;
 const answer=runInNewContext(code+';answerPreparation',{busy:false,maintenanceAllows:async()=>true,preparationRuns,preparationNext,preparationGrades,enrollmentIslandNames:approvedWorldMapAreaNames,grades:preparationGrades.map(g=>[g,g]),run:async fn=>fn(),gradePreparationAnswer:async(card,value)=>{gradesCalled++;return value!==null;},loadPreparationDeck:async()=>{throw Error('unexpected advance');},enrollmentStep:(f,step)=>f.dataset.enrollmentStep=step,renderPreparation(){},prepError:e=>{throw Error(String(e));}});
 for(let i=0;i<4;i++)await answer(form,null);
 assert.equal(gradesCalled,4); // A pass is reported too, so the server counts it as the screen does.
 assert.equal(form.dataset.enrollmentStep,'recommend');
 assert.equal(preparationRuns.get(form).recommended,'preschool');
});

test('recommend the last passed grade, including failed rescue and school boundaries',()=>{
 assert.deepEqual(preparationNext('e2',[false,false,false,false]),{kind:'recommendation',grade:'e1'});
 assert.deepEqual(preparationNext('e2',[true,false,true,false,false,false]),{kind:'recommendation',grade:'e1'});
 assert.deepEqual(preparationNext('e2',[true,false,true,false,false,true,false]),{kind:'recommendation',grade:'e1'});
 assert.deepEqual(preparationNext('e1',[false,false,false,false]),{kind:'recommendation',grade:'preschool'});
 assert.deepEqual(preparationNext('j1',[false,false,false,false]),{kind:'recommendation',grade:'e6'});
 assert.deepEqual(preparationNext('h1',[false,false,false,false]),{kind:'recommendation',grade:'j3'});
 assert.deepEqual(preparationNext('h3',[false,false,false,false]),{kind:'recommendation',grade:'h2'});
 assert.deepEqual(preparationNext('h3',[true,true,true]),{kind:'recommendation',grade:'h3'});
 assert.deepEqual(preparationNext('e2',[true,false,true,false,false,true,true]),{kind:'next-grade',grade:'e3'});
});
test('controller recommends e1 after passing preschool and e1, then retiring at e2',async()=>{
 const s=read('account/screen.mjs');
 const code=s.slice(s.indexOf('async function answerPreparation('),s.indexOf('for(const form of enrollmentForms){\n  const list='));
 const nodes=new Map(),form={dataset:{enrollmentStep:'quest'},querySelector(key){if(!nodes.has(key))nodes.set(key,{textContent:'',replaceChildren(){}});return nodes.get(key);}};
 const preparationRuns=new WeakMap(),loaded=[];
 const deck=grade=>Array.from({length:7},(_,i)=>({id:grade+i}));
 preparationRuns.set(form,{grade:'preschool',deck:deck('preschool'),answers:[]});
 const answer=runInNewContext(code+';answerPreparation',{busy:false,maintenanceAllows:async()=>true,preparationRuns,preparationNext,preparationGrades,enrollmentIslandNames:approvedWorldMapAreaNames,grades:preparationGrades.map(g=>[g,g]),run:async fn=>fn(),gradePreparationAnswer:async card=>!card.id.startsWith('e2'),loadPreparationDeck:async grade=>{loaded.push(grade);return deck(grade);},enrollmentStep:(f,step)=>f.dataset.enrollmentStep=step,renderPreparation(){},prepError:(f,e)=>{throw e;}});
 for(let i=0;i<10;i++)await answer(form,'1');
 assert.deepEqual(loaded,['e1','e2']);
 assert.equal(form.dataset.enrollmentStep,'recommend');
 assert.equal(preparationRuns.get(form).recommended,'e1');
 assert.equal(nodes.get('[data-prep-recommended]').textContent,approvedWorldMapAreaNames[1]);
});
