import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {findDeployment,requireRollbackContext,rollbackProduction} from '../scripts/cloudflare-production-rollback.mjs';

const target='a'.repeat(40),current='b'.repeat(40),id='12345678-1234-4234-9234-123456789abc';
const deployment=(changes={},meta={})=>({id,environment:'production',latest_stage:{status:'success'},deployment_trigger:{metadata:{branch:'main',commit_hash:target,...meta}},...changes});
function fixture(sha=current,pages=[[deployment()]]){
 const calls=[];
 return {calls,target,current,log:()=>{},readCanonical:async()=>({id,sha}),listPage:async page=>pages[page-1]??[],rollback:async value=>calls.push('rollback '+value),verify:async()=>calls.push('verify')};
}

test('only a successful production deployment of the exact target is chosen',()=>{
 assert.equal(findDeployment([deployment()],target).id,id);
 for(const bad of [deployment({environment:'preview'}),deployment({latest_stage:{status:'failure'}}),deployment({},{branch:'staging'}),deployment({},{commit_hash:current}),deployment({id:'x'})])assert.equal(findDeployment([bad],target),undefined);
});
test('restores once, searching older pages, then verifies',async()=>{
 const f=fixture(current,[[deployment({},{commit_hash:current})],[deployment()]]);
 await rollbackProduction(f);
 assert.deepEqual(f.calls,['rollback '+id,'verify']);
});
test('writes nothing when production changed, the target is gone or it is already public',async()=>{
 const changed=fixture('c'.repeat(40));
 await assert.rejects(rollbackProduction(changed),/nothing changed/);
 assert.deepEqual(changed.calls,[]);
 const gone=fixture(current,[[]]);
 await assert.rejects(rollbackProduction(gone),/nothing changed/);
 assert.deepEqual(gone.calls,[]);
 const done=fixture(target);
 await rollbackProduction(done);
 assert.deepEqual(done.calls,['verify']);
});
test('context requires main, approval secrets and two different full SHAs',()=>{
 const env={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'saaaaayan/kazu-no-tobira',GITHUB_REF:'refs/heads/main',PRODUCTION_CLOUDFLARE_MIGRATION_ENABLED:'true',CLOUDFLARE_API_TOKEN:'x',TARGET:target,CURRENT:current};
 requireRollbackContext(env);
 for(const bad of [{GITHUB_REF:'refs/heads/staging'},{TARGET:'abc'},{CURRENT:target},{CLOUDFLARE_API_TOKEN:''}])assert.throws(()=>requireRollbackContext({...env,...bad}),/context/);
});
test('the workflow runs only by hand, on main, behind the approval environment',()=>{
 const y=readFileSync(new URL('../.github/workflows/rollback-cloudflare.yml',import.meta.url),'utf8');
 assert.match(y,/workflow_dispatch/);
 assert.doesNotMatch(y,/^  (push|schedule|pull_request):/m);
 assert.match(y,/name: production-cloudflare-migration/);
 assert.match(y,/if: github.ref == 'refs\/heads\/main'/);
 assert.doesNotMatch(y,/run:.*\$\{\{ inputs\./);
});
