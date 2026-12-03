import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {titleMenuLayout as g,titleMenuLabel as labels,titleMenuArtTop,titleMenuArtHeight,portraitTitleAspectRatio,isPortraitTitleLayout} from '../src/domain/titleMenuLayout.ts';
import {decodeTitlePng,alignTitleMenu,encodeTitlePng} from '../scripts/materialize-title-menu.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const source=read('src/components/AdventureHome.tsx'),adventure=read('src/FullAdventure.tsx');
test('title grid has exact shared edges, equal heights and equal horizontal/vertical gaps',()=>{
  const {resume:a,intro:b,players:c,titles:d}=g;
  assert.equal(a.x,b.x);assert.equal(a.x,c.x);
  assert.equal(a.x+a.w,b.x+b.w);assert.equal(a.x+a.w,d.x+d.w);
  assert.equal(c.w,d.w);assert.equal(c.y,d.y);
  assert.equal(new Set(Object.values(g).map(r=>r.h)).size,1);
  const gap=b.y-a.y-a.h;
  assert.equal(gap,14);assert.equal(c.y-b.y-b.h,gap);assert.equal(d.x-c.x-c.w,gap);
  assert.equal(a.x+a.w/2,724);assert.equal((c.x+c.w+d.x)/2,724);
  assert.ok(labels.iconColumn+labels.gap+labels.textColumn<c.w);
  assert.ok(titleMenuArtTop<=a.y&&d.y+d.h<=titleMenuArtTop+titleMenuArtHeight);
});
test('approved artwork is untouched and generated overlay uses exact common grid',()=>{
  const original=decodeTitlePng(readFileSync(new URL('../assets/euler-math-title.png',import.meta.url)));
  const result=alignTitleMenu(original);
  assert.equal(result.length,1448*titleMenuArtHeight*3);
  // The side controls and all scenery outside the edited central frames remain byte-identical.
  for(let y=0;y<titleMenuArtHeight;y++)for(const x of [0,20,65,110,1300,1380,1447]){
    const a=(y*1448+x)*3,b=((y+titleMenuArtTop)*1448+x)*3;
    assert.deepEqual(result.subarray(a,a+3),original.pixels.subarray(b,b+3));
  }
  const image=encodeTitlePng(1448,titleMenuArtHeight,result);
  assert.equal(image.readUInt32BE(16),1448);assert.equal(image.readUInt32BE(20),titleMenuArtHeight);
  assert.match(source,/const EULER_HOME_ART = require\('\.\.\/\.\.\/assets\/euler-math-title\.png'\)/);
  assert.match(source,/title-menu-aligned\.generated\.js/);
  assert.match(source,/style=\{styles.alignedMenu\}/);
  assert.match(source,/aspectRatio:\s*1448\s*\/\s*1086/);
  assert.doesNotMatch(source,/lowerFramePatches|ArtPatch/);
});
test('all real controls remain accessible and use the same grid as their artwork',()=>{
 for(const [name,key] of [['Resume','resume'],['Intro','intro'],['Players','players'],['Titles','titles']])assert.match(source,new RegExp('art'+name+'Hit: artRect\\(titleMenuLayout\\.'+key+'\\)'));
 for(const name of ['Settings','Share'])assert.match(source,new RegExp('styles\\.art'+name+'Hit'));
 assert.match(source,/disabled=\{loading\} onPress=\{onStart\}/);
 assert.match(source,/onPress=\{\(\) => togglePanel\('intro'\)\}/);
 assert.match(source,/onPress=\{selectPlayers\}/);
 assert.match(source,/togglePanel\('players'\)/);
 assert.match(source,/onPress=\{onTitles \?\? onStart\}/);
 assert.match(source,/onPress=\{\(\) => togglePanel\('settings'\)\}/);
 assert.match(source,/onPress=\{shareHome\}/);
 assert.match(source,/onPress=\{closePanel\}/);
 assert.match(source,/accessibilityLabel="ログイン" onPress=\{\(\)=>openAccount\(\)\}/);
 assert.match(source,/accessibilityLabel="新規ユーザー登録" onPress=\{\(\)=>openAccount\(true\)\}/);
 assert.match(source,/const OFFICIAL_WEBSITE_URL = 'https:\/\/kazu-no-tobira\.com\/'/);
});
test('one live typeface and matched group placement on every screen size',()=>{
 assert.match(source,/artMainLabel:\{fontFamily:titleFont/);
 assert.equal((source.match(/fontSize:mainFontSize,lineHeight:mainFontSize\*1\.2/g)||[]).length,2);
 assert.equal((source.match(/fontSize:pairFontSize,lineHeight:pairFontSize\*1\.15/g)||[]).length,2);
 assert.equal((source.match(/fontSize:subFontSize,lineHeight:subFontSize\*1\.2/g)||[]).length,2);
 assert.match(source,/artPairLabel:\{position:'absolute',top:0,bottom:0,alignItems:'center',justifyContent:'center'\}/);
 assert.match(source,/const menuScale=artWidth\/1448/);
 assert.match(adventure,/compactHome = isPortraitTitleLayout\(viewport,viewportHeight\) && screen === 'home' && !round/);
 assert.match(adventure,/<AdventureHome compact=\{compactHome\}/);
 assert.match(source,/portraitOverlay: \{ top:8, bottom:8/);
 assert.match(adventure,/portraitHomeShell: \{ flexGrow:1/);
 assert.match(adventure,/portraitHomeScroll: \{ padding: 6, paddingBottom: 6/);
 assert.match(adventure,/compactHome \? styles.portraitVersion : styles.hintNote/);
});

test('portrait title separates the undistorted artwork from touch-sized state-aware controls',()=>{
 const start=source.indexOf('{compact ? <>'),end=source.indexOf('</> : <View style={styles.illustrationFrame}',start);
 assert.ok(start>=0&&end>start);
 const mobile=source.slice(start,end);
 assert.match(mobile,/testID="portrait-title-art"/);
 assert.match(mobile,/testID="portrait-title-menu"/);
 assert.match(mobile,/source=\{EULER_PORTRAIT_ART\} resizeMode="contain"/);
 assert.match(source,/portraitArtwork:\{width:'100%',aspectRatio:portraitTitleAspectRatio,flexShrink:0/);
 assert.doesNotMatch(mobile,/portraitScale|resizeMode="stretch"/);
 assert.match(mobile,/<PortraitButtonFrame gold\/>/);
 assert.match(mobile,/playerPending \? .*だれが あそぶ？[\s\S]*?signedIn \? <>/);
 assert.match(mobile,/testID="portrait-adventure"[\s\S]*?onPress=\{onStart\}/);
 assert.match(mobile,/testID="portrait-first-play"[\s\S]*?onPress=\{beginFirstPlay\}/);
 assert.match(source,/setTrialPicker\(Boolean\(onTrialStart\)\)/);
 assert.match(source,/portraitAction:\{minHeight:56/);
 assert.match(source,/portraitUtility:\{flex:1,minHeight:44/);
 assert.match(adventure,/hasAdventureHistory=\{Boolean\(progress&&/);
});

test('portrait artwork and orientation adapt without horizontal cropping',()=>{
 const art=readFileSync(new URL('../assets/kazu-title-portrait-20261203.webp',import.meta.url));
 assert.equal(art.subarray(0,4).toString(),'RIFF');
 assert.equal(art.subarray(8,12).toString(),'WEBP');
 assert.equal(portraitTitleAspectRatio,941/835);
 for(const [w,h] of [[320,568],[375,667],[390,844],[412,915],[768,1024],[1024,1366]])assert.equal(isPortraitTitleLayout(w,h),true);
 for(const [w,h] of [[568,320],[844,390],[1024,768],[1366,768],[1920,1080]])assert.equal(isPortraitTitleLayout(w,h),false);
 assert.match(source,/portraitHero: \{ flexGrow:1, maxWidth:600/);
});
