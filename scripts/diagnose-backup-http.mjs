import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const host='game.kazu-no-tobira.com';
const probe='release-diagnostic-'+crypto.randomUUID();
for(const direct of [false,true]){
 for(const path of ['/version.json','/','/art-review/index.html','/account/index.html','/'+probe+'.json']){
  try{const args=['--silent','--show-error','--max-time','12','-H','Cache-Control: no-cache','-H','Accept-Encoding: identity','-D','-'];if(direct)args.push('--resolve',host+':443:185.199.108.153');
  const out=execFileSync('curl',[...args,'https://'+host+path+'?release='+crypto.randomUUID()],{encoding:'buffer',maxBuffer:1024*1024});const sep=out.indexOf('\r\n\r\n');if(sep<0)throw Error('Missing HTTP headers');
  const headers=out.subarray(0,sep).toString().split('\r\n').filter(x=>/^(HTTP|server:|location:|age:|cache-control:|etag:|x-cache:|via:|cf-cache-status:|content-type:|content-length:|last-modified:)/i.test(x));const body=out.subarray(sep+4);console.log(JSON.stringify({route:direct?'GitHub Pages direct':'public Cloudflare',path,headers,size:body.length,sha256:createHash('sha256').update(body).digest('hex'),md5:createHash('md5').update(body).digest('hex')}));
  }catch(e){console.log(path+' '+String(e.message).slice(0,300));}
 }
}
