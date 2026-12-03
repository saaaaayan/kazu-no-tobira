import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mobileAtlasSize,mobileAtlasPositions,mobileAtlasNodeWidth,mobileAtlasNodeHeight,mobileAtlasScenes,mobileAtlasRoute,mobileAtlasVisibility} from '../src/domain/mobileWorldAtlasLayout.ts';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('portrait map does not need zoom or horizontal scrolling',()=>{
 const ui=read('src/components/WorldScenes780.tsx'),mobile=read('src/components/MobileWorldAtlas.tsx');
 assert.match(ui,/compact \? <MobileWorldAtlas/);
 assert.match(ui,/<WorldMapViewport zoomed=\{false\}/);
 assert.doesNotMatch(ui,/setZoomed|拡大して見る|16エリアの一覧から選ぶ/);
 assert.doesNotMatch(mobile,/ScrollView|onTouchMove|preventDefault/);
 assert.match(mobile,/onPress=\{\(\)=>onGrade\(grade\)\}/);
 assert.match(read('src/FullAdventure.tsx'),/scrollEnabled=\{!round\|\|!drawing\}/);
 assert.equal(mobileAtlasSize.width/mobileAtlasSize.height,9/16);
});
test('sixteen touch areas fit without overlaps on phone widths',()=>{
 assert.equal(mobileAtlasPositions.length,16);assert.equal(mobileAtlasScenes.length,16);
 for(const width of [244,288,320,360,390,430,699]){
  const s=width/mobileAtlasSize.width,height=mobileAtlasSize.height*s;
  const boxes=mobileAtlasPositions.map(p=>({x:(p.x-mobileAtlasNodeWidth/2)*s,y:p.y*s,w:mobileAtlasNodeWidth*s,h:mobileAtlasNodeHeight*s}));
  for(const [i,b] of boxes.entries()){
   assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=width&&b.y+b.h<=height);assert.ok(b.h>=44);
   for(const q of boxes.slice(0,i))assert.ok(b.x+b.w<=q.x||q.x+q.w<=b.x||b.y+b.h<=q.y||q.y+q.h<=b.y);
  }
 }
 for(let i=0;i<15;i++)assert.match(mobileAtlasRoute(i),/^M .* C /);
 for(const [x,y,w,h] of mobileAtlasScenes)assert.ok(x>=0&&y>=0&&x+w<=1672&&y+h<=941);
});
test('unreached island art remains but name and routes stay hidden',()=>{
 const a=[true,true,...Array(14).fill(false)];
 assert.deepEqual(mobileAtlasVisibility(a,true).labels,a);
 assert.deepEqual(mobileAtlasVisibility(a,true).paths,[true,...Array(14).fill(false)]);
 assert.ok(mobileAtlasVisibility(a,false).labels.every(Boolean));
 assert.ok(mobileAtlasVisibility(a,false).paths.every(Boolean));
 const ui=read('src/components/MobileWorldAtlas.tsx');
 assert.match(ui,/if\(!visible\)return <View/);
 assert.match(ui,/testID=\{'approved-world-island-'\+grade.id\}/);
});
