import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonicalRelease,validateProject,requireProductionContext,publishWithRecovery,PROJECT} from '../scripts/cloudflare-production-release.mjs';
const old='a'.repeat(40),next='b'.repeat(40),id='12345678-1234-4234-9234-123456789abc',id2='abcdef12-1234-4234-9234-123456789abc';
const project=()=>({name:PROJECT,production_branch:'main',domains:['game.kazu-no-tobira.com'],subdomain:'kazu-no-tobira-game.pages.dev',source:null,canonical_deployment:{id,environment:'production',latest_stage:{status:'success'},deployment_trigger:{metadata:{branch:'main',commit_hash:old}}}});
test('Cloudflare target and recovery ID are fixed and validate the production branch',()=>{
 assert.deepEqual(canonicalRelease(project()),{id,sha:old});
 assert.throws(()=>validateProject({...project(),name:PROJECT+'-test'}),/differs/);
 assert.throws(()=>validateProject({...project(),production_branch:'staging'}),/differs/);
 assert.throws(()=>validateProject({...project(),domains:[]}),/differs/);
 assert.throws(()=>validateProject({...project(),source:{config:{production_deployments_enabled:true,preview_deployment_setting:'none'}}}),/disabled/);
 assert.throws(()=>canonicalRelease({...project(),canonical_deployment:{...project().canonical_deployment,environment:'preview'}}),/Cannot identify/);
 assert.throws(()=>requireProductionContext({GITHUB_REF:'refs/heads/staging'}),/context/);
});
function fixture(){
 let active={id,sha:old};const calls=[];
 return {calls,readCanonical:async()=>active,verifyPrevious:async()=>calls.push('verifyPrevious'),deploy:async()=>{calls.push('deploy');active={id:id2,sha:next};},verifyCandidate:async()=>calls.push('verifyCandidate'),rollback:async previous=>{assert.equal(previous,id);calls.push('rollback');active={id,sha:old};},log:()=>{},candidate:next,previous:old,setActive:v=>{active=v;}};
}
test('Cloudflare release verifies old, deploys once, then verifies new without rollback',async()=>{
 const f=fixture();await publishWithRecovery(f);assert.deepEqual(f.calls,['verifyPrevious','deploy','verifyCandidate']);
});
test('Cloudflare verification failure restores only the saved previous deployment',async()=>{
 const f=fixture();f.verifyCandidate=async()=>{f.calls.push('verifyCandidate');throw Error('bad public hash');};
 await assert.rejects(publishWithRecovery(f),/restored and verified/);
 assert.deepEqual(f.calls,['verifyPrevious','deploy','verifyCandidate','rollback','verifyPrevious']);
});
test('failed upload with old deployment still active does not deploy a rollback',async()=>{
 const f=fixture();f.deploy=async()=>{throw Error('upload failed');};
 await assert.rejects(publishWithRecovery(f),/previous production remains verified/);
 assert.deepEqual(f.calls,['verifyPrevious','verifyPrevious']);
});
test('an unrelated deployment or a changed backup never triggers a write',async()=>{
 const f=fixture();f.setActive({id:id2,sha:'c'.repeat(40)});
 await assert.rejects(publishWithRecovery(f),/changed since backup/);assert.deepEqual(f.calls,[]);
 const x=fixture();x.verifyCandidate=async()=>{x.setActive({id:id2,sha:'c'.repeat(40)});throw Error('changed');};
 await assert.rejects(publishWithRecovery(x),/unrelated deployment/);assert.ok(!x.calls.includes('rollback'));
});
test('production workflow targets Cloudflare only and downloads checked artifacts',()=>{
 const y=readFileSync(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
 assert.match(y,/production-cloudflare-migration/);
 assert.match(y,/cloudflare-production-release\.mjs/);
 assert.match(y,/CLOUDFLARE_PRODUCTION_API_TOKEN/);
 assert.match(y,/actions\/download-artifact@v8/);
 assert.doesNotMatch(y,/actions\/(?:deploy-pages|configure-pages|upload-pages-artifact)@|workflow_dispatch:/);
 assert.match(y,/Confirm published staging tree and CI/);
});
