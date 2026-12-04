// Poll the actual public site; a successful deploy API call alone is not a release.
// GitHub Pages can take 10 minutes to propagate and returns max-age=600.
// No origin-only response, stale manifest or partial verification can pass.
import {setTimeout as sleep} from 'node:timers/promises';
import {execFileSync} from 'node:child_process';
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

// Read-only diagnostic: preserve normal TLS verification and use the custom
// domain Host/SNI with one of the publicly documented GitHub Pages IPs.
// This is never a replacement for verification through the user's public URL.
function probeGithubOrigin(address){
 if(address!=='https://game.kazu-no-tobira.com/')return;
 const host='game.kazu-no-tobira.com';
 const target=address+'version.json?release='+crypto.randomUUID();
 const output=execFileSync('curl',['--silent','--show-error','--max-time','8','--resolve',host+':443:185.199.108.153','-H','Cache-Control: no-cache','-H','Pragma: no-cache','-D','-',target],{encoding:'utf8',maxBuffer:65536});
 const split=output.indexOf('\r\n\r\n');
 if(split<0)throw Error('Unrecognized origin response');
 const headers=output.slice(0,split).split('\r\n').filter(line=>/^(HTTP\/|server:|age:|cache-control:|etag:|x-cache:|via:)/i.test(line));
 let version;
 try{const v=JSON.parse(output.slice(split+4));version={sha:/^[a-f0-9]{40}$/.test(v.version)?v.version:'invalid',releaseVersion:/^[0-9A-Za-z.+-]{1,64}$/.test(v.releaseVersion)?v.releaseVersion:'invalid',profile:['ui-preview','production'].includes(v.profile)?v.profile:'unknown'};}catch{}
 console.log('GitHub origin probe (diagnosis only): '+JSON.stringify({headers,version}));
}

if(import.meta.main){
 const [site,sha,profile]=process.argv.slice(2);
 if(!['https://game.kazu-no-tobira.com/','https://saaaaayan.github.io/kazu-no-tobira/'].includes(site)||!/^[a-f0-9]{40}$/.test(sha)||profile!=='ui-preview')throw Error('Invalid public prototype verification target');
 const {version}=await waitForPublicRelease({
  verify:()=>releaseClient(site).verify(sha,profile,sha===process.env.GITHUB_SHA?RELEASE_VERSION:undefined),
  diagnose:()=>probeGithubOrigin(site)
 });
 console.log('Verified Web manifest and app bundle at '+(version.releaseVersion??sha)+' ('+sha+')');
}
