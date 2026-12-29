// Manual screen rollback: re-activate an earlier successful production deployment
// that Cloudflare still holds. Nothing is rebuilt or uploaded, and the database
// and Edge Functions are not touched.
import {appendFileSync} from 'node:fs';
import {api,canonicalRelease,checkPublicRoute} from './cloudflare-production-release.mjs';
import {waitForPublicRelease,probeCloudflareProject} from './wait-for-public-release.mjs';

const SHA=/^[a-f0-9]{40}$/;
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const MAX_PAGES=10;

export function requireRollbackContext(env){
 if(env.GITHUB_ACTIONS!=='true'||env.GITHUB_REPOSITORY!=='saaaaayan/kazu-no-tobira'||env.GITHUB_REF!=='refs/heads/main'||env.PRODUCTION_CLOUDFLARE_MIGRATION_ENABLED!=='true'||!env.CLOUDFLARE_API_TOKEN||!SHA.test(env.TARGET??'')||!SHA.test(env.CURRENT??'')||env.TARGET===env.CURRENT)throw Error('Production rollback context, token or target missing');
}

export function findDeployment(deployments,sha){
 return deployments.find(d=>ID.test(d?.id??'')&&d.environment==='production'&&d.latest_stage?.status==='success'&&d.deployment_trigger?.metadata?.commit_hash===sha&&(!d.deployment_trigger.metadata.branch||d.deployment_trigger.metadata.branch==='main'));
}

// Writes at most once, and only when production is still the release the operator saw.
export async function rollbackProduction({target,current,readCanonical,listPage,rollback,verify,log=console.log}){
 const before=await readCanonical();
 if(before.sha===target){await verify();log('Production already serves '+target);return;}
 if(before.sha!==current)throw Error('Active production differs from the release the operator confirmed; nothing changed');
 let found;
 for(let page=1;page<=MAX_PAGES&&!found;page++){
  const list=await listPage(page);
  if(!list.length)break;
  found=findDeployment(list,target);
 }
 if(!found)throw Error('No successful production deployment of the target remains; nothing changed');
 log('Restoring deployment '+found.id+' of '+target);
 await rollback(found.id);
 await verify();
}

async function main(){
 requireRollbackContext(process.env);
 const {TARGET:target,CURRENT:current,CLOUDFLARE_API_TOKEN:token}=process.env;
 const readCanonical=async()=>canonicalRelease(await api(token));
 let release;
 const verify=()=>waitForPublicRelease({diagnose:probeCloudflareProject,verify:async()=>{
  release=(await checkPublicRoute(target)).releaseVersion;
  if((await readCanonical()).sha!==target)throw Error('Cloudflare canonical production deployment is not the target yet');
 }});
 await rollbackProduction({target,current,readCanonical,verify,
  listPage:page=>api(token,'/deployments?env=production&page='+page),
  rollback:async id=>{await api(token,'/deployments/'+id+'/rollback','POST');}
 });
 const msg='Public Cloudflare game restored to '+release+' ('+target+'). Database and functions were not changed.';
 console.log(msg);
 if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,msg+'\n');
}
if(import.meta.main)await main();
