import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {stagingText,verifyProduction,immutableInventory,coordinates} from '../scripts/release-environment.mjs';
test('environment rewrite is simultaneous and keeps game content',()=>{
 for(const [a,b] of coordinates)assert.equal(stagingText(a),b);
 assert.equal(stagingText('問題 1 + 2 = 3'),'問題 1 + 2 = 3');
});
test('production rejects staging settings and private source; question bytes tracked',()=>{
 const root=mkdtempSync(join(tmpdir(),'kazu-release-'));
 try{
 writeFileSync(join(root,'version.json'),JSON.stringify({version:'a'.repeat(40),releaseVersion:'0.1.5',profile:'ui-preview'}));
 writeFileSync(join(root,'index.html'),'https://game.kazu-no-tobira.com');
 mkdirSync(join(root,'question-banks'));writeFileSync(join(root,'question-banks','a.json'),'{}');
 verifyProduction(root);
 const before=immutableInventory(root);writeFileSync(join(root,'question-banks','a.json'),'{"changed":true}');
 assert.notDeepEqual(immutableInventory(root),before);
 writeFileSync(join(root,'index.html'),'https://test-game.kazu-no-tobira.com');assert.throws(()=>verifyProduction(root),/rejected/);
 writeFileSync(join(root,'index.html'),'ok');mkdirSync(join(root,'scripts'));writeFileSync(join(root,'scripts','x.mjs'),'ok');assert.throws(()=>verifyProduction(root),/rejected/);
 }finally{rmSync(root,{recursive:true,force:true});}
});
