import {execFileSync} from 'node:child_process';
import {resolve4} from 'node:dns/promises';
const host='game.kazu-no-tobira.com';
const ips=await resolve4('saaaaayan.github.io');
for(const ip of ips){
 for(const path of ['/version.json','/kazu-no-tobira/version.json']){
  try{const out=execFileSync('curl',['--silent','--show-error','--max-time','12','--resolve',host+':443:'+ip,'-D','-','https://'+host+path+'?release='+crypto.randomUUID()],{encoding:'utf8'});const sep=out.indexOf('\r\n\r\n');const headers=out.slice(0,sep).split('\r\n').filter(x=>/^(HTTP|server:|location:|age:|cache-control:|etag:|x-cache:|via:)/i.test(x));let version;try{const v=JSON.parse(out.slice(sep+4));version={sha:v.version,releaseVersion:v.releaseVersion,profile:v.profile}}catch{}console.log(JSON.stringify({ip,path,headers,version}));}catch(e){console.log(ip+' '+path+' '+String(e.message).slice(0,300));}
 }
}
