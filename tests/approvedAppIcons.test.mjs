import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { approvedAppIconAssets, installAdminAppIcons, installApprovedAppIcons } from '../scripts/approved-app-icons.mjs';
import { contentDigest } from '../scripts/ui-preview-isolation.mjs';
import { releaseAppEnvironment, releaseClient } from '../scripts/verify-web-release.mjs';

test('approved Euler icons and manifest are exported without changing the game HTML', () => {
  const target=mkdtempSync(join(tmpdir(),'kazu-icons-'));
  try {
    const entry=join(target,'index.html');
    writeFileSync(entry,'<!doctype html><html><head><title>数のトビラ</title><link rel="icon" href="old.ico"></head><body><div id="root"></div></body></html>');
    const hashes=installApprovedAppIcons(target,'/kazu-no-tobira/');
    for(const [name,hash] of Object.entries(approvedAppIconAssets)){
      const bytes=readFileSync(join(target,name));
      assert.equal(createHash('sha256').update(bytes).digest('hex'),hash);
      assert.equal(hashes[name],hash);
      if(name.endsWith('.png')){
        const size=Number(name.match(/\d+/)[0]);
        assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
        assert.equal(bytes.readUInt32BE(16),size);
        assert.equal(bytes.readUInt32BE(20),size);
      } else assert.equal(bytes.readUInt16LE(2),1);
    }
    const manifest=JSON.parse(readFileSync(join(target,'manifest.webmanifest'),'utf8'));
    assert.equal(manifest.name,'数のトビラ');
    assert.equal(manifest.scope,'./');
    assert.equal(manifest.start_url,'./');
    assert.deepEqual(manifest.icons.map(icon=>[icon.src,icon.sizes]),[['icon-192.png','192x192'],['icon-512.png','512x512']]);
    assert.equal(hashes['manifest.webmanifest'],createHash('sha256').update(readFileSync(join(target,'manifest.webmanifest'))).digest('hex'));
    const html=readFileSync(entry,'utf8');
    assert.ok(!html.includes('old.ico'));
    for(const name of ['favicon.ico','icon-192.png','icon-180.png','manifest.webmanifest'])assert.ok(html.includes('href="/kazu-no-tobira/'+name+'"'));
    assert.ok(html.includes('<title>数のトビラ</title>'));
    assert.ok(html.includes('<div id="root"></div>'));
  } finally { rmSync(target,{recursive:true,force:true}); }
});

const page = name => {
  const target=mkdtempSync(join(tmpdir(),'kazu-icons-'));
  mkdirSync(join(target,'admin'));
  for(const file of ['index.html','admin/index.html'])writeFileSync(join(target,file),'<!doctype html><html><head><title>'+name+'</title></head><body></body></html>');
  return target;
};
const read=(target,file)=>readFileSync(join(target,file));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

test('each environment has its own pictures and names, and the management screen is a separate app',()=>{
  const seen=new Set(Object.values(approvedAppIconAssets));
  for(const environment of ['prod','stg','dev']){
    const target=page('数のトビラ');
    try{
      const game=installApprovedAppIcons(target,'/kazu-no-tobira/',environment);
      const admin=installAdminAppIcons(target,environment);
      for(const [folder,hashes] of [['',game],['admin/',admin]]){
        for(const [file,hash] of Object.entries(hashes)){
          assert.equal(sha(read(target,folder+file)),hash);
          if(file.endsWith('.png')){
            const size=Number(file.match(/\d+/)[0]);
            assert.equal(read(target,folder+file).readUInt32BE(16),size);
            assert.equal(read(target,folder+file).readUInt32BE(20),size);
          }else if(file.endsWith('.ico'))assert.equal(read(target,folder+file).readUInt16LE(2),1);
        }
      }
      // No two apps share a picture.
      for(const [folder,hashes] of [['',game],['admin/',admin]]){
        if(environment==='prod'&&!folder)continue;
        for(const [file,hash] of Object.entries(hashes))if(file!=='manifest.webmanifest'){assert.ok(!seen.has(hash),environment+folder+file);seen.add(hash);}
      }
      const gameManifest=JSON.parse(read(target,'manifest.webmanifest'));
      const adminManifest=JSON.parse(read(target,'admin/manifest.webmanifest'));
      assert.equal(gameManifest.id,'./');
      assert.equal(gameManifest.name,{prod:'数のトビラ',stg:'テスト 数のトビラ',dev:'開発 数のトビラ'}[environment]);
      assert.equal(adminManifest.id,'admin');
      assert.equal(adminManifest.name,{prod:'',stg:'テスト ',dev:'開発 '}[environment]+'数のトビラ ゲーム管理画面');
      assert.equal(adminManifest.start_url,'./');
      assert.equal(adminManifest.scope,'./');
      const gameHtml=read(target,'index.html').toString();
      const adminHtml=read(target,'admin/index.html').toString();
      assert.ok(gameHtml.includes('<title>'+gameManifest.name+'</title>'));
      assert.ok(adminHtml.includes('<title>'+adminManifest.name+'</title>'));
      assert.ok(adminHtml.includes('href="./manifest.webmanifest"'));
      assert.equal(adminHtml.match(/rel="manifest"/g).length,1);
      assert.ok(!adminHtml.includes('/kazu-no-tobira/'));
    }finally{rmSync(target,{recursive:true,force:true});}
  }
});

