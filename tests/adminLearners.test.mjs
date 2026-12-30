import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createAdminLearners,currentGrade} from '../server/admin-learners.mjs';
import {onlineQuestionReview} from '../server/online-question-review.mjs';

test('the grade goes up on April 1 in Japan',()=>{
  assert.equal(currentGrade('e1','2026-04-01T00:00:00+09:00',new Date('2027-03-31T23:00:00+09:00')),'e1');
  assert.equal(currentGrade('e1','2026-04-01T00:00:00+09:00',new Date('2027-04-01T00:00:00+09:00')),'e2');
  assert.equal(currentGrade('h3','2026-04-01T00:00:00+09:00',new Date('2027-04-01T00:00:00+09:00')),'graduated');
  assert.equal(currentGrade('adult','2020-04-01T00:00:00+09:00'),'adult');
});
test('registered users are only for the administrator, without any password or PIN',async()=>{
  let calls=0;
  const handler=onlineQuestionReview({store:{async listLearners(){calls++;return[];},async learnerDetail(){calls++;return{};}},
    auth:{async authenticate(t){return t==='owner'?{subject:'o',isAdministrator:true}:t==='user'?{subject:'u',isAdministrator:false}:null;}}});
  const get=(path,token)=>handler(new Request('https://example.com/question-admin/'+path,
    {headers:{Origin:'https://saaaaayan.github.io',...(token?{Authorization:'Bearer '+token}:{})}}));
  assert.equal((await get('learners')).status,401);
  assert.equal((await get('learners','user')).status,403);
  assert.equal(calls,0);
  assert.equal((await get('learners','owner')).status,200);
  await assert.rejects(createAdminLearners({}).learnerDetail('x'),/指定/);
  const sql=readFileSync(new URL('../supabase/migrations/20261230800000_admin_learner_list.sql',import.meta.url),'utf8');
  assert.doesNotMatch(sql,/'pin_hash'|encrypted_password|secret_hash/);
  assert.match(sql,/revoke all on function question_catalog\.admin_learners\(\) from public, anon, authenticated/);
});
