import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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
   assert.deepEqual(preparationNext(g,[false,false,false,false]),{kind:'recommendation',grade:g});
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
  for(const step of ['profile','method','island','confirm'])assert.ok(form.includes('data-step="'+step+'"'));
  assert.equal([...form.matchAll(/type="submit"/g)].length,1);
  assert.ok(form.indexOf('type="submit"')>form.indexOf('data-step="confirm"'));
  assert.match(form,/ただいま じゅんびちゅう/);
  assert.doesNotMatch(form,/name="start_grade"/); // created as explicit radio choices in script
 }
 assert.ok(screen.includes("form.dataset.enrollmentStep!=='confirm'"));
 assert.match(screen,/radio.name='start_grade';radio.value=id;radio.required=true/);
 assert.match(screen,/if\(step==='confirm'&&!selected\)/);
 for(const name of approvedWorldMapAreaNames.slice(0,13))assert.ok(screen.includes("'"+name+"'"),name);
 assert.match(screen,/resumeEnrollmentAfterParent=!byId\('add-player'\).hidden&&!busy/);
});
