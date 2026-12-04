import {createHash} from 'node:crypto';
for(const site of ['https://game.kazu-no-tobira.com/','https://kazu-no-tobira-game.pages.dev/']){
 for(const path of ['version.json','']){
  try{const r=await fetch(site+path+'?release='+crypto.randomUUID(),{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(12000)});const bytes=Buffer.from(await r.arrayBuffer());let version;try{const v=JSON.parse(bytes.toString());version={sha:v.version,releaseVersion:v.releaseVersion,profile:v.profile};}catch{}
  console.log(JSON.stringify({site,path,status:r.status,location:r.headers.get('location'),sha256:createHash('sha256').update(bytes).digest('hex'),version,server:r.headers.get('server'),cache:r.headers.get('cf-cache-status')}));}catch(e){console.log(site+' '+e.message);}
 }
}
