const token=process.env.CLOUDFLARE_API_TOKEN;
if(!token)throw Error('Existing production API credential is unavailable');
console.log('Production publication variable enabled: '+(process.env.PRODUCTION_CLOUDFLARE_MIGRATION_ENABLED==='true'));
const base='https://api.cloudflare.com/client/v4/accounts/0d4d021296f42f2365405c4713f5de5c/pages/projects/kazu-no-tobira-game';
async function get(path){
 const r=await fetch(base+path,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('Read-only Cloudflare project query failed: HTTP '+r.status);
 const a=await r.json();if(!a.success||!a.result)throw Error('Read-only query did not succeed');return a.result;
}
const p=await get(''),d=p.canonical_deployment;
console.log('Fixed project metadata '+JSON.stringify({name:p.name,production_branch:p.production_branch,domains:p.domains,subdomain:p.subdomain,source:p.source?{type:p.source.type,production_deployments_enabled:p.source.config?.production_deployments_enabled,preview_deployment_setting:p.source.config?.preview_deployment_setting,deployments_enabled:p.source.config?.deployments_enabled}:null,canonical:d?{id:d.id,environment:d.environment,status:d.latest_stage?.status,branch:d.deployment_trigger?.metadata?.branch,sha:d.deployment_trigger?.metadata?.commit_hash}:null}));
const domain=await get('/domains/game.kazu-no-tobira.com');
console.log('Fixed custom domain metadata '+JSON.stringify({name:domain.name,status:domain.status}));
