// Poll the actual public site; a successful deploy API call alone is not a release.
// Allow bounded propagation at the actual production Cloudflare Pages site.
// No origin-only response, stale manifest or partial verification can pass.
import {setTimeout as sleep} from 'node:timers/promises';
import {RELEASE_VERSION} from '../src/releaseVersion.ts';
import {releaseClient} from './verify-web-release.mjs';

export const PROPAGATION_WINDOW_MS=15*60*1000;
export const POLL_INTERVAL_MS=15*1000;

export async function waitForPublicRelease({verify,diagnose=async()=>{},now=Date.now,delay=sleep,log=console.log,windowMs=PROPAGATION_WINDOW_MS,intervalMs=POLL_INTERVAL_MS}){
 if(!Number.isFinite(windowMs)||windowMs<0||!Number.isFinite(intervalMs)||intervalMs<=0)throw Error('Invalid public verification timing');
 const start=now(),deadline=start+windowMs;
 let attempt=0,lastError;
 while(true){
  attempt++;
  try{
   const result=await verify();
   log('Public release fully verified on attempt '+attempt+' after '+Math.round((now()-start)/1000)+'s');
   return result;
  }catch(error){
   lastError=error;
   log('Public verification attempt '+attempt+' at '+Math.round((now()-start)/1000)+'s: '+(error?.message??String(error)));
   if(attempt===1||attempt%4===0||now()>=deadline){
    try{await diagnose();}catch(e){log('Diagnostic probe unavailable: '+(e?.message??String(e)));}
   }
  }
  const remaining=deadline-now();
  if(remaining<=0)throw Error('Public release did not pass complete verification within '+Math.round(windowMs/1000)+'s',{cause:lastError});
  await delay(Math.min(intervalMs,remaining));
 }
}

// The default Pages project domain is diagnostic only. Success still requires
// the actual user-facing domain and all approved asset hashes.
export async function probeCloudflareProject(){
 const r=await fetch('https://kazu-no-tobira-game.pages.dev/version.json?release='+crypto.randomUUID(),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
 const v=await r.json();
 console.log('Cloudflare project probe: '+JSON.stringify({status:r.status,sha:/^[a-f0-9]{40}$/.test(v.version)?v.version:'invalid',releaseVersion:/^[0-9A-Za-z.+-]{1,64}$/.test(v.releaseVersion)?v.releaseVersion:'unknown',cache:r.headers.get('cf-cache-status')}));
}

if(import.meta.main){
 const [site,sha,profile]=process.argv.slice(2);
 if(site!=='https://game.kazu-no-tobira.com/'||!/^[a-f0-9]{40}$/.test(sha)||profile!=='ui-preview')throw Error('Invalid public prototype verification target');
 const {version}=await waitForPublicRelease({
  verify:()=>releaseClient(site).verify(sha,profile,sha===process.env.GITHUB_SHA?RELEASE_VERSION:undefined),
  diagnose:probeCloudflareProject
 });
 console.log('Verified Web manifest and app bundle at '+(version.releaseVersion??sha)+' ('+sha+')');
}
