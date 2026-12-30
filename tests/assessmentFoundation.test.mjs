import assert from 'node:assert/strict';
import test from 'node:test';
import { sageIsland, worldIslands, stageCounts } from '../src/domain/worldCatalog.ts';
import { emptyProgress } from '../src/domain/progress.ts';
import { canPlayWorldStage, progressAfterWorldAnswer } from '../src/domain/playMode.ts';
import { isIslandUnlocked, isWorldStageUnlocked } from '../src/domain/worldProgress.ts';
import { assessmentIslands } from '../src/domain/assessmentPlan.ts';
import { dealAssessmentCycle } from '../src/domain/balancedAssessment.ts';
const premium = { plan:'premium', verifiedUntil:Infinity };
import { drawStageRound, decodeStageDeck } from '../src/domain/stageDeck.ts';

test('16島の1,350ステージに、規定どおりの試験位置と出題範囲を割り当てる', () => {
  assert.equal(assessmentIslands.length, 16);
  assert.equal(assessmentIslands[0].name, 'ぬいぐるみの島');
  assert.deepEqual(assessmentIslands.slice(-3).map(island => island.name), ['魔法使いの島', '王国', '宇宙の島']);
  const all = assessmentIslands.flatMap(island => island.stages);
  assert.equal(new Set(all.map(stage => stage.id)).size, 1350);
  assert.equal(all.filter(stage => stage.assessment?.kind === 'checkpoint').length, 174);
  assert.equal(all.filter(stage => stage.assessment?.kind === 'final').length, 16);
  for (const island of assessmentIslands) {
    const counts = stageCounts(worldIslands.find(item => item.id === island.id));
    assert.equal(island.stages.length, counts.main + counts.secret);
    const ids = island.stages.map(stage => stage.id);
    assert.deepEqual(
      island.stages.filter(stage => stage.assessment?.kind === 'checkpoint').map(stage => stage.number),
      Array.from({length:counts.normal/5-1},(_,i)=>(i+1)*5),
    );
    for (const stage of island.stages) {
      assert.equal(stage.bankSize, 100);
      assert.equal(stage.roundSize, 10);
      if (stage.assessment?.kind === 'checkpoint') {
        assert.deepEqual(stage.assessment.sourceStageIds, ids.slice(stage.number - 5, stage.number - 1));
      }
    }
    assert.deepEqual(island.stages[counts.normal-1].assessment, {
      kind: 'final',
      sourceStageIds: ids.slice(0,counts.normal).filter((_,index) => index%5 !== 4),
    });
    assert.equal(island.stages.filter(stage => stage.track === 'extra').length, counts.extra);
    assert.equal(island.stages.filter(stage => stage.track === 'secret').length, 5);
  }
});

test('賢者の島は高3の通常・EX60地点が必要で、未配信地点は試験モードでも出題しない', () => {
  assert.equal(worldIslands.length, 16);
  const grade = worldIslands.find(island => island.id === 'h3');
  const stages = Object.fromEntries(grade.stages.slice(0,stageCounts(grade).main).map(stage => [stage.id, {clearedAt:'2026-11-15'}]));
  const complete = { ...emptyProgress, stages };
  const incomplete = { ...complete, stages: { ...stages } };
  delete incomplete.stages[grade.stages[stageCounts(grade).normal-1].id];
  assert.equal(isIslandUnlocked(incomplete, 'sage'), false);
  assert.equal(isIslandUnlocked(complete, 'sage'), true);
  assert.equal(isWorldStageUnlocked(complete, sageIsland.stages[0]), true);
  assert.equal(sageIsland.stages.filter(stage => canPlayWorldStage('test', complete, stage, premium)).length, 3);
  assert.equal(canPlayWorldStage('normal', incomplete, sageIsland.stages[0]), false);
  assert.equal(canPlayWorldStage('normal', complete, sageIsland.stages[0], premium), true);
});

test('賢者の島の成績は通常モードで保存形式に入り、テストモードの成績は混ざらない', () => {
  const stage = sageIsland.stages[0];
  const attempt = { problemId:'sage.n01:bank1:algebra:5-6', stageId:stage.id, skillId:'sage.algebra',
    submitted:13, correct:true, answeredAt:'2026-11-16T07:00:00.000Z' };
  assert.equal(progressAfterWorldAnswer('test',emptyProgress,attempt),undefined);
  const next = progressAfterWorldAnswer('normal',emptyProgress,attempt,{stage,correct:10,usedHint:true});
  const restored = JSON.parse(JSON.stringify(next));
  assert.equal(restored.attempts[0].skillId,'sage.algebra');
  assert.equal(restored.stages[stage.id].bestCorrect,10);
  assert.ok(restored.stages[stage.id].clearedAt);
  assert.equal(restored.stages[stage.id].perfectAt,undefined);
  assert.equal(canPlayWorldStage('test',restored,sageIsland.stages[1],premium),true);
});

test('分野別に10回へ均等に配分し、保存・復元しても一巡と次周の非重複を維持する', () => {
  const counters = [23,27,12,18,20];
  const questions = counters.flatMap((count,topic) => Array.from({length:count}, (_,i) => ({
    id: topic + ':' + i, topic: String(topic),
  })));
  const ids = questions.map(q => q.id);
  let state = 13;
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2**32);
  const seen = new Set();
  let deck = dealAssessmentCycle(questions, undefined, 1, random);
  for (let round=0; round<10; round++) {
    assert.equal(deck.lastRound.length,10);
    for (const [topic,count] of counters.entries()) {
      const drawn = deck.lastRound.filter(id => id.startsWith(topic + ':')).length;
      assert.ok(drawn >= Math.floor(count/10) && drawn <= Math.ceil(count/10));
    }
    for (const id of deck.lastRound) {
      assert.ok(!seen.has(id));
      seen.add(id);
    }
    const saved = decodeStageDeck(JSON.stringify(deck), ids, 1);
    if (round < 9) deck = drawStageRound(ids, 10, 1, saved, random);
  }
  assert.equal(seen.size,100);
  assert.equal(deck.remaining.length,0);
  const next = dealAssessmentCycle(questions, deck, 1, random);
  assert.equal(next.cycle,2);
  assert.ok(next.lastRound.every(id => !deck.lastRound.includes(id)));
});
