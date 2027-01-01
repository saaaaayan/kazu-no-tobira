import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {overviewByGrade,duplicateIds,csvLine,checkTallies} from '../src/domain/questionChecks.ts';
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
test('how many of each check are finished; a question to be fixed is counted apart',()=>{
  const progress={contentPassed:true,contentFail:false,contentCount:2,screenPass:true,screenFail:true};
  const tallies=checkTallies([{id:'draft:toc.e1.n01:001',progress},{id:'draft:toc.e1.n01:002'},{id:'draft:toc.preschool.n01:001',progress}],
    {'draft:toc.e1.n01:001':{pc:'ok',phone:'fix'}});
  assert.deepEqual(tallies.content,{done:1,fix:0,total:2});
  assert.deepEqual(tallies.screen,{done:0,fix:1,total:2});
  assert.deepEqual(tallies.pc,{done:1,fix:0,total:2});
  assert.deepEqual(tallies.phone,{done:0,fix:1,total:2});
});
test('every admin page shows the screen name then the page, and the menu keeps the owner\'s order',()=>{
  const admin=source('../src/components/ServerQuestionReview.web.tsx');
  assert.ok(admin.includes("const SITE_NAME='数のトビラ　ゲーム管理画面';"));
  for(const page of ['全体概要','問題制作・確認','学習','問題の報告','利用者情報・利用履歴','2段階認証','ログイン'])assert.ok(admin.includes('<Title page="'+page+'"/>'),page);
  assert.deepEqual([...admin.matchAll(/tab\('\w+','([^']+)'\)/g)].map(match=>match[1]),
    ['全体概要','問題制作・確認','学習','問題の報告','全部開いて遊ぶ','利用者情報・利用履歴','2段階認証']);
});
test('the check screen offers the preschool island and reads it from the database',()=>{
  const check=source('../src/components/QuestionCheck.web.tsx');
  assert.ok(check.includes("const grades = [worldIslands.find(item => item.id === 'preschool')!, ...worldGrades];"));
  assert.ok(check.includes('{grades.map(item => <option'));
  assert.ok(check.includes('if (inDatabase(stage)) return draftBank(draftName(stage));'));
});
