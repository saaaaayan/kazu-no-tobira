import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
import {standardGrade,gradeAbove,ownIsland,needsQuest} from '../server/account-registration.mjs';

const now=new Date('2027-01-01T00:00:00+09:00');
const cases=[['2020-04-01','e1'],['2020-04-02','preschool'],['2014-04-02','e6'],['2014-04-01','j1'],['2008-04-02','h3'],['2008-04-01','adult'],['1990-05-05','adult']];

test('school grade from the date of birth follows the April 2 boundary on the server and the screen',()=>{
 const source=stripTypeScriptTypes(readFileSync(new URL('../src/domain/learnerAccount.web.ts',import.meta.url),'utf8'),{mode:'strip'}).replace(/\bexport\s+/g,'');
 const client=runInNewContext(source+';({standardGrade})',{});
 for(const [born,grade] of cases){
  assert.equal(standardGrade(born,now),grade,born);
  assert.equal(client.standardGrade(born,now),grade,born);
 }
 assert.equal(standardGrade('2020-04-01',new Date('2026-03-31T23:59:59+09:00')),'preschool');
 assert.equal(standardGrade('2020-04-01',new Date('2026-04-01T00:00:00+09:00')),'e1');
 assert.equal(standardGrade('not a date',now),null);
});

test('a child can be given a lower grade or other, never a higher one',()=>{
 assert.equal(gradeAbove('e5','2014-04-02',now),false);
 assert.equal(gradeAbove('e6','2014-04-02',now),false);
 assert.equal(gradeAbove('other','2014-04-02',now),false);
 assert.equal(gradeAbove('j1','2014-04-02',now),true);
 assert.equal(gradeAbove('adult','2014-04-02',now),true);
 assert.equal(gradeAbove('h3','1990-05-05',now),false);
});

test('a grade that stops being allowed does not stay chosen on the screen',()=>{
 const screen=readFileSync(new URL('../account/screen.mjs',import.meta.url),'utf8');
 const code=screen.slice(screen.indexOf('function limitChildGrade(form){'),screen.indexOf('// Only the choices that still have room are offered.'));
 const order=['preschool','e1','e2','e3','e4','e5','e6','j1','j2','j3','h1','h2','h3','adult'];
 const {limit,fill}=runInNewContext(code+';({limit:limitChildGrade,fill:fillChildGrade})',{standardGrade:()=>'e2',childGradeOrder:order});
 const grade={value:'h3',options:[...order,'other'].map(value=>({value,disabled:false}))};
 const fields={relation:{value:'child'},birth_date:{value:'2018-05-01'},grade};
 const form={elements:{namedItem:name=>fields[name]}};
 limit(form);assert.equal(grade.value,'e2');
 grade.value='e1';limit(form);assert.equal(grade.value,'e1');
 fill(form);assert.equal(grade.value,'e2');
 fields.relation.value='self';limit(form);assert.equal(grade.options.some(o=>o.disabled),false);
});

test('a player starts on the island of the school grade; any other island needs the quest',()=>{
 assert.equal(needsQuest('e2','e2'),false);
 assert.equal(needsQuest('preschool','e2'),false);
 assert.equal(needsQuest('e1','e2'),true);
 assert.equal(needsQuest('e3','e2'),true);
 assert.equal(ownIsland('adult'),'preschool');
 assert.equal(needsQuest('h3','adult'),true);
 // A child whose grade is 'other' has no school grade, whatever the date of birth.
 assert.equal(ownIsland('other'),'preschool');
 assert.equal(needsQuest('e2','other'),true);
});

test('the server passes a deck exactly when the screen does',async()=>{
 const {questPassed}=await import('../server/account-registration.mjs');
 const source=stripTypeScriptTypes(readFileSync(new URL('../src/domain/preparationQuest.ts',import.meta.url),'utf8'),{mode:'strip'}).replace(/\bexport\s+/g,'');
 const outcome=runInNewContext(source+';preparationOutcome',{});
 for(let length=1;length<=7;length++)for(let bits=0;bits<2**length;bits++){
  const answers=Array.from({length},(_,i)=>Boolean(bits&(1<<i)));
  let expected=false;
  try{expected=outcome(answers)==='advance';}catch{}
  assert.equal(questPassed(answers),expected,answers.join());
 }
});

test('every part the screen looks for inside an enrollment form is in both forms',()=>{
 const screen=readFileSync(new URL('../account/screen.mjs',import.meta.url),'utf8');
 const html=readFileSync(new URL('../account/index.html',import.meta.url),'utf8');
 const parts=new Set([...screen.matchAll(/form\.querySelector(?:All)?\('\[(data-[a-z-]+)[\]=]/g)].map(m=>m[1]));
 assert.ok(parts.size>5);
 for(const id of ['player-form','add-player-form']){
  const start=html.indexOf('<form id="'+id+'"'),form=html.slice(start,html.indexOf('</form>',start));
  for(const part of parts)assert.ok(form.includes(part),id+' lacks '+part);
 }
});
