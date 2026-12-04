import {createHash} from 'node:crypto';
import {readFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildLearnerAccount} from './build-learner-account.mjs';
const site='https://game.kazu-no-tobira.com/';
const digest=b=>createHash('sha256').update(b).digest('hex');
const v=await (await fetch(site+'version.json',{redirect:'error'})).json();
const a=await (await fetch(site+'account/?release=a',{redirect:'error'})).text();
const b=await (await fetch(site+'account/?release=b',{redirect:'error'})).text();
const show=(x,y)=>{const l=x.split('\n'),r=y.split('\n');console.log('line counts '+l.length+' '+r.length);for(let i=0;i<Math.max(l.length,r.length);i++){if(l[i]!==r[i]){console.log('line '+(i+1)+' A '+(l[i]??'').slice(0,600));console.log('line '+(i+1)+' B '+(r[i]??'').slice(0,600));}}};
console.log('different responses '+digest(a)+' '+digest(b));
show(a,b);
const out=mkdtempSync(join(tmpdir(),'account-source-'));
buildLearnerAccount(out,{enabled:true,registrationTest:true,version:v.version,releaseVersion:v.releaseVersion});
const source=readFileSync(join(out,'account/index.html'),'utf8');
console.log('source length '+source.length+' hash '+digest(source)+' expected '+v.learnerAccountSha256['index.html']);
console.log('source vs delivered markers');
for(const [name,s] of [['source',source],['delivered',a]]){console.log(name+' '+JSON.stringify(s.match(/.{0,100}(?:__cf_email__|email-decode|cdn-cgi|nonce=|challenge-platform|data-cfemail|beacon\.min\.js).{0,200}/gi)||[]));}
