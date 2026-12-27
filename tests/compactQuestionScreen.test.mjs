import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const app=read('../src/FullAdventure.tsx');
test('next/result and manual answer actions are outside the scrolling question content',()=>{
  const dock=app.slice(app.indexOf('testID="question-action-dock"'));
  assert.ok(app.indexOf('</ScrollView>\n      {round && question && !round.complete')<app.indexOf('testID="question-action-dock"'));
  assert.match(dock,/onPress=\{advance\}/);
  assert.match(dock,/onPress=\{\(\)=>void submit\(\)\}/);
  assert.equal((app.match(/onPress=\{advance\}/g)||[]).length,1);
  assert.match(app,/scrollViewport: \{flex:1,minHeight:0\}/);
  assert.match(app,/actionDock: \{flexShrink:0/);
  assert.match(app,/!autoTraceEnabled && !autoGradePreschoolChoice/);
  assert.match(app,/shownMode==='handwriting'&&\(blocked\|\|drawing\)/);
});
test('compact rounds retain readable question, diagrams and explanation, with a foldable memo',()=>{
  assert.match(app,/compactQuestion \|\| preschoolChildView/);
  assert.match(app,/styles.feedbackColumns/);
  assert.match(app,/value=\{question.explanation\}/);
  assert.match(app,/collapsedByDefault=\{!wide\|\|youngest\|\|Boolean\(round.feedback\)\}/);
  const memo=read('../src/components/CalculationMemo.tsx');
  assert.match(memo,/collapsed\?styles.hidden:styles.memoBody/);
  assert.match(memo,/hidden: \{display:'none'\}/);
  assert.match(memo,/setHistory/);
});
