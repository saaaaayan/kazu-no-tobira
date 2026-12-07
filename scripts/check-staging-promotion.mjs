// Verify only; no Cloudflare write credentials are used in the promotion check.
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {RELEASE_VERSION} from '../src/releaseVersion.ts';
import {releaseClient} from './verify-web-release.mjs';
export function deploymentSucceeded(checks,sha){
 const named=checks.filter(c=>c.name==='Cloudflare Pages: kazu-no-tobira-game-test'&&c.app?.id===85455&&c.app.slug==='cloudflare-workers-and-pages'&&c.head_sha===sha).sort((a,b)=>b.id-a.id);
 const c=named[0];if(!c||c.status!=='completed'||c.conclusion!=='success')return false;
 try{const u=new URL(c.details_url);return u.origin==='https://dash.cloudflare.com'&&u.pathname==='/'&&/^\/0d4d021296f42f2365405c4713f5de5c\/pages\/view\/kazu-no-tobira-game-test\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(u.searchParams.get('to')??'');}catch{return false;}
}
export function stagingCiSucceeded(jobs){
 const required={
 'verify-deploy-runtime':['Validate deployment-only Node setup without pnpm installation','Rehearse encrypted synthetic database backup and restore','Rehearse public-key-only encrypted backup packaging','Rehearse read-only production health checks'],
 'staging':['Build and verify isolated staging output','Verify live rollback snapshot without deploying to production','Rehearse exact production and rollback artifacts without publishing','Verify actual production Cloudflare project and public domain match','Report verification-only mode'],
 'r2-test-connection':['Verify encrypted synthetic R2 upload, download and lock'],
 'db-test-connection':['Verify test DB credentials using a read-only query','Verify certificate and hostname before real backup']};
 return Object.entries(required).every(([name,steps])=>{
  const j=jobs.find(j=>j.name===name);
  return j?.conclusion==='success'&&steps.every(s=>j.steps?.some(x=>x.name===s&&x.conclusion==='success'))&&(name!=='staging'||j.steps?.some(x=>x.name==='Publish verified output to the fixed staging Pages project'&&x.conclusion==='skipped'));
 });
}
export function stagingManifestMatches(a,b,sha,version){
 const valid=m=>m?.version===sha&&m.profile==='ui-preview'&&m.releaseVersion===version&&m.stagingVersion===version&&m.stagingBuild?.run==='0'&&m.stagingBuild?.commit===sha.slice(0,8)&&/^[a-f0-9]{64}$/.test(m.indexSha256??'')&&/^[a-f0-9]{64}$/.test(m.entrySha256??'');
 return valid(a)&&valid(b)&&a.indexSha256===b.indexSha256&&a.entrySha256===b.entrySha256;
}
async function main(){
 const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
 const token=process.env.GH_TOKEN,repo=process.env.GITHUB_REPOSITORY;
 if((process.env.PROMOTION_PROFILE??'prototype')!=='prototype')throw Error('Formal production profile has not been verified by the matching staging build');
 if(repo!=='saaaaayan/kazu-no-tobira'||!token)throw Error('GitHub CI repository and read token required');
 const api=async path=>{const res=await fetch('https://api.github.com/repos/'+repo+'/'+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(20000)});if(!res.ok)throw Error('Promotion API check failed: '+res.status);return res.json();};
 const sha=(await api('branches/staging')).commit.sha;
 if(!/^[a-f0-9]{40}$/.test(sha))throw Error('Invalid staging candidate');
 if(process.env.CANDIDATE_BRANCH&&process.env.CANDIDATE_BRANCH!=='staging')throw Error('Production PR must originate from staging');
 if(process.env.CANDIDATE_SHA&&process.env.CANDIDATE_SHA!==sha)throw Error('Staging candidate changed');
 const staged=await api('git/commits/'+sha);
 if(git('rev-parse','HEAD^{tree}')!==staged.tree.sha)throw Error('Production or PR merge tree differs from current staging tree. Sync and retest staging.');
 const deadline=Date.now()+(process.env.CANDIDATE_BRANCH==='staging'?12*60*1000:0);
 const evidence=async()=>{
  if((await api('branches/staging')).commit.sha!==sha)throw Error('Staging candidate changed during promotion verification');
  const checks=await api('commits/'+sha+'/check-runs?filter=latest&per_page=100');
  if(!deploymentSucceeded(checks.check_runs??[],sha))return false;
  const runs=await api('actions/workflows/staging-cloudflare.yml/runs?head_sha='+sha+'&branch=staging&event=push&per_page=100');
  const run=(runs.workflow_runs??[]).filter(r=>r.head_sha===sha&&r.head_branch==='staging'&&r.event==='push').sort((a,b)=>b.id-a.id)[0];
  if(!run||run.status!=='completed'||run.conclusion!=='success')return false;
  const jobs=await api('actions/runs/'+run.id+'/jobs?filter=latest&per_page=100');
  return stagingCiSucceeded(jobs.jobs??[]);
 };
 do{
  if(await evidence()){
   const custom=releaseClient('https://test-game.kazu-no-tobira.com/');
   const project=releaseClient('https://kazu-no-tobira-game-test.pages.dev/');
   const [a,b]=await Promise.all([custom.manifest(),project.manifest()]);
   if(stagingManifestMatches(a,b,sha,RELEASE_VERSION)){
    const actual=await custom.verify(sha,'ui-preview',RELEASE_VERSION);
    if(!stagingManifestMatches(actual.version,b,sha,RELEASE_VERSION)||!actual.index.toString('utf8').includes('id="kazu-staging-banner"'))throw Error('Staging public bytes or environment marker differ');
    if(!await evidence()||!stagingManifestMatches(await custom.manifest(),await project.manifest(),sha,RELEASE_VERSION))throw Error('Staging candidate or evidence changed before verification completed');
    console.log('Staging promotion tree, Cloudflare Git deployment, CI and public release verified: '+sha);return;
   }
  }
  if(Date.now()>=deadline)break;
  console.log('Waiting for exact staging Git deployment and CI of '+sha);
  await new Promise(resolve=>setTimeout(resolve,15000));
 }while(Date.now()<deadline);
 throw Error('Exact staging candidate has no verified Cloudflare Git deployment and CI');
}
if(import.meta.main)await main();
