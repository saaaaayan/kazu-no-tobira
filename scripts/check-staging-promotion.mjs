// Verify only; no Cloudflare write credentials are used in the promotion check.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {appendFileSync} from 'node:fs';
import {RELEASE_VERSION} from '../src/releaseVersion.ts';
export function deploymentEvidence(checks,sha){
 const named=checks.filter(c=>c.name==='Cloudflare Pages: kazu-no-tobira-game-test'&&c.app?.id===85455&&c.app.slug==='cloudflare-workers-and-pages'&&c.head_sha===sha).sort((a,b)=>b.id-a.id);
 const c=named[0];if(!c||!Number.isSafeInteger(c.id)||c.id<=0||c.status!=='completed'||c.conclusion!=='success')return null;
 try{const u=new URL(c.details_url);const valid=u.origin==='https://dash.cloudflare.com'&&u.pathname==='/'&&/^\/0d4d021296f42f2365405c4713f5de5c\/pages\/view\/kazu-no-tobira-game-test\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(u.searchParams.get('to')??'');return valid?{checkId:c.id,deploymentPath:u.searchParams.get('to')}:null;}catch{return null;}
}
export function deploymentSucceeded(checks,sha){return deploymentEvidence(checks,sha)!==null;}
export function stagingCiSucceeded(jobs){
 const required={
 'verify-deploy-runtime':['Validate deployment-only Node setup without pnpm installation','Rehearse encrypted synthetic database backup and restore','Rehearse public-key-only encrypted backup packaging','Rehearse read-only production health checks'],
 'staging':['Build and verify isolated staging output','Verify live rollback snapshot without deploying to production','Rehearse exact production and rollback artifacts without publishing','Verify actual production Cloudflare project and public domain match','Report verification-only mode'],
 'verify-authenticated-staging':['Verify authenticated staging deployment and anonymous denial'],
 'r2-test-connection':['Verify encrypted synthetic R2 upload, download and lock'],
 'db-test-connection':['Verify test DB credentials using a read-only query','Verify certificate and hostname before real backup']};
 return Object.entries(required).every(([name,steps])=>{
  const j=jobs.find(j=>j.name===name);
  return j?.conclusion==='success'&&steps.every(s=>j.steps?.some(x=>x.name===s&&x.conclusion==='success'))&&(name!=='staging'||j.steps?.some(x=>x.name==='Publish verified output to the fixed staging Pages project'&&x.conclusion==='skipped'));
 });
}
export function validStagingManifest(m,sha,version){
 return m?.version===sha&&m.profile==='ui-preview'&&m.releaseVersion===version&&m.stagingVersion===version&&m.stagingBuild?.run==='0'&&m.stagingBuild?.commit===sha.slice(0,8)&&/^[a-f0-9]{64}$/.test(m.indexSha256??'')&&/^[a-f0-9]{64}$/.test(m.entrySha256??'');
}
export function stagingManifestMatches(a,b,sha,version){
 return validStagingManifest(a,sha,version)&&validStagingManifest(b,sha,version)&&a.indexSha256===b.indexSha256&&a.entrySha256===b.entrySha256;
}
const repository='saaaaayan/kazu-no-tobira';
const positive=n=>Number.isSafeInteger(n)&&n>0;
const timestamp=s=>typeof s==='string'&&Number.isFinite(Date.parse(s));
const digest=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
export function trustedRun(r,sha){
 return r?.workflow_id===440279308&&r.path==='.github/workflows/staging-cloudflare.yml'&&r.repository?.full_name===repository&&r.head_repository?.full_name===repository&&r.head_sha===sha&&r.head_branch==='staging'&&r.event==='push'&&positive(r.id)&&positive(r.run_attempt)&&r.status==='completed'&&r.conclusion==='success';
}
export function trustedAuthJob(jobs,run,sha){
 if(!Array.isArray(jobs)||!stagingCiSucceeded(jobs)||!jobs.every(j=>j.run_id===run.id&&j.run_attempt===run.run_attempt&&j.head_sha===sha&&j.status==='completed'&&positive(j.id)))return null;
 const auth=jobs.filter(j=>j.name==='verify-authenticated-staging');
 const j=auth[0];
 return auth.length===1&&timestamp(j.started_at)&&timestamp(j.completed_at)&&Date.parse(j.started_at)<=Date.parse(j.completed_at)?j:null;
}
export function proofFromLog(log,job,deployment,completedAt,sha,version){
 if(typeof log!=='string'||log.length>262144||!timestamp(completedAt))return null;
 const lines=log.split(/\r?\n/).filter(l=>l.includes('PASS: authenticated staging verification '));
 if(lines.length!==1)return null;
 const match=/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z) PASS: authenticated staging verification (\{[^\r\n]+\})$/.exec(lines[0]);
 if(!match)return null;
 const observed=Date.parse(match[1]);
 if(!Number.isFinite(observed)||observed<Date.parse(completedAt)||observed<Date.parse(job.started_at)||observed>Date.parse(job.completed_at)+1000)return null;
 try{
  const p=JSON.parse(match[2]);
  if(Object.keys(p).sort().join(',')!=='checkId,deploymentPath,entrySha256,indexSha256,sha,version'||p.sha!==sha||p.version!==version||!digest(p.indexSha256)||!digest(p.entrySha256)||p.checkId!==deployment.checkId||p.deploymentPath!==deployment.deploymentPath)return null;
  return {indexSha256:p.indexSha256,entrySha256:p.entrySha256,observedAt:match[1]};
 }catch{return null;}
}
export function sameEvidence(a,b){
 return !!a&&!!b&&a.deployment.checkId===b.deployment.checkId&&a.deployment.deploymentPath===b.deployment.deploymentPath&&a.completedAt===b.completedAt&&a.runId===b.runId&&a.runAttempt===b.runAttempt&&a.jobId===b.jobId&&a.proof?.indexSha256===b.proof?.indexSha256&&a.proof?.entrySha256===b.proof?.entrySha256&&a.proof?.observedAt===b.proof?.observedAt&&!!a.proof&&!!b.proof;
}
// GitHub returns a short-lived URL for job logs. Never forward GH_TOKEN there.
export async function readJobLog(id,token,request=fetch){
 if(!positive(id)||!token)throw Error('Invalid job log request');
 try{
  let response=await request('https://api.github.com/repos/'+repository+'/actions/jobs/'+id+'/logs',{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json'},redirect:'manual',signal:AbortSignal.timeout(20000)});
  if(response.status===302){
   const u=new URL(response.headers.get('location'));
   if(u.protocol!=='https:'||u.username||u.password||u.port||!/^productionresultssa[a-z0-9]*\.blob\.core\.windows\.net$/.test(u.hostname))throw Error('Unexpected log storage host');
   response=await request(u,{redirect:'error',signal:AbortSignal.timeout(20000)});
  }
  if(!response.ok||!response.body)throw Error('Log unavailable');
  const reader=response.body.getReader();
  const chunks=[];let size=0;
  try{
   for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>262144)throw Error('Log too large');chunks.push(Buffer.from(value));}
  }finally{await reader.cancel().catch(()=>{});}
  return Buffer.concat(chunks).toString('utf8');
 }catch{throw Error('Authenticated staging job log unavailable');}
}
// Bind the build and deployment checks to the same immutable candidate/evidence.
export function promotionFingerprint(sha,tree,version,evidence){
 if(!/^[a-f0-9]{40}$/.test(sha)||!/^[a-f0-9]{40}$/.test(tree)||typeof version!=='string'||!sameEvidence(evidence,evidence))throw Error('Incomplete promotion identity');
 const e=evidence;
 return createHash('sha256').update(JSON.stringify([sha,tree,version,e.deployment.checkId,e.deployment.deploymentPath,e.completedAt,e.runId,e.runAttempt,e.jobId,e.proof.indexSha256,e.proof.entrySha256,e.proof.observedAt])).digest('hex');
}
export function requireProductionHead(env,localHead,currentMain){
 if(env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_REF!=='refs/heads/main'||!['build','deploy'].includes(env.PROMOTION_PHASE)||!/^[a-f0-9]{40}$/.test(env.GITHUB_SHA??'')||localHead!==env.GITHUB_SHA||currentMain!==env.GITHUB_SHA)throw Error('Production candidate is no longer the exact main head');
}
export function checkExpectedPromotion(phase,actual,expected){
 if(!digest(actual))throw Error('Invalid promotion fingerprint');
 if(phase==='deploy'&&(!digest(expected)||actual!==expected))throw Error('Promotion evidence changed since production build');
}
async function main(){
 const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
 const token=process.env.GH_TOKEN,repo=process.env.GITHUB_REPOSITORY;
 if((process.env.PROMOTION_PROFILE??'prototype')!=='prototype')throw Error('Formal production profile has not been verified by the matching staging build');
 if(repo!=='saaaaayan/kazu-no-tobira'||!token)throw Error('GitHub CI repository and read token required');
 const api=async path=>{try{const res=await fetch('https://api.github.com/repos/'+repo+'/'+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(20000)});if(!res.ok)throw Error('HTTP failure');return await res.json();}catch{throw Error('Promotion API check failed');}};
 const phase=process.env.PROMOTION_PHASE??'';
 const production=process.env.GITHUB_REF==='refs/heads/main'&&process.env.GITHUB_EVENT_NAME==='push';
 if(production!==['build','deploy'].includes(phase)||(!production&&phase))throw Error('Invalid promotion phase for workflow context');
 const checkMain=async()=>{if(production)requireProductionHead(process.env,git('rev-parse','HEAD'),(await api('branches/main')).commit.sha);};
 await checkMain();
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
  const deployment=deploymentEvidence(checks.check_runs??[],sha);
  if(!deployment)return null;
  const runs=await api('actions/workflows/staging-cloudflare.yml/runs?head_sha='+sha+'&branch=staging&event=push&per_page=100');
  const run=(runs.workflow_runs??[]).filter(r=>r.head_sha===sha&&r.head_branch==='staging'&&r.event==='push').sort((a,b)=>b.id-a.id)[0];
  if(!trustedRun(run,sha))return null;
  const jobs=await api('actions/runs/'+run.id+'/attempts/'+run.run_attempt+'/jobs?per_page=100');
  if(jobs.total_count!==jobs.jobs?.length)return null;
  const job=trustedAuthJob(jobs.jobs,run,sha);
  if(!job)return null;
  const completedAt=checks.check_runs.find(c=>c.id===deployment.checkId)?.completed_at;
  const proof=proofFromLog(await readJobLog(job.id,token),job,deployment,completedAt,sha,RELEASE_VERSION);
  return proof?{deployment,completedAt,runId:run.id,runAttempt:run.run_attempt,jobId:job.id,proof}:null;
 };
 do{
  const before=await evidence();
  if(before){
   const after=await evidence();
   if(!sameEvidence(before,after))throw Error('Staging candidate or authenticated deployment evidence changed');
   await checkMain();
   const fingerprint=promotionFingerprint(sha,staged.tree.sha,RELEASE_VERSION,after);
   checkExpectedPromotion(phase,fingerprint,process.env.EXPECTED_PROMOTION_EVIDENCE);
   if(phase==='build'){
    if(!process.env.GITHUB_OUTPUT)throw Error('Missing trusted workflow output');
    appendFileSync(process.env.GITHUB_OUTPUT,'promotion-evidence='+fingerprint+'\n');
   }
   console.log('Staging promotion tree, exact Cloudflare deployment and authenticated CI evidence verified: '+sha);return;
  }
  if(Date.now()>=deadline)break;
  console.log('Waiting for exact staging Git deployment and CI of '+sha);
  await new Promise(resolve=>setTimeout(resolve,15000));
 }while(Date.now()<deadline);
 throw Error('Exact staging candidate has no verified Cloudflare Git deployment and CI');
}
if(import.meta.main)await main();
