import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {liveQuestionService} from '../server/live-question-service.mjs';

// SR-G06 / SR-C11: stages and checkpoints allow the approved hints; answers are
// graded per question and cannot be changed. Midterm and final tests are not
// implemented yet, so no round of those kinds can be started.

test('hint buttons and the hint handler do not exclude checkpoints',()=>{
  const source=readFileSync(new URL('../src/FullAdventure.tsx',import.meta.url),'utf8');
  assert.ok(!source.includes('checkpointRound'));
  assert.ok(source.includes('const hints = preparation ? [] : liveCard'));
  assert.ok(source.includes('if (preparation || !round || !question || round.feedback || submitting.current) return;'));
  assert.equal([...source.matchAll(/onPress=\{showHint\}/g)].length,7);
});

const rows=Array.from({length:10},(_,i)=>({id:'e1.forest:'+i,stageId:'e1.forest',fingerprint:'v1',
  payload:{id:'e1.forest:'+i,type:'number',question:'1＋1',prompt:'答え',answer:'2',
    hints:['数えよう','1から始めよう','1を足そう'],explanation:'1＋1＝2'}}));
const newService=()=>liveQuestionService({
  findCandidates:async()=>rows,
  findCurrent:async({id})=>rows.find(row=>row.id===id),
});

for (const [mode,stageId] of [['stage','e1.forest'],['checkpoint','e1.checkpoint1']]) {
  test(mode+' allows three hint levels and does not allow changing a graded answer',async()=>{
    const service=newService();
    const round=await service.start({mode,stageId});
    const id=round.questions[0].id;
    for(let level=0;level<3;level++)
      assert.deepEqual(await service.hint({token:round.token,id,level}),
        {hint:rows[0].payload.hints[level],more:level<2});
    const grade=await service.grade({token:round.token,id,answer:'1'});
    assert.equal(grade.correct,false);
    assert.equal(grade.answer,'2');
    assert.equal(grade.explanation,'1＋1＝2');
    await assert.rejects(service.grade({token:round.token,id,answer:'2'}),{status:409});
  });
}

test('midterm and final test rounds cannot be started',async()=>{
  for (const mode of ['midterm','final'])
    await assert.rejects(newService().start({mode,stageId:'e1.forest'}),error=>error.status>=400);
});
