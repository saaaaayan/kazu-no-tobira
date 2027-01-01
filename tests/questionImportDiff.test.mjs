import test from 'node:test';
import assert from 'node:assert/strict';
import { diffImport, stateQuery } from '../scripts/question-db-diff.mjs';

const question = (id, fp, stage = 'toc.e1.n01') => ({ id, fp, stage, skill: 'e1.count', whole: true });
const wanted = {
  curriculumId: 'jp-2026',
  islands: [{ id: 'e1', title: '1ねん', name: 'しま', position: 1 }],
  units: [{ id: 'e1.u01', name: 'かず', position: 1 }],
  stages: [{ id: 'toc.e1.n01', title: 'かぞえる', unit: 'かず', skill: '', size: 10, beta: 20, unit_id: 'e1.u01' }],
  ranges: [{ test: 'toc.e1.c01', source: 'toc.e1.n01' }],
  questions: [question('draft:toc.e1.n01:001', 'a'), question('draft:toc.e1.n01:002', 'b')],
};
// The database right after that import.
const imported = () => ({
  curriculum: true, released: true,
  islands: [['e1', '1ねん', 'しま', 1, 'jp-2026']],
  units: [['e1.u01', 'かず', 1]],
  stages: [['toc.e1.n01', 'かぞえる', 'かぞえる', 'かず', '', 10, 20, 'e1.u01']],
  ranges: [['toc.e1.c01', 'toc.e1.n01']],
  questions: [['draft:toc.e1.n01:001', 'a', 'toc.e1.n01', true, true, 'yes'], ['draft:toc.e1.n01:002', 'b', 'toc.e1.n01', true, true, 'yes']],
  publications: [['toc.e1.n01', 'draft:toc.e1.n01:001', 'a'], ['toc.e1.n01', 'draft:toc.e1.n01:002', 'b']],
  stageQuestions: [['draft:toc.e1.n01:001', 'toc.e1.n01'], ['draft:toc.e1.n01:002', 'toc.e1.n01']],
  stageSkills: [['toc.e1.n01', 'e1.count']],
  shown: [['toc.e1.n01']],
});

test('a database that has everything gets nothing', () => {
  const found = diffImport(wanted, imported());
  assert.deepEqual([found.info, found.send, found.publish], [null, [], false]);
});

test('only the new and the fixed questions are sent', () => {
  const found = diffImport({ ...wanted, questions: [question('draft:toc.e1.n01:001', 'a'), question('draft:toc.e1.n01:002', 'c'), question('draft:toc.e1.n01:003', 'd')] }, imported());
  assert.deepEqual(found.send.map(q => q.fp), ['c', 'd']);
  assert.deepEqual([found.info, found.stale, found.off, found.publish], [null, [], [], true]);
});

test('a renamed stage is sent although no question changed', () => {
  const found = diffImport({ ...wanted, stages: [{ ...wanted.stages[0], title: 'かずを かぞえる' }] }, imported());
  assert.deepEqual([found.info.stages.length, found.info.islands, found.info.units, found.info.ranges], [1, [], [], []]);
  assert.deepEqual([found.send, found.publish], [[], false]);
});

test('a question that left is named, and the ones that stay are not touched', () => {
  const found = diffImport({ ...wanted, questions: [wanted.questions[0]] }, imported());
  assert.deepEqual(found.send, []);
  assert.deepEqual(found.stale, [{ stage_id: 'toc.e1.n01', question_id: 'draft:toc.e1.n01:002' }]);
  assert.deepEqual(found.off, ['draft:toc.e1.n01:002']);
  assert.deepEqual(found.skip, found.stale);
});

test('a lost publication, a hidden stage and a missing release are made up for', () => {
  const have = imported();
  have.publications.pop();
  assert.deepEqual(diffImport(wanted, have).send.map(q => q.id), ['draft:toc.e1.n01:002']);
  assert.deepEqual(diffImport(wanted, { ...imported(), shown: [] }).show, ['toc.e1.n01']);
  assert.equal(diffImport(wanted, { ...imported(), released: false }).publish, true);
});

test('the state is asked for with one read-only statement', () => {
  const sql = stateQuery('jp-2026', 'dev-v03-x');
  assert.match(sql.trim(), /^select jsonb_build_object\(/);
  assert.equal(sql.split(';').filter(part => part.trim()).length, 1);
  assert.doesNotMatch(sql, /\b(insert|update|delete|create|drop)\b/i);
});
