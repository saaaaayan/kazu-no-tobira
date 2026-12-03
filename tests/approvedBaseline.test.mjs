import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {blobHash,verifyFiles,verifyTransition,countOutsideMaskChanges} from '../scripts/verify-approved-baseline.mjs';
test('approved baseline matches checked-in files',()=>{
 const m=JSON.parse(readFileSync(new URL('../docs/approved-baseline.json',import.meta.url),'utf8'));
 assert.deepEqual(verifyFiles(m,p=>readFileSync(new URL('../'+p,import.meta.url))),[]);
 assert.equal(m.characterReferences.files.filter(f=>/\/(euler|gauss|pythagoras|euclid|fermat|newton|fibonacci|riemann)\.webp$/.test(f.path)).length,8);
});
test('unauthorized change, deletion, reference swap and silent reapproval fail',()=>{
 const a=Buffer.from('a'),b=Buffer.from('b');
 const old={schema:1,files:[{path:'map',blob:blobHash(a)}],characterReferences:{commit:'a'},approvalHistory:[]};
 const next={...old,files:[{path:'map',blob:blobHash(b)}]};
 assert.equal(verifyFiles(old,()=>b).length,1);
 assert.equal(verifyFiles(old,()=>{throw Error()}).length,1);
 assert.equal(verifyTransition(old,next).length,1);
 assert.equal(verifyTransition(old,{...old,files:[]}).length,1);
 assert.equal(verifyTransition(old,{...old,characterReferences:{commit:'b'}}).length,1);
 assert.deepEqual(verifyTransition(old,{...next,approvalHistory:[{userInstruction:'User approved this specific edit',approvalReference:'test fixture',changes:[{path:'map',from:blobHash(a),to:blobHash(b)}]}]}),[]);
});
test('image edits cannot change a single pixel outside allowed area',()=>{
 const a=new Uint8Array(16),b=new Uint8Array(16),mask=Uint8Array.of(0,1,0,0);
 b[4]=255;assert.equal(countOutsideMaskChanges(a,b,mask,2,2),0);
 b[12]=255;assert.equal(countOutsideMaskChanges(a,b,mask,2,2),1);
 assert.throws(()=>countOutsideMaskChanges(a,b,mask,3,2));
});
