// Read-only probe for the Access-protected staging custom domain.
// Activated by reviewed integration into staging after service identity setup.
import {releaseClient} from './verify-web-release.mjs';
import {validStagingManifest,stagingManifestMatches,deploymentEvidence} from './check-staging-promotion.mjs';
import {RELEASE_VERSION} from '../src/releaseVersion.ts';
export async function verifyAuthenticatedStaging(sha,version,credentials){
 if(!/^[a-f0-9]{40}$/.test(sha)||typeof version!=='string')throw Error('Invalid staging candidate');
 if(!credentials)throw Error('Staging Access credentials required');
 const client=releaseClient('https://test-game.kazu-no-tobira.com/',{accessCredentials:credentials});
 const before=await client.manifest();
 if(!validStagingManifest(before,sha,version))throw Error('Staging manifest does not identify candidate');
 const actual=await client.verify(sha,'ui-preview',version);
 if(!stagingManifestMatches(before,actual.version,sha,version)||!actual.index.toString('utf8').includes('id="kazu-staging-banner"'))throw Error('Staging bytes or environment marker differ');
 const after=await client.manifest();
 if(!stagingManifestMatches(before,after,sha,version))throw Error('Staging changed during authenticated verification');
 return {sha,version,indexSha256:after.indexSha256,entrySha256:after.entrySha256};
}
// Run only on a trusted staging push, after the exact Cloudflare deployment.
export async function verifyStagingDeployment({sha,version,credentials,evidence,anonymous,verify=verifyAuthenticatedStaging,now=Date.now,delay=ms=>new Promise(r=>setTimeout(r,ms))}){
 const deadline=now()+12*60*1000;
 let before;
 do{
  before=await evidence();
  if(before)break;
  if(now()>=deadline)throw Error('Exact Cloudflare staging deployment not ready');
  await delay(15000);
 }while(true);
 if(!await anonymous())throw Error('Anonymous staging access was not denied');
 const result=await verify(sha,version,credentials);
 const after=await evidence();
 if(!after||after.checkId!==before.checkId||after.deploymentPath!==before.deploymentPath)throw Error('Staging deployment changed during authenticated verification');
 if(!await anonymous())throw Error('Anonymous staging access was not denied after verification');
 return {...result,...before};
}
export async function anonymousAccessDenied(){
 let response;
 try{response=await fetch('https://test-game.kazu-no-tobira.com/version.json',{cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(7000)});}catch{throw Error('Anonymous staging request failed');}
 if([401,403].includes(response.status))return true;
 if(response.status!==302)return false;
 try{return new URL(response.headers.get('location')).origin==='https://royal-cherry-cc83.cloudflareaccess.com';}catch{return false;}
}
// Fixed endpoints and fixed diagnostics for all authenticated evidence failures.
export async function fetchDeploymentEvidence(sha,token,request=fetch){
 if(!/^[a-f0-9]{40}$/.test(sha)||!token)throw Error('Exact staging SHA and read token required');
 const api=async(path)=>{
  try{
   const response=await request('https://api.github.com/repos/saaaaayan/kazu-no-tobira/'+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(20000)});
   if(!response.ok)throw Error('HTTP failure');
   return await response.json();
  }catch{throw Error('GitHub deployment evidence request failed');}
 };
 const branch=await api('branches/staging');
 if(branch?.commit?.sha!==sha)throw Error('Staging candidate changed');
 const checks=await api('commits/'+sha+'/check-runs?filter=latest&per_page=100');
 try{
  if(!Array.isArray(checks?.check_runs))throw Error('Invalid evidence');
  return deploymentEvidence(checks.check_runs,sha);
 }catch{throw Error('GitHub deployment evidence validation failed');}
}
if(import.meta.main){
 if(process.env.GITHUB_EVENT_NAME!=='push'||process.env.GITHUB_REF!=='refs/heads/staging'||process.env.GITHUB_REPOSITORY!=='saaaaayan/kazu-no-tobira')throw Error('Authenticated staging probe is restricted to staging push CI');
 const sha=process.env.GITHUB_SHA,token=process.env.GH_TOKEN;
 if(!/^[a-f0-9]{40}$/.test(sha)||!token)throw Error('Exact staging SHA and read token required');
 const credentials={clientId:process.env.STAGING_ACCESS_CLIENT_ID,clientSecret:process.env.STAGING_ACCESS_CLIENT_SECRET};
 if(!credentials.clientId||!credentials.clientSecret)throw Error('Staging Access credentials required');
 const evidence=()=>fetchDeploymentEvidence(sha,token);
 const result=await verifyStagingDeployment({sha,version:RELEASE_VERSION,credentials,evidence,anonymous:anonymousAccessDenied});
 console.log('PASS: authenticated staging verification '+JSON.stringify(result));
}
