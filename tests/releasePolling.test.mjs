import assert from 'node:assert/strict';
import test from 'node:test';
import {waitForPublicRelease,PROPAGATION_WINDOW_MS,POLL_INTERVAL_MS} from '../scripts/wait-for-public-release.mjs';

function clock(){
 let time=0;
 return {now:()=>time,delay:async ms=>{time+=ms;},elapsed:()=>time};
}

test('public release allows a full GitHub Pages cache window before rollback',async()=>{
 const c=clock();let checks=0,probes=0;
 const result=await waitForPublicRelease({...c,log:()=>{},diagnose:async()=>{probes++;},verify:async()=>{
  checks++;
  if(c.elapsed()<600000)throw Error('old manifest');
  return {version:{releaseVersion:'0.1.5'}};
 }});
 assert.equal(result.version.releaseVersion,'0.1.5');
 assert.equal(c.elapsed(),600000);
 assert.equal(checks,41);
 assert.ok(probes>1);
 assert.equal(PROPAGATION_WINDOW_MS,900000);
 assert.equal(POLL_INTERVAL_MS,15000);
});

test('correct manifest alone and successful origin probe cannot bypass complete public verification',async()=>{
 const c=clock();let count=0;
 await assert.rejects(waitForPublicRelease({...c,windowMs:90000,intervalMs:15000,log:()=>{},diagnose:async()=>({version:'expected'}),verify:async()=>{count++;throw Error('bundle hash mismatch');}}),/did not pass complete verification/);
 assert.equal(c.elapsed(),90000);assert.equal(count,7);
});

test('diagnostic failure does not prevent a subsequent complete public pass',async()=>{
 const c=clock();let count=0;
 const result=await waitForPublicRelease({...c,windowMs:30000,intervalMs:15000,log:()=>{},diagnose:async()=>{throw Error('origin unavailable');},verify:async()=>{if(++count===1)throw Error('stale version');return 'verified';}});
 assert.equal(result,'verified');
});
