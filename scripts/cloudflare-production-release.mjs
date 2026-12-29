// Fixed production Pages project. No write is permitted from a staging,
// diagnostic, or migration branch. Existing production secret is step-local.
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {readFileSync,appendFileSync} from 'node:fs';
import {releaseClient} from './verify-web-release.mjs';
import {waitForPublicRelease,probeCloudflareProject} from './wait-for-public-release.mjs';
import {RELEASE_VERSION} from '../src/releaseVersion.ts';
export const SITE='https://game.kazu-no-tobira.com/';
export const PROJECT_SITE='https://kazu-no-tobira-game.pages.dev/';
export const PROJECT='kazu-no-tobira-game';
const ACCOUNT='0d4d021296f42f2365405c4713f5de5c';
const SHA=/^[a-f0-9]{40}$/;
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export function requireProductionContext(env){
 if(env.GITHUB_ACTIONS!=='true'||env.GITHUB_REPOSITORY!=='saaaaayan/kazu-no-tobira'||env.GITHUB_REF!=='refs/heads/main'||env.RELEASE_PROFILE!=='prototype'||env.PRODUCTION_CLOUDFLARE_MIGRATION_ENABLED!=='true'||env.CLOUDFLARE_ACCOUNT_ID!==ACCOUNT||!env.CLOUDFLARE_API_TOKEN||!SHA.test(env.GITHUB_SHA??'')||!SHA.test(env.PREVIOUS??''))throw Error('Production release context, token or approved profile missing');
}
export function validateProject(project){
 if(project?.name!==PROJECT||project.production_branch!=='main'||!project.domains?.includes('game.kazu-no-tobira.com')||(project.subdomain&&project.subdomain!=='kazu-no-tobira-game.pages.dev'))throw Error('Cloudflare production project or domain differs from the fixed target');
 if(project.source){
  const c=project.source.config;
  if(!c||(c.deployments_enabled!==false&&(c.production_deployments_enabled!==false||c.preview_deployment_setting!=='none')))throw Error('Cloudflare automatic Git deployment must remain disabled');
 }
 return project;
}
export function canonicalRelease(project){
 const d=validateProject(project).canonical_deployment;
 const sha=d?.deployment_trigger?.metadata?.commit_hash;
 if(!d||d.environment!=='production'||!ID.test(d.id??'')||!SHA.test(sha??'')||(d.deployment_trigger.metadata.branch&&d.deployment_trigger.metadata.branch!=='main')||d.latest_stage?.status!=='success')throw Error('Cannot identify the exact previous successful production deployment');
 return {id:d.id,sha};
}
export async function checkPublicRoute(expected,expectedRelease){
 const [custom,project]=await Promise.all([releaseClient(SITE).manifest(),releaseClient(PROJECT_SITE).manifest()]);
 for(const m of [custom,project]){
  if(!SHA.test(m.version??'')||m.profile!=='ui-preview'||typeof m.releaseVersion!=='string'||(expected&&m.version!==expected)||(expectedRelease&&m.releaseVersion!==expectedRelease))throw Error('Cloudflare project/public manifest differs from expected release');
 }
 if(custom.version!==project.version||custom.releaseVersion!==project.releaseVersion||custom.indexSha256!==project.indexSha256||custom.entrySha256!==project.entrySha256)throw Error('Cloudflare project and public domain serve different manifests');
 return custom;
}
export async function api(token,path='',method='GET'){
 const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/pages/projects/'+PROJECT+path,{method,headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('Cloudflare '+method+' '+path+' failed with HTTP '+r.status);
 const b=await r.json();
 if(!b.success||!b.result)throw Error('Cloudflare '+method+' '+path+' did not return a successful result');
 return b.result;
}

// Purely orchestrate the approved change. No rollback if the previous deployment
// is still active; never overwrite an unrelated intervening deployment.
export async function publishWithRecovery({candidate,previous,readCanonical,verifyPrevious,deploy,verifyCandidate,rollback,log=console.log}){
 const before=await readCanonical();
 if(before.sha!==previous)throw Error('Active production changed since backup; stop before publication');
 await verifyPrevious();
 log('Verified rollback deployment '+before.id+' at '+before.sha);
 try{
  await deploy();
  await verifyCandidate();
  return;
 }catch(error){
  log('New production verification/deployment failed: '+error.message);
  const active=await readCanonical();
  if(active.id===before.id&&active.sha===before.sha){
   await verifyPrevious();
   throw Error('Publication failed; previous production remains verified',{cause:error});
  }
  if(active.sha!==candidate)throw Error('Production changed to an unrelated deployment; refusing to overwrite it',{cause:error});
  await rollback(before.id);
  await verifyPrevious();
  throw Error('New release failed; previous Cloudflare deployment restored and verified',{cause:error});
 }
}

async function main(){
 if(process.argv[2]==='--check-public-route'){
  const m=await checkPublicRoute();
  console.log('Verified Cloudflare project/public route at '+m.releaseVersion+' ('+m.version+')');
  return;
 }
 requireProductionContext(process.env);
 const env=process.env,candidate=env.GITHUB_SHA,previous=env.PREVIOUS,token=env.CLOUDFLARE_API_TOKEN;
 const artifact=resolve('.expo/pages-prototype');
 const manifest=JSON.parse(readFileSync(resolve(artifact,'version.json'),'utf8'));
 const recovery=JSON.parse(readFileSync(resolve('.expo/pages-prototype-previous','version.json'),'utf8'));
 if(manifest.version!==candidate||manifest.releaseVersion!==RELEASE_VERSION||manifest.profile!=='ui-preview'||recovery.version!==previous||recovery.profile!=='ui-preview')throw Error('Downloaded production/recovery manifest differs from approved SHA');
 const domain=await api(token,'/domains/game.kazu-no-tobira.com');
 if(domain.name!=='game.kazu-no-tobira.com'||domain.status!=='active')throw Error('Cloudflare production custom domain is not active');
 const readCanonical=async()=>canonicalRelease(await api(token));
 const verify=async(sha,releaseVersion)=>{
  const result=await releaseClient(SITE).verify(sha,'ui-preview',releaseVersion);
  await checkPublicRoute(sha,releaseVersion);
  const active=await readCanonical();
  if(active.sha!==sha)throw Error('Cloudflare canonical production deployment does not match verified HTTP SHA');
  return result;
 };
 const verifyPrevious=()=>waitForPublicRelease({verify:()=>verify(previous,recovery.releaseVersion),diagnose:probeCloudflareProject});
 const verifyCandidate=()=>waitForPublicRelease({verify:()=>verify(candidate,RELEASE_VERSION),diagnose:probeCloudflareProject});
 const cli=resolve(env.RUNNER_TEMP,'kazu-production-deploy','node_modules','.bin','wrangler');
 await publishWithRecovery({candidate,previous,readCanonical,verifyPrevious,verifyCandidate,
  deploy:()=>execFileSync(cli,['pages','deploy',artifact,'--project-name='+PROJECT,'--branch=main','--commit-hash='+candidate],{cwd:resolve(env.RUNNER_TEMP,'kazu-production-deploy'),stdio:'inherit',env,timeout:180000}),
  rollback:async id=>{if(!ID.test(id))throw Error('Invalid rollback ID');await api(token,'/deployments/'+id+'/rollback','POST');}
 });
 const msg='Public Cloudflare game verified at '+RELEASE_VERSION+' ('+candidate+')';
 console.log(msg);
 if(env.GITHUB_STEP_SUMMARY)appendFileSync(env.GITHUB_STEP_SUMMARY,msg+'\n');
}
if(import.meta.main)await main();
