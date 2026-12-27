import test from 'node:test';
import assert from 'node:assert/strict';
import {releaseClient} from '../scripts/verify-web-release.mjs';
import {verifyAuthenticatedStaging,verifyStagingDeployment,anonymousAccessDenied,fetchDeploymentEvidence} from '../scripts/verify-authenticated-staging.mjs';
const address='https://test-game.kazu-no-tobira.com/';
const accessCredentials={clientId:'synthetic-id',clientSecret:'synthetic-secret'};
test('machine credentials restricted to exact staging origin and complete pair',()=>{
 for(const url of ['https://game.kazu-no-tobira.com/','https://test.kazu-no-tobira.com/','https://test-game.kazu-no-tobira.com.evil.example/','https://test-game.kazu-no-tobira.com/account/','http://127.0.0.1:8130/'])assert.throws(()=>releaseClient(url,{accessCredentials}),/restricted/);
 for(const pair of [null,{}, {clientId:'id'}, {clientId:'id',clientSecret:'a\nb'}])assert.throws(()=>releaseClient(address,{accessCredentials:pair}),/required/);
});
test('authenticated HTTP request uses only the exact origin and rejects redirects; production has no Access headers',async t=>{
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{calls.push({url,opts});return new Response('{}');});
 await releaseClient(address,{accessCredentials}).manifest();
 await releaseClient('https://game.kazu-no-tobira.com/').manifest();
 assert.equal(calls[0].url.origin,new URL(address).origin);
 assert.equal(calls[0].opts.redirect,'error');
 assert.equal(calls[0].opts.headers['CF-Access-Client-Id'],'synthetic-id');
 assert.equal(calls[0].opts.headers['CF-Access-Client-Secret'],'synthetic-secret');
 assert.equal(calls[1].opts.headers['CF-Access-Client-Secret'],undefined);
});
test('authentication or redirect failure is closed and does not include secret-bearing errors',async t=>{
 t.mock.method(globalThis,'fetch',async()=>{throw Error('synthetic-secret');});
 await assert.rejects(releaseClient(address,{accessCredentials}).manifest(),e=>e.message==='Authenticated staging manifest verification failed'&&!e.cause);
});
test('probe rejects missing credentials and stale version before checking other assets',async t=>{
 const sha='a'.repeat(40);
 await assert.rejects(verifyAuthenticatedStaging(sha,'0.1.12',null),/credentials required/);
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return new Response(JSON.stringify({version:'b'.repeat(40)}));});
 await assert.rejects(verifyAuthenticatedStaging(sha,'0.1.12',accessCredentials),/does not identify/);
 assert.equal(calls,1);
});

test('requires an unchanged trusted deployment, anonymous rejection and full verification',async()=>{
 const evidence={checkId:123,deploymentPath:'/fixed/deployment'};
 const sha='a'.repeat(40),version='0.1.12';let probes=0;
 const args={sha,version,credentials:accessCredentials,evidence:async()=>evidence,anonymous:async()=>true,verify:async()=>{probes++;return {sha,version};}};
 assert.deepEqual(await verifyStagingDeployment(args),{sha,version,...evidence});
 await assert.rejects(verifyStagingDeployment({...args,anonymous:async()=>false}),/Anonymous staging access was not denied/);
 assert.equal(probes,1);
 let checks=0;await assert.rejects(verifyStagingDeployment({...args,evidence:async()=>++checks===1?evidence:{...evidence,checkId:124}}),/deployment changed/);
});
test('anonymous probe accepts Access denial, not open content or unrelated redirects',async t=>{
 let result=new Response(null,{status:302,headers:{location:'https://royal-cherry-cc83.cloudflareaccess.com/cdn-cgi/access/login/test'}});
 t.mock.method(globalThis,'fetch',async(url,opts)=>{assert.equal(opts.redirect,'manual');assert.equal(opts.headers,undefined);return result;});
 assert.equal(await anonymousAccessDenied(),true);
 result=new Response(null,{status:403});assert.equal(await anonymousAccessDenied(),true);
 result=new Response('{}',{status:200});assert.equal(await anonymousAccessDenied(),false);
 result=new Response(null,{status:302,headers:{location:'https://other.example/'}});assert.equal(await anonymousAccessDenied(),false);
});

test('authenticated manifest parser and mismatched version diagnostics suppress all response-controlled strings',async t=>{
 const marker='SYNTHETIC_PRIVATE_RESPONSE_MARKER';
 let response;
 t.mock.method(globalThis,'fetch',async()=>response);
 const client=releaseClient(address,{accessCredentials});
 response=new Response(marker,{headers:{etag:marker,via:marker}});
 await assert.rejects(client.manifest(),e=>e.message==='Authenticated staging manifest verification failed'&&!e.cause&&!String(e.stack).includes(marker));
 response=new Response(JSON.stringify({version:'b'.repeat(40),releaseVersion:marker,profile:marker}),{headers:{etag:marker,via:marker}});
 await assert.rejects(client.verify('a'.repeat(40),'ui-preview','0.1.12'),e=>e.message==='Authenticated staging asset verification failed'&&!e.cause&&!String(e.stack).includes(marker));
});

test('GitHub evidence request and JSON errors never expose response text or causes',async()=>{
 const sha='a'.repeat(40),token='synthetic-token',marker='SYNTHETIC_PRIVATE_EVIDENCE_MARKER';
 const failure=e=>e.message==='GitHub deployment evidence request failed'&&!e.cause&&!String(e.stack).includes(marker);
 for(const request of [async()=>new Response(marker),async()=>new Response(marker,{status:403}),async()=>{throw Error(marker);}]){
  await assert.rejects(fetchDeploymentEvidence(sha,token,request),failure);
 }
 let calls=0;
 await assert.rejects(fetchDeploymentEvidence(sha,token,async(url,opts)=>{
  assert.equal(new URL(url).origin,'https://api.github.com');
  assert.equal(opts.redirect,'error');
  assert.equal(opts.headers.Authorization,'Bearer '+token);
  return ++calls===1?new Response(JSON.stringify({commit:{sha}})):new Response(marker);
 }),failure);
 assert.equal(calls,2);
});
test('GitHub evidence validation rejects malformed shapes and changed staging',async()=>{
 const sha='a'.repeat(40),token='synthetic-token';
 await assert.rejects(fetchDeploymentEvidence(sha,token,async()=>new Response('null')),/Staging candidate changed/);
 let calls=0;
 await assert.rejects(fetchDeploymentEvidence(sha,token,async()=>++calls===1?new Response(JSON.stringify({commit:{sha}})):new Response('{"check_runs":"invalid"}')),/GitHub deployment evidence validation failed/);
});
test('anonymous probe suppresses transport error details',async t=>{
 t.mock.method(globalThis,'fetch',async()=>{throw Error('SYNTHETIC_PRIVATE_MARKER');});
 await assert.rejects(anonymousAccessDenied(),e=>e.message==='Anonymous staging request failed'&&!e.cause&&!String(e.stack).includes('SYNTHETIC_PRIVATE_MARKER'));
});
