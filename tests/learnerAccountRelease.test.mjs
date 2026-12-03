import { RELEASE_VERSION } from '../src/releaseVersion.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildLearnerAccount} from '../scripts/build-learner-account.mjs';
import {verifyLearnerAccountMode} from '../scripts/verify-web-release.mjs';

test('release verifier accepts approved registration test and previous invite-only recovery, not mismatched modes',()=>{
  const root=mkdtempSync(join(tmpdir(),'kazu-account-release-'));
  try{
    buildLearnerAccount(join(root,'new'),{enabled:true,registrationTest:true});
    buildLearnerAccount(join(root,'old'),{enabled:true,inviteOnly:true});
    const fresh=readFileSync(join(root,'new/account/index.html'),'utf8');
    const old=readFileSync(join(root,'old/account/index.html'),'utf8');
    assert.doesNotThrow(()=>verifyLearnerAccountMode(fresh,'free-registration-test'));
    assert.doesNotThrow(()=>verifyLearnerAccountMode(old,undefined));
    assert.throws(()=>verifyLearnerAccountMode(fresh,undefined));
    assert.throws(()=>verifyLearnerAccountMode(old,'free-registration-test'));
    assert.throws(()=>verifyLearnerAccountMode(fresh,'unknown'));
    assert.throws(()=>verifyLearnerAccountMode(fresh.replace("form-action 'none'","form-action *"),'free-registration-test'));
    assert.throws(()=>verifyLearnerAccountMode(fresh.replace('id="signup-form"','id="broken-form"'),'free-registration-test'));
    const exporter=readFileSync(new URL('../scripts/export-ui-preview.mjs',import.meta.url),'utf8');
    assert.match(exporter,/learnerAccountMode:'free-registration-test'/);
  }finally{rmSync(root,{recursive:true,force:true});}
});

test('versioned account popup contains matching HTML, styles and modules',()=>{
  const root=mkdtempSync(join(tmpdir(),'kazu-account-version-'));
  const version='a'.repeat(40);
  try{
    buildLearnerAccount(root,{enabled:true,registrationTest:true,version});
    for(const file of ['index.html','account.css','screen.mjs','client.mjs']){
      assert.deepEqual(readFileSync(join(root,'account',version,file)),readFileSync(join(root,'account',file)));
    }
    const html=readFileSync(join(root,'account',version,'index.html'),'utf8');
    verifyLearnerAccountMode(html,'free-registration-test');
    assert.ok(html.includes('ver. '+RELEASE_VERSION+'</p>'));
    assert.ok(!html.includes('ver. '+version.slice(0,8)));
    assert.match(html,/src="\.\/screen\.mjs"/);
    assert.match(html,/href="\.\/account\.css"/);
    assert.throws(()=>buildLearnerAccount(join(root,'invalid'),{enabled:true,registrationTest:true,version:'../bad'}));
  }finally{rmSync(root,{recursive:true,force:true});}
});