test('the release check takes only the pictures of its own environment',async()=>{
  const target=page('数のトビラ');
  const commit='a'.repeat(40);
  const entry='/_expo/static/js/web/index-sample.js';
  const script='<script src="'+entry+'"></script>';
  const bundle='kazu-sample-only-preview /kazu-no-tobira/admin '+commit;
  let version;
  const build=(environment,extra)=>{
    for(const file of ['index.html','admin/index.html'])writeFileSync(join(target,file),'<html><head><title>数のトビラ</title></head><body>'+script+'</body></html>');
    const approvedAppIconSha256=installApprovedAppIcons(target,'/',environment);
    const adminAppIconSha256=installAdminAppIcons(target,environment);
    version={version:commit,profile:environment==='dev'?'local-dev':'ui-preview',...(environment==='stg'?{stagingVersion:'1.0.0'}:{}),
      indexSha256:contentDigest(read(target,'index.html')),entrySha256:contentDigest(bundle),adminSha256:contentDigest(read(target,'admin/index.html')),
      appEnvironment:environment,approvedAppIconSha256,adminAppIconSha256,...extra};
  };
  const server=createServer((request,response)=>{
    const path=new URL(request.url,'http://127.0.0.1').pathname;
    if(path==='/version.json')return response.end(JSON.stringify(version));
    if(path===entry)return response.end(bundle);
    try{response.end(read(target,path.endsWith('/')?path.slice(1)+'index.html':path.slice(1)));}
    catch{response.writeHead(404).end();}
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  try{
    const site=releaseClient('http://127.0.0.1:'+server.address().port+'/');
    const check=()=>site.verify(commit);
    for(const environment of ['prod','stg','dev']){
      build(environment);
      assert.equal((await check()).appIcons.length,10);
    }
    build('dev');
    version.appEnvironment='prod';
    await assert.rejects(check(),/Wrong app environment/);
    // A production build carrying the development pictures is refused, with or without the field.
    const development={...version};
    build('prod');
    version.approvedAppIconSha256=development.approvedAppIconSha256;
    await assert.rejects(check(),/Unapproved or mixed/);
    delete version.appEnvironment;delete version.adminAppIconSha256;
    await assert.rejects(check(),/Unapproved or mixed|wrong title/);
    build('prod');
    delete version.adminAppIconSha256;
    await assert.rejects(check(),/Incomplete admin app/);
    // Releases from before this change carry no environment and no management app.
    build('prod');
    delete version.appEnvironment;delete version.adminAppIconSha256;
    assert.equal((await check()).appIcons.length,5);
    assert.throws(()=>releaseAppEnvironment({profile:'local-dev',appEnvironment:'dev'},'game.kazu-no-tobira.com'),/Wrong app environment/);
  }finally{server.close();rmSync(target,{recursive:true,force:true});}
});
