import {cpSync,mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {stripTypeScriptTypes} from 'node:module';
export function buildLearnerAccount(target,{enabled=false,production=false}={}){
  if(!enabled)return false;
  if(!production)throw new Error('Live account pages are forbidden in the recordless prototype.');
  const out=resolve(target,'account');
  if(existsSync(out))throw new Error('Account route already exists.');
  mkdirSync(out,{recursive:true});
  for(const file of ['index.html','account.css','screen.mjs'])cpSync(new URL('../account/'+file,import.meta.url),resolve(out,file));
  const source=readFileSync(new URL('../src/domain/learnerAccount.web.ts',import.meta.url),'utf8');
  writeFileSync(resolve(out,'client.mjs'),stripTypeScriptTypes(source,{mode:'strip'}));
  return true;
}
if(import.meta.main)buildLearnerAccount(process.argv[2],{enabled:process.env.LEARNER_AUTH_READY==='true',production:process.argv[3]==='--production'});
