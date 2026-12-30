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
 assert.deepEqual(Object.keys(before),['question-banks/a.json']);
 writeFileSync(join(root,'index.html'),'https://test-game.kazu-no-tobira.com');assert.throws(()=>verifyProduction(root),/rejected/);
 writeFileSync(join(root,'index.html'),'ok');mkdirSync(join(root,'scripts'));writeFileSync(join(root,'scripts','x.mjs'),'ok');assert.throws(()=>verifyProduction(root),/rejected/);
 }finally{rmSync(root,{recursive:true,force:true});}
});

// Run on Windows too: these rules must not depend on the platform path separator.
test('production rejects private folders at any depth and scans Pages control files',()=>{
 const root=mkdtempSync(join(tmpdir(),'kazu-paths-'));
 try{
  writeFileSync(join(root,'version.json'),JSON.stringify({version:'a'.repeat(40),releaseVersion:'0.1.6',profile:'ui-preview'}));
  for(const folder of ['.git','.github','scripts','tests','docs','staging-url-check','node_modules']){
   mkdirSync(join(root,'nested',folder),{recursive:true});writeFileSync(join(root,'nested',folder,'x.mjs'),'ok');
   assert.throws(()=>verifyProduction(root),error=>error.message.includes('nested/'+folder+'/x.mjs: private or staging file'),folder);
   rmSync(join(root,'nested'),{recursive:true});
  }
  for(const name of ['_headers','_redirects']){
   writeFileSync(join(root,name),coordinates[0][1]);
   assert.throws(()=>verifyProduction(root),error=>error.message.includes(name+': staging coordinate or marker'),name);
   rmSync(join(root,name));
  }
  verifyProduction(root);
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

function checkFixture(install){
 const observers=[];
 class Observer{constructor(cb){this.cb=cb;observers.push(this)}observe(target,options){this.target=target;this.options=options}disconnect(){this.target=null}}
 let current=null, clones=0, removed=0;
 const original={cloneNode(){clones++;return {hidden:false,removeAttribute(id){if(id!=='id')throw Error('id')},classList:{add(c){if(c!=='kazu-staging-dialog-banner')throw Error('class')}},remove(){removed++}}},remove(){removed++}};
 const body={querySelector(){return current}};
 const top={MutationObserver:Observer};top.self=top;top.top=top;
 install(top,{body,getElementById(){return original}});
 const d={open:true,style:{width:'100vw',height:'100dvh'},toggleAttribute(n,v){this.full=v},removeAttribute(){this.full=false},prepend(m){this.marker=m}};
 current=d;observers[1].cb();if(!d.full||d.marker.hidden||clones!==1)throw Error('full');
 d.style.width='min(520px, calc(100vw - 24px))';observers[0].cb();if(d.full||!d.marker.hidden)throw Error('panel');
 d.style.width='100vw';observers[0].cb();if(!d.full||d.marker.hidden||clones!==1)throw Error('restore');
 current=null;observers[1].cb();if(d.full||removed!==1)throw Error('cleanup');
 install({self:{},top}, {getElementById(){return original}});if(removed!==2)throw Error('iframe');
}
test('staging marker stays visible in the native fullscreen account dialog, not compact panels or child frames',()=>{
 checkFixture((window,document)=>runInNewContext(stagingBannerScript,{window,document}));
 const build=readFileSync(new URL('../scripts/build-staging-pages.mjs',import.meta.url),'utf8');
 assert.ok(build.includes('dialog[data-kazu-staging-fullscreen]>iframe{height:calc(100% - 32px)!important}'));
 assert.ok(build.includes('.kazu-staging-dialog-banner[hidden]{display:none!important}'));
});
