// Read-only public health probe: no API token, DB access, or write operation.
import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { checkPublicRoute, SITE } from './cloudflare-production-release.mjs';
const sha=/^[a-f0-9]{40}$/;
const hash=/^[a-f0-9]{64}$/;
const semver=/^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:[-+][A-Za-z0-9.+-]+)?$/;
const digest=b=>createHash('sha256').update(b).digest('hex');
export async function probePublicEntry(manifest, request=fetch) {
 if(!sha.test(manifest.version??'')||!semver.test(manifest.releaseVersion??'')||!hash.test(manifest.indexSha256??'')||!hash.test(manifest.entrySha256??''))throw Error('Invalid published manifest');
 const base=new URL(SITE);
 const nonce=randomUUID();
 const read=async url=>{
  if(url.origin!==base.origin||url.username||url.password)throw Error('Entry outside public game host');
  url.searchParams.set('health',nonce);
  const response=await request(url,{redirect:'error',cache:'no-store',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('Public entry returned HTTP '+response.status);
  return Buffer.from(await response.arrayBuffer());
 };
 const html=await read(new URL(base));
 if(digest(html)!==manifest.indexSha256||!html.toString('utf8').includes('<title>数のトビラ</title>'))throw Error('Public HTML differs from manifest');
 const path=html.toString('utf8').match(/<script\b[^>]*\bsrc="([^"]*\/_expo\/static\/js\/web\/[^"]+\.js)"/)?.[1];
 if(!path)throw Error('Public JS entry missing');
 const url=new URL(path,base);
 if(!/^\/(?:kazu-no-tobira\/)?_expo\/static\/js\/web\/[A-Za-z0-9._-]+\.js$/.test(url.pathname))throw Error('Unexpected JS path');
 const js=await read(url);
 if(digest(js)!==manifest.entrySha256||!js.includes(manifest.version)||!js.includes(manifest.releaseVersion))throw Error('Public JS differs from manifest');
}
async function main(){
 let error;
 for(let i=0;i<3;i++){
  try{
   const m=await checkPublicRoute();
   await probePublicEntry(m);
   execFileSync(process.execPath,['scripts/verify-online-review.mjs'],{stdio:'inherit',timeout:35000});
   await checkPublicRoute(m.version,m.releaseVersion);
   const line='Production public health PASS: '+m.releaseVersion+' ('+m.version+')';
   console.log(line);
   if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,'## '+line+'\nPublic route, entry integrity and anonymous API boundaries only. No authenticated user or database recovery checks.\n');
   return;
  }catch(e){
   error=e;
   console.warn('Health attempt '+(i+1)+' failed: '+e.message);
   if(i<2)await new Promise(resolve=>setTimeout(resolve,5000));
  }
 }
 if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,'## Production public health FAILED\nSee job log. No write or recovery attempted.\n');
 throw error;
}
if(import.meta.main)await main();
