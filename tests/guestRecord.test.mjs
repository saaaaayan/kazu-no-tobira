import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {decodeGuestRecord,encodeGuestRecord,progressAfterGuestAnswer}=await import('../src/domain/guestRecord.ts');
const {worldIslands}=await import('../src/domain/worldCatalog.ts');

const stage=worldIslands.find(g=>g.id==='e1').stages[0];
const now=new Date('2026-12-27T00:00:00Z');
const attempt=(n,correct=true)=>({problemId:'q'+n,stageId:stage.id,skillId:'add10',submitted:1,correct,answeredAt:now.toISOString()});
const play=(correct,extra={})=>{
  let progress;
  for(let i=0;i<10;i++)progress=progressAfterGuestAnswer(progress,attempt(i,i<correct),
    i===9?{stage,correct,total:10,usedHint:false,...extra}:undefined);
  return progress;
};
const later=days=>new Date(now.getTime()+days*86_400_000);

test('a finished stage is kept with its clear and perfect marks',()=>{
  const progress=play(10);
  assert.equal(progress.attempts.length,10);
  assert.ok(progress.stages[stage.id].clearedAt);
  assert.ok(progress.stages[stage.id].perfectAt);
  assert.deepEqual(decodeGuestRecord(encodeGuestRecord(progress,now),now),progress);
});
test('a hint blocks the perfect mark and a low score does not clear',()=>{
  assert.equal(play(10,{usedHint:true}).stages[stage.id].perfectAt,undefined);
  assert.deepEqual(play(7).stages,{});
});
test('a checkpoint keeps its score and does not clear the stage it follows',()=>{
  const progress=play(9,{checkpointId:'e1.checkpoint1'});
  assert.deepEqual(progress.stages,{});
  assert.equal(progress.checkpoints['e1.checkpoint1'].correct,9);
});
test('a record is dropped after 90 unused days or when unreadable',()=>{
  const data=encodeGuestRecord(play(10),now);
  assert.ok(decodeGuestRecord(data,later(89)));
  assert.equal(decodeGuestRecord(data,later(90)),undefined);
  for(const bad of [null,'','{}','not json',JSON.stringify({lastUsedAt:now.toISOString(),progress:{version:2}})])
    assert.equal(decodeGuestRecord(bad,now),undefined,String(bad));
});
test('only the raw answer log is trimmed',()=>{
  const progress=play(10);
  const many={...progress,attempts:Array.from({length:1200},(_,i)=>attempt(i))};
  const restored=decodeGuestRecord(encodeGuestRecord(many,now),now);
  assert.equal(restored.attempts.length,1000);
  assert.equal(restored.attempts[0].problemId,'q200');
  assert.deepEqual(restored.stages,progress.stages);
});
test('only a signed-out visitor of the public build uses the device record',()=>{
  const app=readFileSync(new URL('../src/FullAdventure.tsx',import.meta.url),'utf8');
  assert.match(app,/const guest = publicPreview && !learnerStart && !review && !preparation && !invalidLearnerFrame && !adminPlay/);
  assert.match(app,/window\.parent===window/);
  assert.match(app,/if \(guest && !testing\)/);
});
test('the treasure chest draws on islands that are not school grades',()=>{
  const chest=readFileSync(new URL('../src/components/WorldMap780.tsx',import.meta.url),'utf8');
  assert.match(chest,/const glow = \(colors\[gradeIndex\] \?\? colors\[0\]\)\[1\];/);
});
