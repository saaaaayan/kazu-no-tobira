import assert from 'node:assert/strict';
const backend='https://jxitjcfgavemddlbygzx.supabase.co/functions/v1/';
const allowed=['https://saaaaayan.github.io','https://game.kazu-no-tobira.com'];
const apis=['question-admin/session','guest-activity','learner-account'];
function check(path,origin,method='OPTIONS'){
 return fetch(backend+path,{method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),headers:{Origin:origin,...(method==='OPTIONS'?{'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization, apikey'}:{})}});
}
await Promise.all(apis.flatMap(path=>allowed.map(async origin=>{
 const r=await check(path,origin);
 assert.equal(r.status,204,path+' preflight '+origin);
 assert.equal(r.headers.get('Access-Control-Allow-Origin'),origin,path+' CORS '+origin);
 const anonymous=await check(path,origin,'GET');
 assert.equal(anonymous.status,401,path+' anonymous access must fail');
})));
await Promise.all(apis.map(async path=>{
 const r=await check(path,'https://example.com');
 assert.equal(r.status,403,path+' unrelated origin must fail');
}));
console.log('Verified hosted API preflight, authentication and origin boundaries for both game URLs.');
