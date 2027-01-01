// C62: preschool questions are asked and judged by the server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { preschoolBanks } from '../scripts/preschool-banks.mjs';
import { judge, presentation } from '../server/published-bank.mjs';
import { pickPreschoolRound } from '../src/domain/preschoolRound.ts';
import { mapStageId, roundAllowed, servedStage } from '../server/member-play.mjs';
import { learnerGradeOrder, learnerStageIds } from '../server/learner-road.mjs';
import { devBankName } from '../src/domain/devDrafts.ts';
import { worldIslands } from '../src/domain/worldCatalog.ts';

const banks = preschoolBanks();
const questions = banks.flatMap(bank => bank.questions);
const stages = worldIslands.find(island => island.id === 'preschool').stages;

test('every preschool stage has a bank under its own number, on its own place of the map', () => {
  // The five tracing stages are judged on the device and stay out of the server.
  const served = stages.filter(stage => !(stage.kind === 'normal' && stage.order >= 10 && stage.order < 15));
  assert.equal(banks.length, 60);
  assert.equal(new Set(questions.map(question => question.id)).size, questions.length);
  for (const [order, bank] of banks.entries()) {
    assert.equal(bank.stageId, 'toc.' + devBankName(served[order].order, 'preschool'));
    assert.equal(mapStageId(bank.stageId, learnerStageIds), served[order].id);
    assert.equal(servedStage(served[order].id), true);
    assert.ok(bank.questions.length >= 10, bank.stageId);
  }
});

test('the right answer of every question is judged right, and is not sent before it is given', () => {
  for (const question of questions) {
    assert.equal(judge(question, question.answer)?.correct, true, question.id);
    const shown = presentation(question);
    assert.equal(shown.answer, '');
    assert.equal(shown.explanation, '');
    for (const name of ['preschoolTrace', 'preschoolNumberMatch', 'preschoolSequenceFill', 'preschoolTwoRules',
      'preschoolNumeral', 'preschoolNumberActivity']) assert.deepEqual(shown[name], question[name], question.id);
  }
});

test('a round keeps the authored order, and the first stage picks ten varied questions', () => {
  const shuffledBank = [...banks[5].questions].reverse();
  assert.deepEqual(pickPreschoolRound(shuffledBank).map(q => q.id), banks[5].questions.map(q => q.id));
  const first = pickPreschoolRound(banks[0].questions);
  assert.equal(first.length, 10);
  assert.equal(new Set(first.map(q => q.id)).size, 10);
  // Still ten when the answers are not one to three.
  assert.equal(pickPreschoolRound(banks[0].questions.map(q => ({ ...q, answer: '7' }))).length, 10);
});

test('preschool legends open to a registered player once the road before them is cleared', () => {
  const rows = learnerStageIds('preschool').slice(0, 60).map(stage_id => ({ stage_id, best_correct: 10 }))
    .concat(Array.from({ length: 10 }, (_, i) => ({ stage_id: 'preschool.checkpoint' + (i + 1), best_correct: 10 })));
  const allowed = done => roundAllowed('preschool', 'preschool.s05', done, learnerGradeOrder, learnerStageIds);
  assert.equal(allowed(rows), true);
  assert.equal(allowed(rows.filter(row => row.stage_id !== 'preschool.x10')), false);
});
