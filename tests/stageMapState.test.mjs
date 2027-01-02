import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stageMapState,stageMapPalette,stageMapStates,checkpointMapState} from '../src/domain/stageMapState.ts';
import {worldIslands} from '../src/domain/worldCatalog.ts';
import {emptyProgress} from '../src/domain/progress.ts';
import {finishWorldStage} from '../src/domain/worldProgress.ts';
import {learnerStageAvailable} from '../src/domain/trialEntry.ts';
import {decodeLearnerProgress} from '../src/domain/learnerProgress.ts';

const at='2026-12-01T00:00:00Z';
test('all four states have distinct backgrounds, borders and legible number colors',()=>{
 for(const field of ['backgroundColor','borderColor','numberColor'])assert.equal(new Set(stageMapStates.map(state=>stageMapPalette[state][field])).size,4);
 const luminance=hex=>{
  const rgb=hex.slice(1).match(/../g).map(s=>parseInt(s,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
 };
 for(const color of Object.values(stageMapPalette))assert.ok((luminance(color.backgroundColor)+.05)/(luminance(color.numberColor)+.05)>=4.5,color.label);
});
test('7 correct leaves stage current, 8 or 9 clears it, and unaided 10 is perfect',()=>{
 // A ten-question place, so the thresholds are 8 and 10.
 const grade={...worldIslands[0],stages:worldIslands[0].stages.map(s=>({...s,questions:10}))}, [first,second,third]=grade.stages;
 const states=p=>grade.stages.slice(0,3).map(s=>stageMapState(learnerStageAvailable(p,grade.id,s),p.stages[s.id]));
 assert.deepEqual(states(emptyProgress),['current','locked','locked']);
 const failed=finishWorldStage(emptyProgress,first,7,false,at);
 assert.deepEqual(states(failed),['current','locked','locked']);
 for(const score of [8,9]){
  const cleared=finishWorldStage(emptyProgress,first,score,false,at);
  assert.deepEqual(states(cleared),['cleared','current','locked']);
 }
 const assisted=finishWorldStage(emptyProgress,first,10,true,at);
 assert.deepEqual(states(assisted),['cleared','current','locked']);
 const perfect=finishWorldStage(assisted,first,10,false,at);
 assert.deepEqual(states(perfect),['perfect','current','locked']);
 const replay=finishWorldStage(perfect,first,8,false,at);
 assert.deepEqual(states(replay),['perfect','current','locked']);
 assert.equal(stageMapState(false,replay.stages[first.id]),'locked');
});
test('saved learner score restores actual color, not old special stage perfect assumption',()=>{
 const normal=decodeLearnerProgress([{stage_id:'e1.forest',best_correct:8,perfect:false,updated_at:at}]);
 const perfect=decodeLearnerProgress([{stage_id:'e1.forest',best_correct:10,perfect:true,updated_at:at}]);
 assert.equal(stageMapState(true,normal.stages['e1.forest']),'cleared');
 assert.equal(stageMapState(true,perfect.stages['e1.forest']),'perfect');
 assert.equal(stageMapState(true,normal.stages['e1.forest'],true),'perfect');
});
test('existing circular pin shape, dimensions and icon positions remain intact',()=>{
 const s=readFileSync(new URL('../src/components/WorldScenes780.tsx',import.meta.url),'utf8');
 assert.match(s,/stageMapState\(unlocked,record,!learnerStartGrade&&legacy.has\(stage.id\)\)/);
 assert.match(s,/learnerStartGrade&&\{backgroundColor:color.backgroundColor,borderColor:color.borderColor\}/);
 assert.match(s,/learnerStartGrade&&\{color:color.numberColor\}/);
 assert.match(s,/stagePin:\{position:'absolute',borderRadius:50/);
 assert.match(s,/\{width:marker,height:marker,left:position.x-marker\/2,top:position.y-marker\/2\}/);
 assert.match(s,/pinStar:\{position:'absolute',top:-11,right:-4/);
 assert.match(s,/pinCheck:\{position:'absolute',top:-9,right:-4/);
 assert.match(s,/pinLock:\{position:'absolute',bottom:1/);
 assert.match(s,/testID="stage-progress-legend"/);
 assert.match(s,/disabled=\{!selectable\}/);
});

test('checkpoint badges use persisted results and never override the lock',()=>{
 assert.equal(checkpointMapState(false,{correct:10,total:10}),'locked');
 assert.equal(checkpointMapState(true,undefined),'current');
 for(const correct of [0,7])assert.equal(checkpointMapState(true,{correct,total:10}),'current');
 for(const correct of [8,9])assert.equal(checkpointMapState(true,{correct,total:10}),'cleared');
 assert.equal(checkpointMapState(true,{correct:10,total:10}),'perfect');
 assert.equal(checkpointMapState(true,{correct:8,total:9}),'current');
 const s=readFileSync(new URL('../src/components/WorldScenes780.tsx',import.meta.url),'utf8');
 const checkpoint=s.slice(s.indexOf('{checkpointsFor(grade).map(checkpoint=>'),s.indexOf('{grade.stages.map((stage,index)=>',s.indexOf('{checkpointsFor(grade).map(checkpoint=>')));
 assert.match(checkpoint,/checkpointMapState\(enabled,/);
 assert.match(checkpoint,/progress.checkpoints\?\.\[checkpoint.id\]/);
 assert.match(checkpoint,/\{passed&&<StageAchievementBadge perfect=\{perfect\}\/>\}/);
 assert.doesNotMatch(checkpoint,/✓ クリア/);
 assert.match(checkpoint,/<CheckpointPaper state=\{state\} number=\{checkpoint.number\}\/>/);
});

test('checkpoint paper keeps a recognisable folded sheet and answer fields in every state',()=>{
 const s=readFileSync(new URL('../src/components/WorldScenes780.tsx',import.meta.url),'utf8');
 const paper=s.slice(s.indexOf('function CheckpointPaper('),s.indexOf('export function IslandStageMap'));
 assert.match(paper,/state==='locked'/);
 assert.match(paper,/state==='current'/);
 assert.match(paper,/state==='cleared'/);
 assert.match(paper,/M59 2 V12 H69/);
 assert.match(paper,/<Rect x=\{8\} y=\{y\}/);
 assert.match(paper,/translate\(59 44\)/);
 assert.match(s,/<CheckpointPaper state=\{state\} number=\{checkpoint.number\}\/>/);
 assert.equal((paper.match(/<SvgText /g)||[]).length,3);
 assert.doesNotMatch(paper,/numberOfLines|adjustsFontSizeToFit|<Text /);
 assert.doesNotMatch(s,/styles\.checkpointPaperTitle|styles\.checkpointPaperRange/);
 assert.match(paper,/viewBox="0 0 72 72"/);
 assert.match(paper,/y=\{18\} fontSize=\{13\}/);
 assert.match(paper,/y=\{32\} fontSize=\{number>=10\?12:13\}/);
 assert.match(paper,/y=\{66\} fontSize=\{11\}/);
});

test('a stage that is not open yet can be pressed and says how it opens',()=>{
 const s=readFileSync('src/components/WorldScenes780.tsx','utf8');
 assert.match(s,/const selectable=waiting\(stage\) \|\|/);
 assert.match(s,/まえの ステージや テストを\\nクリアすると ひらくよ。/);
});
