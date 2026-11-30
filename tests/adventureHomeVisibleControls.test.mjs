import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = readFileSync(new URL('../src/components/AdventureHome.tsx', import.meta.url), 'utf8');

test('desktop illustration remains full frame without cropping or letterboxing', () => {
  assert.match(source, /illustrationFrame:\s*\{[\s\S]*?aspectRatio:\s*1448\s*\/\s*1086/);
  assert.match(source, /illustration:\s*\{\s*width:\s*'100%',\s*height:\s*'100%'/);
  assert.match(source, /<Image source=\{EULER_HOME_ART\} resizeMode="stretch"/);
  assert.doesNotMatch(source, /resizeMode="contain"/);
});

test('desktop retains all six image hotspots; portrait controls are separate', () => {
  const sixStyles = ['Resume', 'Intro', 'Players', 'Titles', 'Settings', 'Share'];
  for (const name of sixStyles) {
    assert.match(source, new RegExp('styles\\.art' + name + 'Hit'));
  }
  assert.equal((source.match(/accessibilityRole="button" accessibilityLabel="/g) || []).length >= 6, true);
  assert.doesNotMatch(source, /styles\.mobileControls|styles\.pixelFrame|styles\.mobileStart/);
  assert.doesNotMatch(source, /<View style=\{styles\.mobileRow\}>/);
});

test('hotspots match the actual art button positions and do not overlap', () => {
  const expected = {
    Resume: [0.5, 0.762], Intro: [0.5, 0.833],
    Players: [0.32, 0.925], Titles: [0.68, 0.925],
    Settings: [0.05, 0.93], Share: [0.95, 0.93],
  };
  const positions = Object.entries(expected).map(([name, point]) => {
    const rx = new RegExp('art' + name + "Hit:\\s*\\{ left: '([\\d.]+)%', top: '([\\d.]+)%', width: '([\\d.]+)%', height: '([\\d.]+)%' \\}");
    const m = source.match(rx);
    assert.ok(m, 'missing rectangle for ' + name);
    const [, left, top, width, height] = m.map(Number);
    const rect = { name, left: left / 100, top: top / 100, width: width / 100, height: height / 100 };
    assert.ok(rect.left > 0 && rect.top > 0 && rect.left + rect.width < 1 && rect.top + rect.height < 1);
    const [cx, cy] = point;
    assert.ok(cx >= rect.left && cx <= rect.left + rect.width, name + ' x center inaccurate');
    assert.ok(cy >= rect.top && cy <= rect.top + rect.height, name + ' y center inaccurate');
    return rect;
  });
  for (let i = 0; i < positions.length; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      const a = positions[i], b = positions[j];
      const overlaps = a.left < b.left + b.width && b.left < a.left + a.width
        && a.top < b.top + b.height && b.top < a.top + a.height;
      assert.equal(overlaps, false, a.name + ' and ' + b.name + ' overlap');
    }
  }
});

test('each image hotspot has the correct action and preview settings remain usable', () => {
  assert.match(source, /disabled=\{loading\} onPress=\{onStart\}/);
  assert.match(source, /onPress=\{\(\) => togglePanel\('intro'\)\}/);
  assert.match(source, /onPress=\{\(\) => togglePanel\('players'\)\}/);
  assert.match(source, /onPress=\{onTitles \?\? onStart\}/);
  assert.match(source, /onPress=\{\(\) => togglePanel\('settings'\)\}/);
  assert.match(source, /onPress=\{shareHome\}/);
  assert.match(source, /activePanel === 'settings'/);
  assert.doesNotMatch(source, /activePanel === 'settings' && !preview/);
  assert.match(source, /onPress=\{closePanel\}/);
});

const adventure = readFileSync(new URL('../src/FullAdventure.tsx', import.meta.url), 'utf8');
test('narrow home retains the embedded title art and the same six accessible hotspots', () => {
  assert.match(adventure, /compactHome = viewport <= 600 && screen === 'home' && !round/);
  assert.match(adventure, /<AdventureHome compact=\{compactHome\}/);
  assert.match(source, /<View style=\{styles.illustrationFrame\} onLayout=/);
  assert.match(source,/from=\{\{x:9,y:772,w:1430,h:100\}\}/);
  assert.match(source,/from=\{\{x:0,y:872,w:1448,h:81\}\}/);
  assert.doesNotMatch(source,/styles\.portraitMenu/);
  assert.match(source, /portraitOverlay: \{ top:8, bottom:8/);
  assert.match(adventure, /portraitHomeShell: \{ flexGrow:1/);
  assert.match(adventure, /portraitHomeScroll: \{ padding: 6, paddingBottom: 6/);
  assert.match(adventure, /compactHome \? styles.portraitVersion : styles.hintNote/);
});

test('title offers login and registration before the art without changing the six original controls',()=>{
 assert.match(source,/accountEnabled && !signedIn && <View style=\{styles.accountBar\}/);
 assert.match(source,/accessibilityLabel="ログイン" onPress=\{\(\)=>openAccount\(\)\}/);
 assert.match(source,/accessibilityLabel="新規ユーザー登録" onPress=\{\(\)=>openAccount\(true\)\}/);
 assert.match(source,/window.location.assign\('\/account\/'\+\(register\?'\?register=1':''\)\)/);
});

test('main painted buttons are normalized in place and use matching hit rectangles',()=>{
 const resume=source.match(/artResumeHit: \{ left: '([^']+)', top: '[^']+', width: '([^']+)', height: '([^']+)'/);
 const intro=source.match(/artIntroHit: \{ left: '([^']+)', top: '[^']+', width: '([^']+)', height: '([^']+)'/);
 assert.ok(resume&&intro);
 assert.deepEqual(resume.slice(1),intro.slice(1));
 assert.match(source,/to=\{\{x:0,y:772,w:1448,h:90\}\}/);
 assert.match(source,/to=\{\{x:0,y:862,w:1448,h:91\}\}/);
 assert.match(source,/const OFFICIAL_WEBSITE_URL = 'https:\/\/kazu-no-tobira\.com\/'/);
});

test('all four labels use one Japanese font with equal main sizes and no image stretching',()=>{
  assert.match(source,/artMainLabel:\{fontFamily:titleFont/);
  assert.equal((source.match(/fontSize:mainFontSize,lineHeight:mainFontSize\*1\.2/g)||[]).length,2);
  assert.equal((source.match(/fontSize:pairFontSize,lineHeight:pairFontSize\*1\.15/g)||[]).length,2);
  assert.equal((source.match(/fontSize:subFontSize,lineHeight:subFontSize\*1\.2/g)||[]).length,2);
  assert.match(source,/artPairLabel:\{position:'absolute',left:'28%',right:'10%',top:0,bottom:0/);
});

test('lower title buttons retain original artwork with smaller matching frames and centered text',()=>{
  assert.match(source,/sourceX:\[198,220,710,724\],targetX:\[198,236,694,724\]/);
  assert.match(source,/sourceX:\[724,737,1226,1248\],targetX:\[724,753,1210,1248\]/);
  assert.match(source,/targetY=\[950,960,1043,1055\]/);
  assert.match(source,/lowerFramePatches\.map/);
  const left=source.match(/artPlayersHit: \{ left: '[^']+', top: '([^']+)', width: '([^']+)', height: '([^']+)'/);
  const right=source.match(/artTitlesHit: \{ left: '[^']+', top: '([^']+)', width: '([^']+)', height: '([^']+)'/);
  assert.ok(left&&right);
  assert.deepEqual(left.slice(1),right.slice(1));
  assert.match(source,/pairFontSize=Math.max\(9,artWidth\*30\/1448\)/);
  assert.match(source,/subFontSize=Math.max\(7,artWidth\*20\/1448\)/);
});
