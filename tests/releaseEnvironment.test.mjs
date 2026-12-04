import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {stagingBannerScript,stagingBannerAssets} from '../scripts/staging-banner.mjs';
import {mkdtempSync,writeFileSync,rmSync,mkdirSync,readFileSync} from 'node:fs';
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

// Execute the actual emitted browser script, rather than checking a CSS selector alone.
test('only the top-level document keeps the staging marker',()=>{
 const outer={};
 function render(self,top){
  let markers=1;
  runInNewContext(stagingBannerScript,{window:{self,top},document:{getElementById(id){assert.equal(id,'kazu-staging-banner');return {remove(){markers--;}};}}});
  return markers;
 }
 assert.equal(render(outer,outer),1);
 assert.equal(render({},outer),0);
 assert.equal(render(outer,outer)+render({},outer)+render({},outer),1);
 runInNewContext(stagingBannerScript,{window:{self:{},top:outer},document:{getElementById(){return null;}}});
});
test('staging marker script and stylesheet are cache-busted and production rejects the script',()=>{
 const a=stagingBannerAssets('0123abcd'),b=stagingBannerAssets('fedcba98');
 assert.notEqual(a.link,b.link);assert.notEqual(a.script,b.script);
 assert.match(a.link,/staging-environment\.css\?build=0123abcd/);
 assert.match(a.script,/staging-environment\.js\?build=0123abcd/);
 const build=readFileSync(new URL('../scripts/build-staging-pages.mjs',import.meta.url),'utf8');
 assert.ok(build.includes('return tag+banner+bannerAssets.script;'));
 const root=mkdtempSync(join(tmpdir(),'kazu-marker-'));
 try{
  writeFileSync(join(root,'version.json'),JSON.stringify({version:'a'.repeat(40),releaseVersion:'0.1.6',profile:'ui-preview'}));
  writeFileSync(join(root,'staging-environment.js'),stagingBannerScript);
  assert.throws(()=>verifyProduction(root),/rejected/);
 }finally{rmSync(root,{recursive:true,force:true});}
});
