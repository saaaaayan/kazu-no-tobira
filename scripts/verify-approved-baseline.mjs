import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
export const manifestPath='docs/approved-baseline.json';
export function blobHash(bytes){return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');}
export function verifyFiles(manifest,read){
 if(manifest.schema!==1||!Array.isArray(manifest.files)||!manifest.files.length)throw Error('Invalid baseline');
 const errors=[],seen=new Set();
 for(const {path,blob} of manifest.files){
  if(!path||path.startsWith('/')||path.split('/').includes('..')||seen.has(path)||!/^[0-9a-f]{40}$/.test(blob))throw Error('Invalid baseline entry: '+path);
  seen.add(path);
  try{if(blobHash(read(path))!==blob)errors.push('Approved file changed: '+path);}
  catch{errors.push('Approved file missing: '+path);}
 }
 return errors;
}
export function verifyTransition(before,after){
 const errors=[],old=new Map(before.files.map(f=>[f.path,f.blob])),next=new Map(after.files.map(f=>[f.path,f.blob]));
 const prior=before.approvalHistory??[],history=after.approvalHistory??[];
 if(JSON.stringify(history.slice(0,prior.length))!==JSON.stringify(prior))errors.push('Approval history is append-only');
 const records=history.slice(prior.length).filter(r=>typeof r.userInstruction==='string'&&r.userInstruction.trim().length>=10&&typeof r.approvalReference==='string'&&r.approvalReference.trim().length>=5);
 for(const path of new Set([...old.keys(),...next.keys()])){
  const from=old.get(path)??null,to=next.get(path)??null;
  if(from!==to&&!records.some(r=>Array.isArray(r.changes)&&r.changes.some(c=>c.path===path&&c.from===from&&c.to===to)))errors.push('No approval record for '+path);
 }
 for(const key of ['baselineCommit','baselineRelease','approvedWorldMaps','characterReferences']){
  if(JSON.stringify(before[key])!==JSON.stringify(after[key])&&!records.some(r=>Array.isArray(r.referenceChanges)&&r.referenceChanges.includes(key)))errors.push('No approval record for '+key);
 }
 return errors;
}
export function countOutsideMaskChanges(original,edited,mask,width,height){
 const n=width*height;
 if(!Number.isSafeInteger(n)||n<=0||original.length!==n*4||edited.length!==n*4||mask.length!==n)throw Error('Image dimensions differ');
 let changed=0;
 for(let p=0;p<n;p++){
  if(mask[p])continue;
  const i=p*4;
  if(original[i]!==edited[i]||original[i+1]!==edited[i+1]||original[i+2]!==edited[i+2]||original[i+3]!==edited[i+3])changed++;
 }
 return changed;
}
function main(){
 const current=JSON.parse(readFileSync(manifestPath,'utf8'));
 const errors=verifyFiles(current,p=>readFileSync(p));
 if(process.env.GITHUB_EVENT_NAME==='pull_request'&&process.env.GITHUB_EVENT_PATH){
  const base=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8')).pull_request?.base?.sha;
  if(!/^[0-9a-f]{40}$/.test(base??''))throw Error('Missing PR base');
  if(execFileSync('git',['ls-tree',base,'--',manifestPath],{encoding:'utf8'}).trim()){
   const before=JSON.parse(execFileSync('git',['show',base+':'+manifestPath],{encoding:'utf8'}));
   errors.push(...verifyTransition(before,current));
  }
 }
 if(errors.length){errors.forEach(e=>console.error(e));process.exitCode=1;return;}
 console.log('Approved baseline: '+current.files.length+' protected files verified');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main();
