import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../src/FullAdventure.tsx',import.meta.url),'utf8');
const map=readFileSync(new URL('../src/components/WorldScenes780.tsx',import.meta.url),'utf8');

test('both maps and questions hide bulky trial/version/navigation chrome, with compact release disclosure retained',()=>{
  assert.match(app,/const preschoolMapFirst = !round && screen === 'island' && grade.id === 'preschool'/);
  assert.match(app,/const preschoolChildView = preschoolMapFirst \|\| Boolean\(\(!review \|\| review\.asPlayed\) && round\?\.stage\.gradeId === 'preschool'\)/);
  assert.match(app,/!worldMapFirst && !standardIslandMapFirst && <VersionNotice\/>/);
  assert.match(app,/const worldMapFirst = !round && screen === 'world'/);
  assert.match(app,/const standardIslandChildView = worldMapFirst \|\|/);
  assert.match(app,/uiPreview && !standardIslandChildView && <View style=\{\[styles.playPanel,compactHome && styles.portraitPreview\]\} testID="kazu-sample-only-preview"/);
  assert.match(app,/__DEV__ && !review && !standardIslandChildView && <View style=\{styles.navigation\}/);
  assert.match(app,/\) : !standardIslandChildView \? \(\s*<View style=\{styles.navigation\}>/);
  assert.match(app,/contentContainerStyle=\{\[styles.scroll,standardIslandMapFirst&&styles.preschoolScroll,screen==='world' && !round && styles.worldMapScroll,compactHome && styles.portraitHomeScroll,compactQuestion && styles.questionScroll,phoneFit && styles.phoneScroll\]\}/);
  assert.match(app,/worldMapScroll: \{ paddingTop: 0, paddingHorizontal: 0 \}/);
  assert.match(app,/shell: \{ width: '100%', maxWidth: 1030/);
  assert.match(app,/worldMapSlightlyWider: \{ maxWidth: 1120 \}/);
  assert.match(app,/screen==='world' && !round && styles.worldMapSlightlyWider/);
  assert.doesNotMatch(app,/worldMapShell: \{ alignSelf: 'flex-start' \}/);
  assert.match(app,/style=\{\[styles.shell,standardIslandMapFirst&&styles.preschoolShell,round && !round.complete && styles.playShell,screen==='world' && !round && styles.worldMapSlightlyWider,compactHome && styles.portraitHomeShell,phoneFit && styles.phoneShell\]\}/);
  assert.match(map,/atlas:\{[^\n]*borderWidth:0,marginTop:-13\}/);
  assert.match(app,/style=\{\[styles.shell,standardIslandMapFirst&&styles.preschoolShell/);
  assert.match(app,/試作版の回答記録は保存されません/);
  assert.match(app,/screen === 'world' &&\s*<WorldMap780/);
  assert.match(app,/screen === 'island' &&\s*<IslandStageMap/);
});

test('preschool island displays its back link, one short hint, and the stage map without redundant title cards',()=>{
  assert.match(map,/style=\{\[styles.screen,standardPixelMap&&styles.preschoolScreen\]\}/);
  assert.match(map,/standardPixelMap\?'‹ せかいちずへ もどる':'‹ 世界地図に もどる'/);
  assert.match(map,/\{!standardPixelMap && <View style=\{styles.islandBanner\}>/);
  assert.match(map,/\{!standardPixelMap && <View style=\{styles.mapHeading\}>/);
  assert.match(map,/testID=\{grade.id==='preschool'\?'preschool-map-quick-hint':'toy-map-quick-hint'\}/);
  assert.match(map,/ステージを えらんでね/);
  assert.match(map,/onPress=\{onHome\}[\s\S]*?トップへ もどる/);
  assert.match(app,/onHome=\{\(\)=>\{resetAnswer\(\);setLearning\(undefined\);setScreen\('home'\);\}\}/);
  const island=map.slice(map.indexOf('export function IslandStageMap('));
  assert.ok(island.indexOf('preschool-map-quick-hint') < island.indexOf('<View style={[styles.ocean,'));
  assert.match(map,/testID="preschool-map-top-title"/);
  assert.match(map,/onPress=\{\(\)=>onStart\(stage\)\}/);
  assert.match(map,/\{standardPixelMap && supplementalPanels\}/);
});

test('world map has a compact direct home action and no redundant title, counters or development cards above the artwork',()=>{
 const world=map.slice(map.indexOf('export function WorldMap780('),map.indexOf('function IslandTerrain('));
 const nav=world.indexOf('testID="world-map-navigation"'),atlas=world.indexOf('<View style={[styles.atlas');
 assert.ok(nav>=0&&atlas>nav);
 assert.match(world.slice(nav,atlas),/onPress=\{onHome\}[\s\S]*?トップへ もどる/);
 assert.match(world.slice(nav,atlas),/しまを えらんでね/);
 assert.doesNotMatch(world,/styles\.worldBanner|styles\.stats|数のトビラ 世界地図|780 クリア/);
 assert.doesNotMatch(world,/setZoomed|拡大して見る/);
 assert.match(world,/<WorldMapViewport zoomed=\{false\}/);
 assert.match(world,/const imageWidth=measuredWidth;/);
 assert.match(world,/ProgressiveWorldMapArt/);
 assert.match(world,/mapKey=\{map.key\}/);
 assert.doesNotMatch(world,/portraitWorldMapPath\(index,imageWidth,imageHeight\)|portraitMapSign/);
 assert.doesNotMatch(world,/approved-world-list-toggle/);
 assert.match(app,/<WorldMap780[^\n]*onHome=/);
 const mapIndex=app.indexOf('<WorldMap780');
 assert.ok(app.indexOf('label="まなびの広場"')>mapIndex);
 assert.ok(app.indexOf('testID="world-map-release-footer"')>mapIndex);
 assert.match(app,/worldMapFirst && uiPreview && <View[^>]*testID="world-map-release-footer"/);
});
