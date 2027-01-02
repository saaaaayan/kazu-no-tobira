import { RELEASE_VERSION,isReleaseVersion } from '../src/releaseVersion.ts';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { contentDigest } from '../scripts/ui-preview-isolation.mjs';
import { releaseClient,verifyAccountHtml } from '../scripts/verify-web-release.mjs';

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
  // Under the title, not above it (owner, 2027-01-02): the title fits one screen, so it is still in view.
  assert.ok(titleVersion>ui.indexOf('<AdventureHome compact={compactHome}'),'title version sits at the bottom of the title screen');
  const notice=readFileSync(new URL('../src/components/VersionNotice.web.tsx',import.meta.url),'utf8');
  assert.ok(notice.includes('バージョン {RELEASE_VERSION}'));
});

test('Pages canonical directory routes preserve account query and reject every unexpected redirect',async()=>{
 const sha='a'.repeat(40),entry='/_expo/static/js/web/index-sample.js';
 const bundle='kazu-sample-only-preview /kazu-no-tobira/admin '+sha+' 0.9.0';
 const index='<title>数のトビラ</title><script src="'+entry+'"></script>';
 const review='<main>art</main>';
 const account='<meta name="referrer" content="no-referrer"><meta content="form-action \'none\'"><form id="login-form"></form><p>開発中・無料アカウント登録テスト</p><div data-screen="signup" id="signup-form"></div><p>ver. 0.9.0</p>';
 const accountAssets={'index.html':account,'account.css':'body{}','screen.mjs':'// screen','client.mjs':'// client'};
 const version={version:sha,releaseVersion:'0.9.0',profile:'ui-preview',indexSha256:contentDigest(index),entrySha256:contentDigest(bundle),wildlifeReviewSha256:contentDigest(review),learnerAccountMode:'free-registration-test',learnerAccountVersioned:true,learnerAccountSha256:Object.fromEntries(Object.entries(accountAssets).map(([k,x])=>[k,contentDigest(x)]))};
 const queries=[];let redirectReview=false;
 const server=createServer((request,response)=>{
  const url=new URL(request.url,'http://127.0.0.1'),p=url.pathname;
  if(p.endsWith('/index.html')){response.writeHead(308,{Location:p.slice(0,-'index.html'.length)+url.search}).end();return;}
  if(p==='/version.json')return response.end(JSON.stringify(version));
  if(p==='/')return response.end(index);
  if(p===entry)return response.end(bundle);
  if(p==='/art-review/'){if(redirectReview)return response.writeHead(308,{Location:'https://example.invalid/'}).end();return response.end(review);}
  if(p==='/account/'||p==='/account/'+sha+'/'){if(p.includes(sha))queries.push(url.search);return response.end(account);}
  if(p.startsWith('/account/')){const name=p.split('/').pop();if(name in accountAssets)return response.end(accountAssets[name]);}
  response.writeHead(404).end();
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  const site=releaseClient('http://127.0.0.1:'+server.address().port+'/');
  const result=await site.verify(sha,'ui-preview','0.9.0');
  assert.equal(result.artReview.toString(),review);
  assert.deepEqual(queries,['?modal=1','?modal=1&register=1']);
  redirectReview=true;
  await assert.rejects(site.verify(sha,'ui-preview'),/Fetch failed for \/art-review\//);
 }finally{server.close();}
});

test('only exact Cloudflare public support-link obfuscation may be reconstructed for rollback',()=>{
 const address='support@kazu-no-tobira.com';
 const anchor='<a href="mailto:'+address+'">'+address+'</a>';
 const original=Buffer.from('<html><body><footer>'+anchor+'</footer></body></html>');
 const expected=contentDigest(original);
 const encode=(s,key)=>Buffer.from([key,...Buffer.from(s).map(x=>x^key)]).toString('hex');
 const transformed=(a,b=address)=>Buffer.from(original.toString().replace(anchor,'<a href="/cdn-cgi/l/email-protection#'+encode(address,a)+'"><span class="__cf_email__" data-cfemail="'+encode(b,a^15)+'">[email&#160;protected]</span></a>').replace('</body>','<script data-cfasync="false" src="/cdn-cgi/scripts/5c5dd728/cloudflare-static/email-decode.min.js"></script></body>'));
 assert.deepEqual(verifyAccountHtml(original,expected),original);
 for(const key of [17,96,201])assert.deepEqual(verifyAccountHtml(transformed(key),expected),original);
 assert.throws(()=>verifyAccountHtml(transformed(17,'attacker@example.com'),expected),/differs/);
 assert.throws(()=>verifyAccountHtml(Buffer.from(transformed(17).toString().replace('<footer>','<footer><script>bad()</script>')),expected),/differs/);
 assert.throws(()=>verifyAccountHtml(transformed(17),'0'.repeat(64)),/differs/);
});
