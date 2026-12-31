import assert from 'node:assert/strict';
import test from 'node:test';
import { countingNumbers, countsEachRow, firstMarkIsRed, rowOnPlate, takenMustShow } from '../src/domain/countingMarks.ts';
import { drawProposed } from '../scripts/dev-draft-figures.mjs';
import { forRandom } from '../src/domain/questionChecks.ts';

const rows=(...list)=>list.map(tokens=>({tokens}));

test('a total is counted across the rows, a comparison row by row',()=>{
  assert.equal(countsEachRow('うえの おさらと したの おさらに みかんが あります。ぜんぶで なんこ ありますか？'),false);
  assert.equal(countsEachRow('ひだりの ねこと みぎの いぬ、かずが おおいのは どちらですか？','side-by-side'),true);
  assert.deepEqual(countingNumbers(rows(['orange','orange'],['orange','orange']),false),[[1,2],[3,4]]);
  assert.deepEqual(countingNumbers(rows(['cat','cat'],['dog']),true),[[1,2],[1]]);
});

test('targets and mixed kinds are counted by kind, empty plates never',()=>{
  assert.deepEqual(countingNumbers(rows(['car','train','car']),false,'car'),[[1,0,2]]);
  assert.deepEqual(countingNumbers(rows(['apple','banana'],['banana','apple']),false),[[1,1],[2,2]]);
  assert.deepEqual(countingNumbers(rows(['empty'],['orange']),false),[[0],[1]]);
});

test('things the story puts on a plate are drawn on a plate',()=>{
  assert.equal(rowOnPlate('うえの おさらと したの おさらに みかんが あります。','うえ',['orange']),true);
  assert.equal(rowOnPlate('｜絵《え》の いちごは ｜何《なん》こですか？','1さらめ',['strawberry']),true);
  assert.equal(rowOnPlate('かごの みかんと おさらの みかん','かご',['orange']),false);
  assert.equal(rowOnPlate('ドーナツを 2つの おさらに ぜんぶ わけて のせます。',undefined,['donut']),false);
  assert.equal(rowOnPlate('ふうせんは なんこですか？',undefined,['balloon']),false);
});

test('a subtraction picture shows what was taken only when the words do not say it',()=>{
  assert.equal(takenMustShow('えを みてね。あめを いくらか たべました。',4),true);
  assert.equal(takenMustShow('りんごが 7こ あります。3こ たべました。',3),false);
  assert.equal(takenMustShow('1こも たべませんでした。',0),false);
  assert.equal(firstMarkIsRed('あかい たまと しろい たまを あわせると 9こです。'),true);
  assert.equal(firstMarkIsRed('あおい まると きいろい まる'),false);
});

test('figures do not draw the answer and do not fall back to plain dots',()=>{
  const svg=diagram=>drawProposed({kind:'proposed',...diagram}).svg;
  assert.match(svg({proposedKind:'increaseUnknownGain',start:4,total:9,description:'ふえる図'}),/＋5わ/);
  assert.match(svg({proposedKind:'pictureGraphLayout',description:'図',rows:[{label:'うさぎ',token:'rabbit',count:2},{label:'ぶどう',token:'grape',count:2}]}),/🐰[\s\S]*🍇/);
  assert.match(svg({proposedKind:'threeStepStory',description:'池の魚の場面',initial:4,step1:5,step2:-2}),/🐟/);
  assert.match(svg({proposedKind:'shapeBoard',mode:'tiles',shape:'square',transform:'turn',description:'大きな三角形から回転'}),/？/);
});

test('a random run offers only what I have not checked, unless the screen filter asks otherwise',()=>{
  const s=(pc,phone)=>({pc,phone});
  assert.deepEqual([s('none','none'),s('ok','none'),s('ok','ok'),s('fix','none')].map(state=>forRandom(state,false)),[true,true,false,false]);
  assert.equal(forRandom(s('ok','ok'),true),true);
});
