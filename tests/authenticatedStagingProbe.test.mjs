import test from 'node:test';
import assert from 'node:assert/strict';
import {releaseClient} from '../scripts/verify-web-release.mjs';
import {verifyAuthenticatedStaging} from '../scripts/verify-authenticated-staging.mjs';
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
 await assert.rejects(releaseClient(address,{accessCredentials}).manifest(),e=>e.message==='Authenticated staging fetch failed for /version.json'&&!e.cause);
});
test('probe rejects missing credentials and stale version before checking other assets',async t=>{
 const sha='a'.repeat(40);
 await assert.rejects(verifyAuthenticatedStaging(sha,'0.1.12',null),/credentials required/);
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return new Response(JSON.stringify({version:'b'.repeat(40)}));});
 await assert.rejects(verifyAuthenticatedStaging(sha,'0.1.12',accessCredentials),/does not identify/);
 assert.equal(calls,1);
});
