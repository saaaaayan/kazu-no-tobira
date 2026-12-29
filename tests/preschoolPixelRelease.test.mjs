import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('The preschool island uses live pixel plush SVG behind all interactive stage targets',()=>{
  const source=read('src/components/WorldScenes780.tsx');
  const art=read('src/components/PreschoolPixelTerrain.tsx');
  const catalog=read('src/domain/worldCatalog.ts');
  const app=read('src/FullAdventure.tsx');
  assert.match(catalog,/id: 'preschool', title: '就学前'/);
  assert.match(source,/import \{ PreschoolPixelTerrain, ToyPixelTerrain \}/);
  assert.match(source,/testID=\{grade.id==='preschool'\?'preschool-plush-pixel-v2':grade.id==='e1'\?'toy-island-pixel-v1':'pixel-island-'\+grade.id\}/);
  assert.match(source,/grade.id==='preschool'/);
  assert.match(source,/<PreschoolPixelTerrain width=\{width\} height=\{height\}/);
  assert.match(art,/preschool-plush-pixel-v2/);
  for (const species of ['bear','bunny','panda','elephant','dog','cat','lion','penguin','lamb','fox','koala','chick','giraffe']) {
    assert.match(art,new RegExp('\\b'+species+'\\b'));
  }
  assert.match(source,/checkpointsFor\(grade\)\.map/);
  assert.match(source,/onPress=\{\(\)=>onStart\(stage\)\}/);
  assert.match(app,/import VersionNotice from '\.\/components\/VersionNotice'/);
  assert.match(app,/!round && screen !== 'lesson'.*<VersionNotice\/>/);
});

test('The public sample release manifest and verifier enforce the themed map',()=>{
  const manifest=read('scripts/export-ui-preview.mjs');
  const verifier=read('scripts/verify-web-release.mjs');
  const notice=read('src/components/VersionNotice.web.tsx');
  assert.match(manifest,/preschoolPlushPixelV2:true/);
  assert.match(verifier,/version\.preschoolPlushPixelV2 === true/);
  assert.match(verifier,/preschool-plush-pixel-v2/);
  assert.match(notice,/EXPO_PUBLIC_KAZU_UI_PREVIEW_SHA \|\| BUILD_VERSION/);
  assert.match(notice,/sessionStorage/);
  assert.match(notice,/location\.replace/);
});

