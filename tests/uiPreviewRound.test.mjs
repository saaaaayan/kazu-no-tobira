import assert from 'node:assert/strict';
import test from 'node:test';
import { checkMathAnswer } from '../src/domain/mathAnswer.ts';
import { uiPreviewBank, uiPreviewRound } from '../src/domain/uiPreviewRound.ts';
import { templateStages as allWorldStages } from '../src/domain/worldCatalog.ts';

// Trial doors 11 to 20 are on the map but have no questions yet (K40).
const ready=stage=>!/^preschool\.x(1[1-9]|20)$/.test(stage.id);
const expected = [...allWorldStages.filter(stage=>stage.gradeId==='e1'&&stage.kind==='normal').map(stage=>stage.id),'preschool.n01','preschool.n02','preschool.n03','preschool.n04','preschool.n05',
  'e2.n01','e3.n01','e4.n01','e5.n01','e6.n01','j1.n01','j2.n01','j3.n01',
  'h1.n01','h2.n01','h3.n01','champion.n01','cosmos.n01',
  ...['e2','e3','e4','e5','e6'].flatMap(g=>[2,3,4,5].map(n=>g+'.n0'+n)),
  ...allWorldStages.filter(stage=>stage.gradeId==='preschool'&&stage.order>=5&&ready(stage)).map(stage=>stage.id)].sort();
test('public prototype exposes all 65 preschool stages and the original school demos',()=>{
  const playable=allWorldStages.map(stage=>[stage,uiPreviewRound(stage)]).filter(([,round])=>round.length);
  assert.deepEqual(playable.map(([stage])=>stage.id).sort(),expected);
  for (const [stage,round] of playable) {
    assert.equal(round.length,10);
    assert.equal(new Set(round.map(q=>q.id)).size,10);
    assert.ok(round.every(question=>question.id.startsWith('ui-preview-'+stage.id+'-')));
    assert.ok(round.every(question=>checkMathAnswer(question,question.answer)));
    if(stage.kind==='normal') assert.deepEqual(uiPreviewRound({...stage,kind:'extra'}),[]);
    assert.deepEqual(uiPreviewRound({...stage,family:'unknown'}),[]);
    if (stage.gradeId==='preschool') {
      if(stage.order<5) assert.ok(round.every(q=>q.diagram?.kind==='countingBoard'));
      assert.ok(round.every(q=>!/[＋+＝=]/.test(q.question)));
      assert.ok(round.every(q=>q.hints?.length===3 && q.steps?.length));
    } else if(stage.gradeId==='e1') assert.ok(round.every(q=>
      (q.type==='number'||(q.type==='choice'&&q.choices?.includes(q.answer)))&&q.hints?.length===3));
  }
});

test('preschool 02–05 share the correct count with diagram and targeted token',()=>{
  for(let index=2;index<=5;index++){
    const id='preschool.n0'+index;
    const stage=allWorldStages.find(item=>item.id===id);
    const questions=uiPreviewBank(stage);
    assert.equal(questions.length,10);
    assert.equal(new Set(questions.map(q=>q.question)).size,10,'ten distinct questions per stage');
    for (const q of questions) {
      const diagram=q.diagram;
      const tokens=diagram.rows.flatMap(row=>row.tokens);
      const matches=tokens.filter(token=>!diagram.targetToken || token===diagram.targetToken);
      assert.equal(Number(q.answer),matches.length,q.id);
      assert.equal(q.choices.filter(value=>checkMathAnswer(q,value)).length,1,q.id);
      assert.equal(q.hints.length,3,q.id);
      assert.ok(q.explanation.length>5);
      assert.ok(q.steps.some(step=>step.title==='くわしく しる'));
      if(index===3) assert.deepEqual(diagram.rows.map(row=>row.tokens.length),[5,Number(q.answer)-5]);
      if(index===4){
        assert.ok(diagram.targetToken);
        assert.ok(tokens.some(token=>token!==diagram.targetToken));
      }
      if(index===5){
        const before=diagram.layoutComparison?.beforeRows;
        const after=diagram.rows.map(row=>row.tokens.length);
        assert.ok(before,'stage 05 must visibly rearrange the same items');
        assert.equal(before.reduce((sum,n)=>sum+n,0),Number(q.answer),q.id);
        assert.equal(after.reduce((sum,n)=>sum+n,0),Number(q.answer),q.id);
        assert.notDeepEqual(before,after,'before and after must have different rows');
        assert.match(q.question,/ばしょを かえた あとの/u);
        assert.match(q.prompt,/したの えに/u);
        assert.notEqual(diagram.layoutComparison.before,diagram.layoutComparison.after);
      }
    }
  }
});
