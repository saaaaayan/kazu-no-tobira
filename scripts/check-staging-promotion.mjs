// Check candidate tree and the actual staging publish job; never deploy from this script.
import {execFileSync} from 'node:child_process';
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const token=process.env.GH_TOKEN,repo=process.env.GITHUB_REPOSITORY;
// Staging currently exports the public prototype only. Never promote it as the formal paid/content profile.
if((process.env.PROMOTION_PROFILE??'prototype')!=='prototype')throw Error('Formal production profile has not been verified by the matching staging build');
if(repo!=='saaaaayan/kazu-no-tobira'||!token)throw Error('GitHub CI repository and read token required');
const api=async path=>{const res=await fetch('https://api.github.com/repos/'+repo+'/'+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(20000)});if(!res.ok)throw Error('Promotion API check failed: '+res.status);return res.json();};
const staging=await api('branches/staging'),sha=staging.commit.sha;
if(process.env.CANDIDATE_BRANCH&&process.env.CANDIDATE_BRANCH!=='staging')throw Error('Production PR must originate from staging');
if(process.env.CANDIDATE_SHA&&process.env.CANDIDATE_SHA!==sha)throw Error('Staging candidate changed');
const staged=await api('git/commits/'+sha);
if(git('rev-parse','HEAD^{tree}')!==staged.tree.sha)throw Error('Production or PR merge tree differs from current staging tree. Sync and retest staging.');
// PR verification can start alongside staging publication. Wait only in PR CI,
// and only for this exact candidate; production remains strictly fail-closed.
const deadline=Date.now()+(process.env.CANDIDATE_BRANCH==='staging'?12*60*1000:0);
let verified=false;
do {
 const current=await api('branches/staging');
 if(current.commit.sha!==sha)throw Error('Staging candidate changed during promotion verification');
 const runs=await api('actions/workflows/staging-cloudflare.yml/runs?head_sha='+sha+'&branch=staging&per_page=20');
 for(const run of runs.workflow_runs){
  if(run.head_sha!==sha||run.conclusion!=='success')continue;
  const jobs=await api('actions/runs/'+run.id+'/jobs');
  if(jobs.jobs.some(j=>j.conclusion==='success'&&j.steps.some(s=>s.name==='Publish verified output to the fixed staging Pages project'&&s.conclusion==='success'))){verified=true;break;}
 }
 if(verified)break;
 if(Date.now()>=deadline)break;
 console.log('Waiting for successful staging publication of '+sha);
 await new Promise(resolve=>setTimeout(resolve,15000));
} while(Date.now()<deadline);
if(!verified)throw Error('Exact staging candidate has no successful staging publication');
if((await api('branches/staging')).commit.sha!==sha)throw Error('Staging candidate changed before verification completed');
console.log('Staging promotion tree and deployment verified: '+sha);
