// C62: check tests, trial doors and legend doors are asked, judged and recorded by the server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from '../server/play.mjs';
import { mapStageId, roundAllowed, servedStage } from '../server/member-play.mjs';
import { checkpointGrades, learnerGradeOrder, learnerStageIds } from '../server/learner-road.mjs';
import { SERVER_GRADES, serverBank, trialCount } from '../src/domain/serverStages.ts';
import { devBankName, hasDevDraftRound } from '../src/domain/devDrafts.ts';

const secret = 'A'.repeat(43), learner = '11111111-1111-4111-8111-111111111111';
const bank = stage => Array.from({ length: 12 }, (_, i) => ({ version_id: stage + ':' + i, payload_text: JSON.stringify({
  id: stage + ':' + i, type: 'number', question: 'q', answer: '3', explanation: 'x', difficulty: 1 + i % 3,
  steps: ['s'], mistakes: [] }) }));
function fakePool({ results = [], startGrade = 'e1', item } = {}) {
  const log = [];
  return { log, connect: async () => ({ release() {}, query: async (sql, values) => {
    log.push({ sql, values });
    if (sql.includes('from learning.learners\n')) return { rows: [{ id: learner }] };
    if (sql.startsWith('select start_grade')) return { rows: [{ start_grade: startGrade }] };
    if (sql.startsWith('select r.stage_id')) return { rows: results };
    if (sql.includes('v.version_id from question_catalog.publications')) return { rows: bank(values[0]) };
    if (item && sql.includes('a.id = $1 and a.learner_id = $2')) return { rows: [item] };
    if (sql.includes('as total')) return { rows: [{ total: 10, answered: 1, correct: 0 }] };
    return { rows: [] };
  } }) };
}
const cleared = Array.from({ length: 5 }, (_, i) => ({ stage_id: 'toc.e1.n0' + (i + 1), best_correct: 10, perfect: false }));

test('the server and the road count the same trial doors, and check tests only where the map has them', () => {
  for (const grade of learnerGradeOrder) {
    assert.equal(learnerStageIds(grade).filter(id => /\.x\d\d$/.test(id)).length, trialCount(grade), grade);
    assert.equal(serverBank(grade, 'c', 1), SERVER_GRADES.includes(grade) && checkpointGrades.includes(grade), grade);
  }
});

test('every drafted trial and legend stage has its own place on the road', () => {
  for (const grade of ['e1', 'e2']) {
    for (let order = 0; order < 75; order += 1) {
      const kind = order < 50 ? 'normal' : order < 70 ? 'extra' : 'secret';
      if (!hasDevDraftRound(grade, kind, order, true)) continue;
      const id = mapStageId('toc.' + devBankName(order, grade), learnerStageIds);
      assert.ok(id && servedStage(id), grade + ' ' + order);
    }
  }
});

test('a check test asks two questions from each of its five stages, in stage order for a pre-schooler', async () => {
  for (const grade of ['preschool', 'e1']) {
    const pool = fakePool({ results: cleared });
    const [status, body] = await play(pool, 'start', { secret, stageId: 'toc.' + grade + '.c01', start_grade: 'e1' });
    assert.equal(status, 200, grade);
    // SR-G02: a preschool check test asks five, a grade-school one ten.
    const each = grade === 'preschool' ? 1 : 2;
    assert.equal(body.questions.length, each * 5);
    const sources = body.questions.map(question => question.id.split(':')[0]);
    for (let i = 1; i <= 5; i += 1) assert.equal(sources.filter(stage => stage === 'toc.' + grade + '.n0' + i).length, each);
    if (grade === 'preschool') assert.deepEqual(sources, [...sources].sort());
    assert.ok(body.questions.every(question => question.answer === ''));
    const made = pool.log.find(entry => entry.sql.startsWith('insert into learning.attempts'));
    assert.ok(made.values.includes('toc.' + grade + '.c01'));
  }
});

test('a guest takes a check test only after its five stages', async () => {
  const ask = (stageId, results) => play(fakePool({ results }), 'start', { secret, stageId, start_grade: 'e1' });
  assert.equal((await ask('toc.e1.c01', cleared.slice(0, 2)))[1].code, 'stage_locked');
  assert.equal((await ask('toc.e1.c001', cleared))[0], 404);
});

test('a registered player reaches a check test, every trial door and the legend doors in turn', () => {
  const route = learnerStageIds('e1');
  const rows = route.slice(0, 70).map(stage_id => ({ stage_id, best_correct: 10 }))
    .concat(Array.from({ length: 10 }, (_, i) => ({ stage_id: 'e1.checkpoint' + (i + 1), best_correct: 10 })));
  const allowed = (id, done) => roundAllowed('e1', id, done, learnerGradeOrder, learnerStageIds);
  assert.equal(allowed('e1.x20', rows), true);
  assert.equal(allowed('e1.s05', rows), true);
  assert.equal(allowed('e1.s05', rows.filter(row => row.stage_id !== 'e1.x20')), false);
  assert.equal(allowed('e1.checkpoint2', rows.filter(row => row.stage_id !== 'e1.checkpoint2')), true);
  assert.equal(allowed('e1.checkpoint3', rows.filter(row => row.stage_id !== 'e1.checkpoint2')), false);
});

test('a miss at a legend door shows neither the answer nor the explanation', async () => {
  const item = stage_id => ({ stage_id, status: 'in_progress', input: null, suspended: false, used_hint: false,
    payload_text: bank('q')[0].payload_text });
  const miss = async stage => (await play(fakePool({ item: item(stage) }), 'answer',
    { secret, attempt: learner, seq: 0, answer: '2' }))[1];
  const legend = await miss('toc.e1.s01');
  assert.deepEqual([legend.correct, legend.answer, legend.explanation, legend.steps], [false, '', '', []]);
  assert.equal((await miss('toc.e1.n01')).answer, '3');
});

// Owner, 2027-01-01: tracing is judged on the device; the server records the reported finish.
test('a tracing stage is issued by the server and records the finish the device reports', async () => {
  const { preschoolBanks } = await import('../scripts/preschool-banks.mjs');
  const { judge, presentation } = await import('../server/published-bank.mjs');
  for (const bank of preschoolBanks().filter(bank => /\.n1[1-5]$/.test(bank.stageId))) {
    for (const question of bank.questions) {
      assert.ok(presentation(question).preschoolTrace, question.id);
      assert.equal(judge(question, 'できた')?.correct, true, question.id);
    }
  }
  for (const id of ['preschool.n11', 'preschool.n15', 'preschool.checkpoint3']) assert.equal(servedStage(id), true, id);
});

test('grades one and two take the midterm, the final and check tests from their own road', async () => {
  for (const grade of ['e1', 'e2']) {
    for (const id of [grade + '.midterm', grade + '.final', grade + '.checkpoint1']) assert.equal(servedStage(id), true, id);
  }
  assert.equal(servedStage('e3.midterm'), false);
});

test('a grade two player already past a check test is not sent back to it', () => {
  const route = learnerStageIds('e2');
  const allowed = (id, rows) => roundAllowed('e2', id, rows, learnerGradeOrder, learnerStageIds);
  const clearedTo = n => route.slice(0, n).map(stage_id => ({ stage_id, best_correct: 10 }));
  // Seven stages cleared before the tests existed: the eighth stays open.
  assert.equal(allowed(route[7], clearedTo(7)), true);
  // Five cleared and no further: the first test stands in the way, as on the other islands.
  assert.equal(allowed(route[5], clearedTo(5)), false);
  assert.equal(allowed('e2.checkpoint1', clearedTo(5)), true);
});
