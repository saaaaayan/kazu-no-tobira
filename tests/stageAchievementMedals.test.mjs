import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stageMapPalette} from '../src/domain/stageMapState.ts';
const s=readFileSync(new URL('../src/components/WorldScenes780.tsx',import.meta.url),'utf8');
test('achievements use larger high contrast vector badges at the original corner',()=>{
 assert.match(s,/achievementBadge:\{width:27,height:27,zIndex:2\}/);
 assert.match(s,/pinStar:\{position:'absolute',top:-11,right:-4\}/);
 assert.match(s,/pinCheck:\{position:'absolute',top:-9,right:-4\}/);
 assert.match(s,/fill=\{perfect\?'#805214':'#214e86'\} stroke="#fffdf2" strokeWidth=\{2\}/);
 assert.match(s,/stroke="#ffffff" strokeWidth=\{4\}/);
 assert.match(s,/fill="#ffdf65"/);
 assert.match(s,/\{cleared&&<StageAchievementBadge perfect=\{perfect\}\/>\}/);
});
test('only a perfect stage gets a gold medallion, beneath its existing stage number',()=>{
 assert.match(s,/\{perfect&&<PerfectMedal stageId=\{stage.id\}\/>\}\s*<Text style=\{\[styles.stageNumber/);
 assert.match(s,/<LinearGradient id=\{gradientId\}/);
 assert.match(s,/r=\{25.5\} fill="none" stroke="#fff5bf"/);
 assert.match(s,/r=\{21.8\} fill="#fff0ab"/);
 assert.equal(stageMapPalette.perfect.borderColor,'#9e681c');
 assert.match(s,/currentStageRing:\{position:'absolute',borderRadius:50,borderColor:'#ce4036'/);
});
