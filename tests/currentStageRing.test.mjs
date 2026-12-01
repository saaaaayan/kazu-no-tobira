import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const ui=readFileSync(new URL('../src/components/WorldScenes780.tsx',import.meta.url),'utf8');
test('current stage ring belongs to the same pin, centered for every pin size',()=>{
 assert.match(ui,/positions=\{geometry.positions\} grade=\{grade\} next=\{-1\}/);
 assert.match(ui,/\{current&&<View pointerEvents="none" accessible=\{false\} testID=\{'current-stage-ring-'\+stage.id\}/);
 assert.match(ui,/width:marker\+10,height:marker\+10,left:'50%',top:'50%',transform:\[\{translateX:-\(marker\+10\)\/2\},\{translateY:-\(marker\+10\)\/2\}\]/);
 assert.match(ui,/currentStageRing:\{position:'absolute',borderRadius:50,borderColor:'#ce4036',borderWidth:2\}/);
 assert.match(ui,/\{width:marker,height:marker,left:position.x-marker\/2,top:position.y-marker\/2\}/);
});
