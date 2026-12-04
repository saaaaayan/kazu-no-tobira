import {createHash} from 'node:crypto';
const site='https://game.kazu-no-tobira.com/';
const digest=b=>createHash('sha256').update(b).digest('hex');
const v=await (await fetch(site+'version.json',{redirect:'error'})).json();
console.log('manifest '+JSON.stringify({version:v.version,releaseVersion:v.releaseVersion,approvedEulerHeroSha256:v.approvedEulerHeroSha256,responsiveWorldMapSha256:v.responsiveWorldMapSha256}));
const index=await (await fetch(site,{redirect:'error'})).text();
const path=index.match(/<script\b[^>]*\bsrc="([^"]*\/_expo\/static\/js\/web\/[^"]+\.js)"/)?.[1];
const js=await (await fetch(new URL(path,site),{redirect:'error'})).text();
for(const m of js.matchAll(/euler-math-title|kazu-title-portrait-20261203/g))console.log('bundle context '+js.slice(Math.max(0,m.index-150),m.index+220));
for(const base of ['', 'kazu-no-tobira/']){
 for(const f of ['assets/euler-math-title.4bf5b77b1ad424a39b890b41ef750674.png','assets/kazu-title-portrait-20261203.1e524b9627c3568a787b567c04d2f364.webp','world-map-approved-20261122.png','world-map-rich-20261123.png']){
 try{const r=await fetch(site+base+f+'?release=diagnostic',{redirect:'manual',headers:{'Accept-Encoding':'identity'},signal:AbortSignal.timeout(15000)});const bytes=Buffer.from(await r.arrayBuffer());console.log(JSON.stringify({path:base+f,status:r.status,type:r.headers.get('content-type'),location:r.headers.get('location'),length:bytes.length,magic:bytes.subarray(0,12).toString('hex'),sha256:digest(bytes)}));}catch(e){console.log(base+f+': '+e.message);}
 }
}
