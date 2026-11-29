import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('narrow or short screens compact question chrome and maintain readable touch targets',()=>{
 const a=read('../src/FullAdventure.tsx');
 assert.match(a,/viewport<=600 \|\| viewportHeight<=720/);
 assert.match(a,/!tightQuestion && <Text style=\{styles.stageCategory\}/);
 assert.match(a,/tightQuestionText: \{fontSize:23,lineHeight:31\}/);
 assert.match(a,/tightChoiceButton: \{minHeight:60/);
 assert.match(a,/tightHintButton: \{minHeight:44/);
 assert.match(a,/redundantChoicePrompt/);
 assert.match(a,/testID="question-action-dock"/);
});
test('the missing-part visual keeps both groups and all tokens while reducing height on small screens',()=>{
 const a=read('../src/components/QuestionSupport.tsx');
 assert.match(a,/const compact=width<=600\|\|height<=720/);
 assert.match(a,/splitBoxCompact:\{minHeight:64/);
 assert.match(a,/splitToyCompact:\{fontSize:24,lineHeight:30\}/);
 for(const x of ['diagram.total','diagram.placedLeft','remaining'])assert.ok(a.includes('toys('+x+')'));
});
