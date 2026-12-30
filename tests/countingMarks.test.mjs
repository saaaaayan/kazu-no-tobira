import assert from 'node:assert/strict';
import test from 'node:test';
import { countingNumbers, countsEachRow, rowOnPlate } from '../src/domain/countingMarks.ts';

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
