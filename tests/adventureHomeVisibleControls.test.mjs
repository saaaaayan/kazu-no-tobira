import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const source = readFileSync(new URL('../src/components/AdventureHome.tsx', import.meta.url), 'utf8');
const adventure = readFileSync(new URL('../src/FullAdventure.tsx', import.meta.url), 'utf8');

test('title uses the original illustration without scaling distortion and crops only the baked menu',()=>{
  assert.match(source,/const EULER_HOME_ART = require\('\.\.\/\.\.\/assets\/euler-math-title\.png'\)/);
  assert.match(source,/portraitArtCrop: \{[^\n]*aspectRatio:1448\/\(1086\*\.72\)/);
  assert.match(source,/portraitArt: \{[^\n]*height:`\$\{100\/\.72\}%`/);
  assert.match(source,/<Image source=\{EULER_HOME_ART\} resizeMode="stretch"/);
  assert.doesNotMatch(source,/styles\.art(?:Resume|Intro|Players|Titles|Settings|Share)Hit/);
});
test('both viewports share the same six real controls with equal heights and widths within each row',()=>{
  const menu=source.split('testID={compact?"portrait-home-menu":"desktop-home-menu"}')[1].split('{(activePanel')[0];
  assert.equal((menu.match(/accessibilityRole="button"/g)||[]).length,6);
  assert.equal((menu.match(/styles\.portraitButton,!compact&&styles\.desktopButton/g)||[]).length,6);
  assert.match(source,/portraitButton: \{ minHeight:54/);
  assert.match(source,/desktopButton: \{minHeight:60\}/);
  assert.doesNotMatch(source,/portraitPrimary: \{[^}]*minHeight/);
  assert.match(source,/portraitHalf: \{ flex:1 \}/);
  assert.match(source,/portraitPair: \{ flexDirection:'row', gap:6 \}/);
  assert.match(source,/disabled=\{loading\}[^\n]*onPress=\{onStart\}/);
  assert.match(source,/onPress=\{\(\)=>togglePanel\('intro'\)\}/);
  assert.match(source,/onPress=\{\(\)=>togglePanel\('players'\)\}/);
  assert.match(source,/onPress=\{onTitles \?\? onStart\}/);
  assert.match(source,/onPress=\{\(\)=>togglePanel\('settings'\)\}/);
  assert.match(source,/onPress=\{shareHome\}/);
  assert.match(source,/onPress=\{closePanel\}/);
  assert.doesNotMatch(source,/activePanel === 'settings' && !preview/);
});
test('narrow home and wide home preserve accessible layout',()=>{
  assert.match(adventure,/compactHome = viewport <= 600 && screen === 'home' && !round/);
  assert.match(adventure,/<AdventureHome compact=\{compactHome\}/);
  assert.match(source,/portraitOverlay: \{ top:8, bottom:8/);
  assert.match(adventure,/portraitHomeShell: \{ flexGrow:1/);
  assert.match(adventure,/portraitHomeScroll: \{ padding: 6, paddingBottom: 6/);
  assert.match(adventure,/compactHome \? styles.portraitVersion : styles.hintNote/);
});
test('title offers login and registration before the art',()=>{
 assert.match(source,/accountEnabled && !signedIn && <View style=\{styles.accountBar\}/);
 assert.match(source,/accessibilityLabel="ログイン" onPress=\{\(\)=>openAccount\(\)\}/);
 assert.match(source,/accessibilityLabel="新規ユーザー登録" onPress=\{\(\)=>openAccount\(true\)\}/);
 assert.match(source,/window.location.assign\('\/account\/'\+\(register\?'\?register=1':''\)\)/);
});
test('official website link uses the custom domain',()=>{
 assert.match(source,/const OFFICIAL_WEBSITE_URL = 'https:\/\/kazu-no-tobira\.com\/'/);
 assert.match(source,/window.open\(OFFICIAL_WEBSITE_URL/);
 assert.match(source,/\{OFFICIAL_WEBSITE_URL\}/);
});
