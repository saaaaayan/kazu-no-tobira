import test from 'node:test';
import assert from 'node:assert/strict';
import {deploymentEvidence,deploymentSucceeded,stagingCiSucceeded,stagingManifestMatches,validStagingManifest,sameEvidence} from '../scripts/check-staging-promotion.mjs';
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
 const a={deployment:deploymentEvidence([check],sha),runId:42,runAttempt:1};
 assert.equal(sameEvidence(a,structuredClone(a)),true);
 assert.equal(sameEvidence(a,null),false);
 assert.equal(sameEvidence(a,{...a,runAttempt:2}),false);
 assert.equal(sameEvidence(a,{...a,runId:43}),false);
 assert.equal(sameEvidence(a,{...a,deployment:{...a.deployment,checkId:2}}),false);
 assert.equal(sameEvidence(a,{...a,deployment:{...a.deployment,deploymentPath:'/different'}}),false);
});
