const token=process.env.GH_TOKEN;
const base='https://api.github.com/repos/saaaaayan/kazu-no-tobira/';
for(const path of ['environments/production-cloudflare-migration','environments/production-cloudflare-migration/deployment-branch-policies','environments/production-cloudflare-migration/secrets','environments/production-cloudflare-migration/variables']){
 try{
  const r=await fetch(base+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!r.ok){console.log(path+' HTTP '+r.status);continue;}
  const a=await r.json();let out;
  if(path.endsWith('branch-policies'))out={rules:a.branch_policies?.map(x=>({name:x.name,type:x.type}))};
  else if(path.endsWith('secrets'))out={names:a.secrets?.map(x=>x.name)};
  else if(path.endsWith('variables'))out={migrationEnabled:a.variables?.find(x=>x.name==='PRODUCTION_CLOUDFLARE_MIGRATION_ENABLED')?.value==='true',names:a.variables?.map(x=>x.name)};
  else out={name:a.name,branchPolicy:a.deployment_branch_policy,protectionRules:a.protection_rules?.map(x=>x.type)};
  console.log(path+' '+JSON.stringify(out));
 }catch(e){console.log(path+' '+e.message);}
}
