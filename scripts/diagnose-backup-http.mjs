import {resolveCname,resolve4} from 'node:dns/promises';
const hosts=['game.kazu-no-tobira.com','saaaaayan.github.io'];
for(const host of hosts)for(const [type,fn] of [['CNAME',resolveCname],['A',resolve4]])try{console.log(host+' '+type+' '+JSON.stringify(await fn(host)));}catch(e){console.log(host+' '+type+' '+e.code);}
for(const site of ['https://game.kazu-no-tobira.com/','https://game.kazu-no-tobira.com/kazu-no-tobira/','https://saaaaayan.github.io/kazu-no-tobira/']){
 for(const suffix of ['version.json','version.json?release='+crypto.randomUUID()]){
  try{
   const r=await fetch(site+suffix,{redirect:'manual',cache:'no-store',headers:{'Cache-Control':'no-cache','Pragma':'no-cache'},signal:AbortSignal.timeout(12000)});
   const headers=Object.fromEntries(['server','location','age','cf-cache-status','cache-control','etag','last-modified','x-cache','via','content-type'].map(k=>[k,r.headers.get(k)]));
   let version;try{const v=await r.json();version={sha:v.version,releaseVersion:v.releaseVersion,profile:v.profile};}catch{}
   console.log(JSON.stringify({url:site+suffix.split('?')[0],cacheBust:suffix.includes('?'),status:r.status,headers,version}));
  }catch(e){console.log(site+': '+e.message);}
 }
}
