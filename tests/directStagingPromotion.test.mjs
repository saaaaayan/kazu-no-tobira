import test from 'node:test';
import assert from 'node:assert/strict';
import {deploymentEvidence,deploymentSucceeded,stagingCiSucceeded,stagingManifestMatches,validStagingManifest,sameEvidence,trustedRun,trustedAuthJob,proofFromLog,readJobLog,promotionFingerprint,requireProductionHead,checkExpectedPromotion} from '../scripts/check-staging-promotion.mjs';
const sha='a'.repeat(40),version='0.1.12';
const check={id:1,name:'Cloudflare Pages: kazu-no-tobira-game-test',app:{id:85455,slug:'cloudflare-workers-and-pages'},head_sha:sha,status:'completed',conclusion:'success',details_url:'https://dash.cloudflare.com/?to=/0d4d021296f42f2365405c4713f5de5c/pages/view/kazu-no-tobira-game-test/8d07ff52-3dc1-4477-8281-5122740ecc41'};
test('requires exact trusted Cloudflare staging deployment, rejects stale, spoofed and unsuccessful evidence',()=>{
 assert.equal(deploymentSucceeded([check],sha),true);
 for(const patch of [{head_sha:'b'.repeat(40)},{app:{id:1,slug:check.app.slug}},{name:'Cloudflare Pages: kazu-no-tobira-game'},{conclusion:'failure'},{details_url:'https://example.org/'},{details_url:check.details_url.replace('game-test','game')}])assert.equal(deploymentSucceeded([{...check,...patch}],sha),false);
 assert.equal(deploymentSucceeded([check,{...check,id:2,conclusion:'failure'}],sha),false);
});
const jobs=Object.entries({
 'verify-deploy-runtime':['Validate deployment-only Node setup without pnpm installation','Rehearse encrypted synthetic database backup and restore','Rehearse public-key-only encrypted backup packaging','Rehearse read-only production health checks'],
 'staging':['Build and verify isolated staging output','Verify live rollback snapshot without deploying to production','Rehearse exact production and rollback artifacts without publishing','Verify actual production Cloudflare project and public domain match','Report verification-only mode'],
 'verify-authenticated-staging':['Verify authenticated staging deployment and anonymous denial'],
 'r2-test-connection':['Verify encrypted synthetic R2 upload, download and lock'],
 'db-test-connection':['Verify test DB credentials using a read-only query','Verify certificate and hostname before real backup']
}).map(([name,steps])=>({name,conclusion:'success',steps:[...steps.map(name=>({name,conclusion:'success'})),...(name==='staging'?[{name:'Publish verified output to the fixed staging Pages project',conclusion:'skipped'}]:[])]}));
test('requires all existing staging safeguards and disabled old publication',()=>{
 assert.equal(stagingCiSucceeded(jobs),true);
 assert.equal(stagingCiSucceeded(jobs.slice(0,3)),false);
 const bad=structuredClone(jobs);bad[1].steps[0].conclusion='skipped';assert.equal(stagingCiSucceeded(bad),false);
 const legacy=structuredClone(jobs);legacy[1].steps.at(-1).conclusion='success';assert.equal(stagingCiSucceeded(legacy),false);
});
test('successive custom-domain manifests must identify exact direct-build SHA, version, profile and matching digests',()=>{
 const m={version:sha,profile:'ui-preview',releaseVersion:version,stagingVersion:version,stagingBuild:{run:'0',commit:sha.slice(0,8)},indexSha256:'a'.repeat(64),entrySha256:'b'.repeat(64)};
 assert.equal(validStagingManifest(m,sha,version),true);
 assert.equal(stagingManifestMatches(m,m,sha,version),true);
 for(const patch of [{version:'c'.repeat(40)},{profile:'production'},{stagingVersion:'0.1.11'},{stagingBuild:{run:'42',commit:sha.slice(0,8)}},{entrySha256:'c'.repeat(64)}])assert.equal(stagingManifestMatches(m,{...m,...patch},sha,version),false);
});

test('rejects a changed deployment or CI attempt during the custom-domain probe',()=>{
 const a={deployment:deploymentEvidence([check],sha),completedAt:'2026-12-08T00:34:07Z',runId:42,runAttempt:1,jobId:7,proof:{indexSha256:'a'.repeat(64),entrySha256:'b'.repeat(64),observedAt:'2026-12-08T00:35:27Z'}};
 assert.equal(sameEvidence(a,structuredClone(a)),true);
 assert.equal(sameEvidence(a,null),false);
 assert.equal(sameEvidence(a,{...a,runAttempt:2}),false);
 assert.equal(sameEvidence(a,{...a,runId:43}),false);
 assert.equal(sameEvidence(a,{...a,deployment:{...a.deployment,checkId:2}}),false);
 assert.equal(sameEvidence(a,{...a,deployment:{...a.deployment,deploymentPath:'/different'}}),false);
});

