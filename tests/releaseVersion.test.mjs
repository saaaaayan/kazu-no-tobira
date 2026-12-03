import { RELEASE_VERSION,isReleaseVersion } from '../src/releaseVersion.ts';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { contentDigest } from '../scripts/ui-preview-isolation.mjs';
import { releaseClient } from '../scripts/verify-web-release.mjs';

test('Pages version check rejects mixed, stale and out-of-base assets',async()=>{
  const sha='a'.repeat(40);
  const parts='/kazu-no-tobira/';
  const entry=parts+'_expo/static/js/web/index-sample.js';
  const bundle='kazu-sample-only-preview /kazu-no-tobira/admin '+sha+' 0.9.0';
  const htmlFor=path=>'<title>数のトビラ</title><script src="'+path+'"></script>';
  const version={version:sha,profile:'ui-preview',indexSha256:contentDigest(htmlFor(entry)),entrySha256:contentDigest(bundle)};
  let html=htmlFor(entry);
  let admin=htmlFor(entry);
  let served=bundle;
  const server=createServer((request,response)=>{
    const path=new URL(request.url,'http://127.0.0.1').pathname;
    if (path===parts+'version.json') return response.end(JSON.stringify(version));
    if (path===parts) return response.end(html);
    if (path===parts+'admin/') return response.end(admin);
    if (path===entry) return response.end(served);
    response.writeHead(404).end();
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  try {
    const site=releaseClient('http://127.0.0.1:'+server.address().port+parts);
    assert.equal((await site.verify(sha,'ui-preview')).version.version,sha);
    await assert.rejects(site.verify('b'.repeat(40),'ui-preview'),/Version manifest/);
    // Legacy SHA-only deployments remain valid rollback snapshots.
    await assert.rejects(site.verify(sha,'ui-preview','0.9.0'),/Semantic Version differs/);
    version.releaseVersion='0.9.0';
    assert.equal((await site.verify(sha,'ui-preview','0.9.0')).version.releaseVersion,'0.9.0');
    await assert.rejects(site.verify(sha,'ui-preview','0.9.1'),/Semantic Version differs/);
    version.releaseVersion='0.9.000';
    await assert.rejects(site.verify(sha,'ui-preview'),/Invalid public Semantic Version/);
    version.releaseVersion='0.9.1';
    await assert.rejects(site.verify(sha,'ui-preview'),/Semantic Version missing/);
    version.releaseVersion='0.9.0';
    version.adminSha256=contentDigest(admin);
    assert.equal((await site.verify(sha,'ui-preview')).admin.toString(),admin);
    admin+='changed';
    await assert.rejects(site.verify(sha,'ui-preview'),/admin route differs/);
    admin=htmlFor(entry);
    served=bundle+'changed';
    await assert.rejects(site.verify(sha,'ui-preview'),/differs from the verified build/);
    html=htmlFor('/_expo/static/js/web/outside.js');
    await assert.rejects(site.verify(sha,'ui-preview'),/entry script was not found/);
  } finally {
    server.close();
  }
});

test('public SemVer has unlimited numeric components and stays aligned with package and app metadata',()=>{
  for(const value of ['0.1.0','0.1.999','0.1.1000','0.12.23456','0.9.0','1.0.0-rc.1','1.0.0','1.0.0+build.12'])assert.equal(isReleaseVersion(value),true,value);
  for(const value of ['0.1.001','01.0.0','1.0','1.0.0-rc.01','1.0.0-','v1.0.0',null])assert.equal(isReleaseVersion(value),false,String(value));
  assert.equal(isReleaseVersion(RELEASE_VERSION),true);
  const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
  const app=JSON.parse(readFileSync(new URL('../app.json',import.meta.url),'utf8'));
  assert.equal(pkg.version,RELEASE_VERSION);
  assert.equal(app.expo.version,RELEASE_VERSION.split(/[-+]/)[0]);
  const ui=readFileSync(new URL('../src/FullAdventure.tsx',import.meta.url),'utf8');
  assert.equal((ui.match(/ver\. \{RELEASE_VERSION\}/g)||[]).length,2);
  assert.ok(ui.includes('バージョン {RELEASE_VERSION}'));
  const titleVersion=ui.indexOf('testID="title-release-version"');
  assert.ok(titleVersion>=0&&titleVersion<ui.indexOf('<AdventureHome compact={compactHome}'),'title version must be above the artwork, not below the viewport');
  const notice=readFileSync(new URL('../src/components/VersionNotice.web.tsx',import.meta.url),'utf8');
  assert.ok(notice.includes('バージョン {RELEASE_VERSION}'));
});
