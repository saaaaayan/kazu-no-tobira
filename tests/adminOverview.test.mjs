import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {overviewByGrade,duplicateIds,csvLine} from '../src/domain/questionChecks.ts';
const source=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('the admin page has three sections and the overview reads the records',()=>{
  const admin=source('../src/components/ServerQuestionReview.web.tsx');
  assert.ok(admin.includes('<AdminOverview api={api} online={onlineReview}'));
  assert.ok(admin.includes('<QuestionCheck api={api}'));
  assert.ok(admin.includes('<GuestActivityPanel/>'));
  const overview=source('../src/components/AdminOverview.web.tsx');
  assert.ok(overview.includes("api<Progress[]>('progress'"));
  assert.doesNotMatch(overview,/stage-production/);
  assert.ok(overview.includes("api<Report[]>('reports'"));
  assert.ok(overview.includes("onOpen('reports')"));
});
test('totals by island come from the records',()=>{
  const row=id=>({id,machine:false,published:true,approved:false,contentCount:0,contentPassed:false,contentFail:false,screenPass:false,screenFail:false});
  const {total,grades}=overviewByGrade([row('draft:toc.e1.n01:001'),{...row('draft:toc.e2.n01:001'),contentCount:1,contentFail:true}],
    {'draft:toc.e1.n01:001':{pc:'ok',phone:'none'}},
    [{id:'toc.e1.n01',island:'e1',registered:1},{id:'toc.e1.n02',island:'e1',registered:0},{id:'toc.e2.n01',island:'e2',registered:1}]);
  assert.deepEqual([total.questions,total.filled,total.stages,total.content.fail,total.owner.pc.ok,total.owner.phone.none,total.aiScreen.ok],[2,2,3,1,1,2,0]);
  assert.deepEqual(grades.map(g=>[g.id,g.questions,g.filled]),[['e1',1,1],['e2',1,1]]);
});
test('likely duplicates and CSV cells',()=>{
  const item=(id,question)=>({id,question,answer:'3'});
  assert.deepEqual([...duplicateIds([item('a','なんこ ですか'),item('b','なんこですか'),item('c','ほか')])],['a','b']);
  assert.equal(csvLine(['=1+1','a"b']),'"\'=1+1","a""b"');
});
