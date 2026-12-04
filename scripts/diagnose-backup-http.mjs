import {createHash} from 'node:crypto';
const site='https://game.kazu-no-tobira.com/';
const digest=b=>createHash('sha256').update(b).digest('hex');
const v=await (await fetch(site+'version.json',{redirect:'error'})).json();
console.log('manifest '+JSON.stringify({version:v.version,learnerAccountSha256:v.learnerAccountSha256,learnerAccountVersioned:v.learnerAccountVersioned,indexSha256:v.indexSha256}));
for(const base of ['', 'kazu-no-tobira/']){
 for(const path of ['account/','account/index.html','account/'+v.version+'/','account/'+v.version+'/index.html','account/account.css','account/screen.mjs','account/client.mjs']){
 for(const q of ['', '?release=diagnostic', '?modal=1']){
 try{const r=await fetch(site+base+path+q,{redirect:'manual',signal:AbortSignal.timeout(12000)});const bytes=Buffer.from(await r.arrayBuffer());const s=bytes.toString('utf8');console.log(JSON.stringify({path:base+path+q,status:r.status,type:r.headers.get('content-type'),location:r.headers.get('location'),length:bytes.length,sha256:digest(bytes),title:s.match(/<title>([^<]*)<\/title>/)?.[1],login:s.includes('id="login-form"'),game:s.includes('/_expo/static/js/web/')}));}catch(e){console.log(path+': '+e.message);}
 }
 }
}
