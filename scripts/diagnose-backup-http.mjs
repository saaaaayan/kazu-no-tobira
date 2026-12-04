import {releaseClient} from './verify-web-release.mjs';
const site='https://game.kazu-no-tobira.com/';
const realFetch=globalThis.fetch;
function label(url){const u=new URL(url);return u.origin+u.pathname+(u.search?' [query omitted]':'');}
globalThis.fetch=async(input,options={})=>{
 const url=new URL(input);
 if(url.origin!==new URL(site).origin)throw Error('Unexpected request origin');
 const response=await realFetch(input,{...options,redirect:'manual',credentials:'omit'});
 const location=response.headers.get('location');
 let destination='';
 if(location){try{const dest=new URL(location,url);destination=dest.origin+(dest.origin===url.origin?dest.pathname:' [cross-origin path omitted]');}catch{destination='[invalid Location]';}}
 console.log('HTTP '+response.status+' '+label(url)+(location?' -> '+destination:''));
 if(response.status>=300&&response.status<400)throw Error('Redirect at '+url.pathname);
 return response;
};
try{
 const client=releaseClient(site);
 const manifest=await client.manifest();
 console.log('Current release: '+manifest.releaseVersion+' '+manifest.version+' '+manifest.profile);
 await client.verify(manifest.version,'ui-preview');
 console.log('Exact snapshot read passed');
}catch(e){console.log('Snapshot diagnosis: '+e.message);}
for(const path of ['version.json','','art-review/index.html','art-review/','account/index.html','account/','admin/']){
 try{const res=await globalThis.fetch(new URL(path,site),{cache:'no-store',signal:AbortSignal.timeout(8000)});await res.body?.cancel();}catch(e){console.log('Probe: '+e.message);}
}
