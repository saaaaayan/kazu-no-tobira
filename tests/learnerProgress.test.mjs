import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeLearnerProgress} from '../src/domain/learnerProgress.ts';
import {learnerStageAvailable} from '../src/domain/trialEntry.ts';
import {worldIslands} from '../src/domain/worldCatalog.ts';
const updated_at='2026-12-01T00:00:00Z';
test('restored stage scores unlock the next stage only after passing; separate loads do not share records',()=>{
 const [first,second,third]=worldIslands.find(g=>g.id==='e1').stages;
 const row=(stage_id,best_correct,perfect=false)=>({stage_id,best_correct,perfect,updated_at});
 const progress=decodeLearnerProgress([row(first.id,8),row(second.id,7),row('e1.checkpoint1',10)]);
 assert.equal(learnerStageAvailable(progress,'e1',second),true);
 assert.equal(learnerStageAvailable(progress,'e1',third),false);
 assert.equal(progress.checkpoints['e1.checkpoint1'].correct,10);
 assert.equal(learnerStageAvailable(decodeLearnerProgress([]),'e1',second),false);
 assert.equal(decodeLearnerProgress([row(first.id,10,true)]).stages[first.id].perfectAt,updated_at);
 assert.throws(()=>decodeLearnerProgress([row(first.id,7,true)]));
});
test('progress requests remain bound to verified selected player and never transfer the token',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const screen=read('account/screen.mjs'),app=read('src/domain/learnerProgress.ts'),api=read('supabase/functions/learner-account/index.mjs');
 assert.match(screen,/activePlayer=verified.id/);
 assert.match(screen,/event.source!==frame\?\.contentWindow/);
 assert.match(screen,/saveLearnerResult\(\{user:currentAccount\.account\.user_id,player,stage:message\.stageId/);
 assert.match(app,/event.source!==window.parent/);
 assert.match(api,/where user_id=\$1 and id=\$2/);
 assert.match(api,/greatest\(p.best_correct,excluded.best_correct\)/);
 assert.match(api,/p.perfect or excluded.perfect/);
});