const run={id:42,workflow_id:440279308,path:'.github/workflows/staging-cloudflare.yml',repository:{full_name:'saaaaayan/kazu-no-tobira'},head_repository:{full_name:'saaaaayan/kazu-no-tobira'},head_sha:sha,head_branch:'staging',event:'push',run_attempt:1,status:'completed',conclusion:'success'};
const completedAt='2026-12-08T00:34:07Z';
const currentJobs=jobs.map((j,i)=>({...j,id:i+10,run_id:42,run_attempt:1,head_sha:sha,status:'completed',started_at:'2026-12-08T00:35:07Z',completed_at:'2026-12-08T00:35:29Z'}));
test('requires exact trusted workflow and all jobs from the same successful run attempt',()=>{
 assert.equal(trustedRun(run,sha),true);
 for(const patch of [{workflow_id:12},{event:'pull_request'},{head_sha:'b'.repeat(40)},{run_attempt:0},{conclusion:'failure'},{head_repository:{full_name:'other/repo'}}])assert.equal(trustedRun({...run,...patch},sha),false);
 assert.ok(trustedAuthJob(currentJobs,run,sha));
 assert.equal(trustedAuthJob(currentJobs.filter(j=>j.name!=='verify-authenticated-staging'),run,sha),null);
 assert.equal(trustedAuthJob(currentJobs.map(j=>({...j,run_attempt:2})),run,sha),null);
 assert.equal(trustedAuthJob([...currentJobs,currentJobs.find(j=>j.name==='verify-authenticated-staging')],run,sha),null);
 const bad=currentJobs.map(j=>j.name==='verify-authenticated-staging'?{...j,steps:[{name:'Verify authenticated staging deployment and anonymous denial',conclusion:'skipped'}]}:j);
 assert.equal(trustedAuthJob(bad,run,sha),null);
});
test('requires unique recent proof of exact deployment, SHA, version and digests',()=>{
 const deployment=deploymentEvidence([check],sha),job=trustedAuthJob(currentJobs,run,sha);
 const p={sha,version,indexSha256:'a'.repeat(64),entrySha256:'b'.repeat(64),...deployment};
 const line=(value=p,date='2026-12-08T00:35:27.1234567Z')=>date+' PASS: authenticated staging verification '+JSON.stringify(value);
 assert.ok(proofFromLog(line(),job,deployment,completedAt,sha,version));
 for(const value of [{...p,sha:'b'.repeat(40)},{...p,checkId:2},{...p,deploymentPath:'/other'},{...p,entrySha256:'invalid'},{...p,version:'0.1.11'}])assert.equal(proofFromLog(line(value),job,deployment,completedAt,sha,version),null);
 for(const log of [line()+'\n'+line(),line(p,'2026-12-08T00:34:01Z'),line(p,'2026-12-08T00:36:01Z'),'PASS: authenticated staging verification {}'])assert.equal(proofFromLog(log,job,deployment,completedAt,sha,version),null);
});
test('log download uses fixed GitHub API and no authorization on signed storage URL',async()=>{
 const calls=[];
 const log=await readJobLog(123,'synthetic-token',async(url,options)=>{
  calls.push({url:String(url),options});
  return calls.length===1?new Response(null,{status:302,headers:{location:'https://productionresultssa32.blob.core.windows.net/log?sig=synthetic'}}):new Response('fixture');
 });
 assert.equal(log,'fixture');assert.equal(calls[0].options.headers.Authorization,'Bearer synthetic-token');assert.equal(calls[1].options.headers,undefined);assert.equal(calls[1].options.redirect,'error');
 await assert.rejects(readJobLog(123,'synthetic-token',async()=>new Response(null,{status:302,headers:{location:'https://example.com/log'}})),/job log unavailable/);
 await assert.rejects(readJobLog(123,'synthetic-token',async()=>new Response('x'.repeat(262145))),/job log unavailable/);
});

test('binds the production build and deploy to the exact same staging evidence',()=>{
 const tree='b'.repeat(40);
 const e={deployment:deploymentEvidence([check],sha),completedAt,runId:42,runAttempt:1,jobId:7,proof:{indexSha256:'a'.repeat(64),entrySha256:'b'.repeat(64),observedAt:'2026-12-08T00:35:27Z'}};
 const p=promotionFingerprint(sha,tree,version,e);
 assert.match(p,/^[a-f0-9]{64}$/);
 assert.equal(p,promotionFingerprint(sha,tree,version,structuredClone(e)));
 assert.doesNotThrow(()=>checkExpectedPromotion('deploy',p,p));
 for(const [s,tr,v,ev] of [['c'.repeat(40),tree,version,e],[sha,'c'.repeat(40),version,e],[sha,tree,'0.1.13',e],[sha,tree,version,{...e,runAttempt:2}],[sha,tree,version,{...e,jobId:8}],[sha,tree,version,{...e,deployment:{...e.deployment,checkId:2}}],[sha,tree,version,{...e,proof:{...e.proof,indexSha256:'c'.repeat(64)}}]]){
  assert.throws(()=>checkExpectedPromotion('deploy',promotionFingerprint(s,tr,v,ev),p),/evidence changed/);
 }
 assert.throws(()=>checkExpectedPromotion('deploy',p,''),/evidence changed/);
 assert.throws(()=>promotionFingerprint(sha,tree,version,null),/Incomplete/);
});
test('production phase requires the current main head and exact workflow checkout',()=>{
 const env={GITHUB_EVENT_NAME:'push',GITHUB_REF:'refs/heads/main',GITHUB_SHA:sha,PROMOTION_PHASE:'deploy'};
 assert.doesNotThrow(()=>requireProductionHead(env,sha,sha));
 for(const patch of [{GITHUB_EVENT_NAME:'pull_request'},{GITHUB_REF:'refs/heads/staging'},{PROMOTION_PHASE:''},{GITHUB_SHA:'bad'}])assert.throws(()=>requireProductionHead({...env,...patch},sha,sha));
 assert.throws(()=>requireProductionHead(env,'b'.repeat(40),sha));
 assert.throws(()=>requireProductionHead(env,sha,'b'.repeat(40)));
});