test('Each island map has exactly three section banners, one per stage area',()=>{
  const ui=read('src/components/WorldScenes780.tsx');
  const art=read('src/components/PreschoolPixelTerrain.tsx');
  assert.match(ui,/\{row:0,title:stageLabels\.normal,count:50,kind:'normal'\}/);
  assert.match(ui,/\{row:10,title:stageLabels\.extra,count:10,kind:'extra'\}/);
  assert.match(ui,/\{row:12,title:stageLabels\.secret,count:5,kind:'secret'\}/);
  assert.match(ui,/testID=\{'island-area-'\+area\.kind\}/);
  assert.doesNotMatch(ui,/Array\.from\(\{length:13\},\(_,row\)=>\{\s*const y=geometry\.positions/);
  assert.match(ui,/row:base\.kind==='normal'\?0:base\.kind==='extra'\?counts\.normal\/5:counts\.main\/5/);
  assert.match(art,/row<10\s*\? \(row%2===0/);
  assert.match(art,/row<12\s*\? \(row%2===0/);
  assert.match(art,/\[stageCounts\(grade\)\.normal,stageCounts\(grade\)\.main\]\.map/);
  assert.match(ui,/checkpointsFor\(grade\)\.map/);
});

test('All 65 preschool stages have their own title and tap-to-read learning goal',()=>{
  const ui=read('src/components/WorldScenes780.tsx');
  const names=read('src/domain/preschoolStageMapInfo.ts');
  const domain=read('src/domain/islandCurriculumView.ts');
  const catalog=read('src/domain/worldCatalog.ts');
  assert.match(ui,/standardPixelMap && grade.stages.map/);
  assert.match(ui,/sharedIslandStageMapInfo\(grade,stage\)/);
  assert.match(ui,/grade.id==='e1'\?'toy-stage-topic-':'island-stage-topic-'/);
  assert.match(ui,/numberOfLines=\{compactStageMap\?3:2\}/);
  assert.match(ui,/grade.id==='e1'\?'toy-stage-info-card':'island-stage-info-card-'/);
  assert.match(ui,/onPress=\{\(\)=>onStart\(stage\)\}/);
  assert.match(ui,/onPress=\{\(\)=>onStart\(detailStage\)\}/);
  assert.match(domain,/export function stageCategoryName/);
  assert.match(catalog,/id: 'preschool', title: '就学前'/);
  const ids=[...names.matchAll(/id: '(preschool\.(?:n|x|s)\d{2})'/g)].map(m=>m[1]);
  assert.equal(ids.length,65);
  assert.equal(new Set(ids).size,65);
  const titles=[...names.matchAll(/title: "([^"]+)"/g)].map(m=>m[1]);
  assert.equal(titles.length,65);
  assert.equal(new Set(titles).size,65);
});
test('Preschool terrain uses stable organic scatter instead of repeated per-row plush templates',()=>{
  const art=read('src/components/PreschoolPixelTerrain.tsx');
  const plan=read('src/domain/preschoolDecorLayout.ts');
  const map=read('src/components/WorldScenes780.tsx');
  assert.match(art,/preschoolDecorationLayout\(width,height,positions\)/);
  assert.match(art,/decorations.map\(\(item,i\)=>/);
  assert.match(art,/item.kind==='flower'&&i%3===0\?null:theme==='toys'/);
  assert.match(art,/key=\{'legacy-ground-'\+i\}/);
  assert.match(art,/<ToyBlocks key=\{'toy-blocks-'\+i\}/);
  assert.match(art,/<Flower key=\{'flower-'\+i\}/);
  assert.doesNotMatch(art,/compactScatter|desktopScatter|checkpoint-clearing-plush-/);
  assert.match(plan,/PRESCHOOL_PLUSH_ANIMALS=/);
  assert.match(plan,/preschoolMapExclusionZones/);
  assert.match(plan,/preschoolDecorationBounds/);
  assert.match(plan,/shuffled\(PRESCHOOL_PLUSH_ANIMALS,rand\)/);
  assert.match(map,/standardPixelMap\?PRESCHOOL_MAP_TITLE_INSET:0,standardPixelMap/);
  assert.match(map,/const nextPoint=geometry.positions\[checkpoint.after.order\+1\]/);
});
test('The in-map preschool title is visible above plush mascots and the first area',()=>{
  const ui=read('src/components/WorldScenes780.tsx');
  const terrain=read('src/components/PreschoolPixelTerrain.tsx');
  assert.match(ui,/standardPixelMap\?PRESCHOOL_MAP_TITLE_INSET:0/);
  assert.match(ui,/testID="preschool-map-top-title"/);
  assert.match(ui,/<Text style=\{styles\.preschoolMapTopGrade\}>就学前<\/Text>/);
  assert.match(ui,/<Text style=\{\[styles\.preschoolMapTopName,compactStageMap&&styles\.preschoolMapTopNameCompact\]\}>ぬいぐるみの町<\/Text>/);
  assert.match(ui,/<PreschoolPawStamp compact=\{compactStageMap\}\/>/);
  assert.match(ui,/<PreschoolPawStamp flipped compact=\{compactStageMap\}\/>/);
  assert.match(ui,/preschoolMapTopTitle:\{position:'absolute',top:18,left:40,right:40,height:58/);
  assert.match(terrain,/preschoolDecorationLayout\(width,height,positions\)/);
  assert.match(read('src/domain/preschoolDecorLayout.ts'),/PRESCHOOL_DECOR_TOP_INSET=PRESCHOOL_MAP_TITLE_INSET/);
});
