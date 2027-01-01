// "Play everything" (DECISIONS, 2027-01-01): only an administrator can grant it, and the
// server is what opens the stages.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createAdminLearners} from '../server/admin-learners.mjs';
import {onlineQuestionReview} from '../server/online-question-review.mjs';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const player='11111111-1111-4111-8111-111111111111';

test('only an administrator can set a player to play everything',async()=>{
  const calls=[];
  const handler=onlineQuestionReview({store:{async setAllOpen(body,actor){calls.push([body,actor]);return {all_open:body.all_open};}},
    auth:{async authenticate(t){return t==='owner'?{subject:'owner-id',isAdministrator:true}:t==='mfa'?{subject:'m',isAdministrator:true,mfaMissing:true}:t==='user'?{subject:'u',isAdministrator:false}:null;}}});
  const post=token=>handler(new Request('https://example.com/question-admin/learner-all-open',{method:'POST',
    headers:{Origin:'https://saaaaayan.github.io','content-type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:JSON.stringify({player_id:player,all_open:true})}));
  assert.equal((await post()).status,401);
  assert.equal((await post('user')).status,403);
  assert.equal((await post('mfa')).status,403);
  assert.equal(calls.length,0);
  assert.equal((await post('owner')).status,200);
  assert.deepEqual(calls,[[{player_id:player,all_open:true},'owner-id']]);
});

test('the player and the value are checked before the database is asked',async()=>{
  const service=createAdminLearners({async query(){throw new Error('must not be asked');}});
  await assert.rejects(service.setAllOpen({player_id:'x',all_open:true},'a'),/指定/);
  await assert.rejects(service.setAllOpen({player_id:player,all_open:'true'},'a'),/指定/);
  await assert.rejects(createAdminLearners({async query(){return {rows:[{all_open:null}]};}}).setAllOpen({player_id:player,all_open:true},'a'),/見つかりません/);
});

test('the account role cannot grant it, and the account function only reads it',()=>{
  const sql=read('../supabase/migrations/20270101300000_all_open_players.sql');
  assert.match(sql,/grant select on learner_accounts\.all_open_players to kazu_learner_api;/);
  assert.doesNotMatch(sql,/grant [^;]*(insert|update|delete)[^;]*kazu_learner_api/i);
  assert.match(sql,/enable row level security/);
  assert.match(sql,/revoke all on function question_catalog\.admin_set_all_open\(uuid, boolean, text\) from public, anon, authenticated, service_role/);
  const account=read('../supabase/functions/learner-account/index.mjs');
  assert.doesNotMatch(account,/(insert into|update|delete from) learner_accounts\.all_open_players/);
  // Never taken from the request.
  assert.doesNotMatch(account,/data\.all_?[oO]pen/);
});
