import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {liveQuestionService} from '../server/live-question-service.mjs';

test('all six hint buttons and the hint handler exclude preview and live checkpoints',()=>{
  const source=readFileSync(new URL('../src/FullAdventure.tsx',import.meta.url),'utf8');
  assert.ok(source.includes("const checkpointRound = Boolean(round?.checkpoint || round?.live?.mode === 'checkpoint');"));
  assert.ok(source.includes('const hints = preparation ? [] : checkpointRound ? [] : liveCard'));
  assert.ok(source.includes('if (preparation || !round || !question || round.feedback || checkpointRound || submitting.current) return;'));
  const buttons=[...source.matchAll(/onPress=\{showHint\}/g)];
  assert.equal(buttons.length,6);
  for(const button of buttons){
    const preceding=source.slice(button.index-320,button.index);
    assert.ok(preceding.includes('{!checkpointRound && '),'every hint button must be guarded');
  }
});

test('checkpoint hint API rejects all hint levels, while ordinary hints and grading remain available',async()=>{
  const rows=Array.from({length:10},(_,i)=>({id:'e1.forest:'+i,stageId:'e1.forest',fingerprint:'v1',
    payload:{id:'e1.forest:'+i,type:'number',question:'1＋1',prompt:'答え',answer:'2',
      hints:['数えよう','1から始めよう','1を足そう'],explanation:'1＋1＝2'}}));
  let lookups=0;
  const service=liveQuestionService({
    findCandidates:async()=>rows,
    findCurrent:async({id})=>{lookups++;return rows.find(row=>row.id===id);},
  });
  const checkpoint=await service.start({mode:'checkpoint',stageId:'e1.checkpoint1'});
  const id=checkpoint.questions[0].id;
  for(let level=0;level<3;level++)
    await assert.rejects(service.hint({token:checkpoint.token,id,level}),{status:403});
  assert.equal(lookups,0);
  const grade=await service.grade({token:checkpoint.token,id,answer:'1'});
  assert.equal(grade.correct,false);
  assert.equal(grade.answer,'2');
  assert.equal(grade.explanation,'1＋1＝2');
  await assert.rejects(service.grade({token:checkpoint.token,id,answer:'2'}),{status:409});
  const ordinary=await service.start({mode:'stage',stageId:'e1.forest'});
  assert.deepEqual(await service.hint({token:ordinary.token,id:ordinary.questions[0].id,level:0}),
    {hint:'数えよう',more:true});
});
