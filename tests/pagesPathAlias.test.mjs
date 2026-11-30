import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {addLegacyPathAlias} from '../scripts/pages-path-alias.mjs';
test('custom domain root and legacy path have identical public files',()=>{
 const dir=mkdtempSync(resolve(tmpdir(),'kazu-alias-'));
 try{
  mkdirSync(resolve(dir,'admin'));mkdirSync(resolve(dir,'_expo'));
  for(const p of ['index.html','admin/index.html','_expo/entry.js','version.json'])writeFileSync(resolve(dir,p),p);
  addLegacyPathAlias(dir);addLegacyPathAlias(dir);
  for(const p of ['index.html','admin/index.html','_expo/entry.js','version.json'])assert.equal(readFileSync(resolve(dir,'kazu-no-tobira',p),'utf8'),p);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
