import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {composeWorldMapPixels,tintWorldLabel} from '../src/domain/worldMapLayers.ts';
import {layeredWorldMapAssets,verifyResponsiveWorldMap} from '../scripts/responsive-world-map-assets.mjs';
test('approved layer files are exact and dimensions match',()=>{for(const spec of layeredWorldMapAssets)verifyResponsiveWorldMap(readFileSync(new URL('../public/'+spec.filename,import.meta.url)),spec);});
test('background never changes outside selected annotation IDs, routes need both endpoints',()=>{
 const source=new Uint8ClampedArray([230,190,130,255,230,190,130,255,230,190,130,255,230,190,130,255]);
 const base=new Uint8ClampedArray([10,20,30,255,10,20,30,255,10,20,30,255,10,20,30,255]);
 const index=new Uint8ClampedArray([0,0,0,255,1,1,1,255,2,2,2,255,17,17,17,255]);
 const available=Array(16).fill(false);assert.deepEqual(composeWorldMapPixels(base,source,index,available),base);
 available[0]=true;const first=composeWorldMapPixels(base,source,index,available);
 assert.deepEqual(first.slice(0,4),base.slice(0,4));assert.notDeepEqual(first.slice(4,8),base.slice(4,8));assert.deepEqual(first.slice(8),base.slice(8));
 available[1]=true;const both=composeWorldMapPixels(base,source,index,available);assert.deepEqual(both.slice(12),source.slice(12));assert.notDeepEqual(both.slice(4,8),both.slice(8,12));
 assert.deepEqual(tintWorldLabel(70,40,20,0),[70,40,20]);
});
