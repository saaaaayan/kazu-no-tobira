import test from 'node:test';
import assert from 'node:assert/strict';
import {questionIdLabel,shownId,fullQuestionId} from '../src/domain/questionIdLabel.ts';

test('four islands are shown short, the school grades as before',()=>{
  assert.deepEqual(['preschool','sage','champion','cosmos','e1','h3'].map(grade=>questionIdLabel('draft:toc.'+grade+'.n01:001')),
    ['p.n01:001','x1.n01:001','x2.n01:001','x3.n01:001','e1.n01:001','h3.n01:001']);
  assert.equal(shownId('draft:toc.preschool.n01:001'),'p.n01:001');
  assert.equal(shownId('draft:toc.e1.n01:001'),'draft:toc.e1.n01:001');
});
test('a number is found by its short and its long form',()=>{
  for(const typed of ['p.n01:001','preschool.n01:001','draft:toc.preschool.n01:001'])assert.equal(fullQuestionId(typed),'draft:toc.preschool.n01:001');
  assert.equal(fullQuestionId('x3.s05:001'),'draft:toc.cosmos.s05:001');
  assert.equal(fullQuestionId('ほか'),'ほか');
});
