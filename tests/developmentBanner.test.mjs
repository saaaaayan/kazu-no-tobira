import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addDevelopmentBanner } from '../scripts/development-banner.mjs';

test('development pages show the environment strip; only the local-dev export adds it',()=>{
  const root=mkdtempSync(join(tmpdir(),'kazu-banner-')),version='a'.repeat(40);
  try{
    const files=['index.html','admin/index.html','account/index.html','account/'+version+'/index.html'];
    for(const file of files){
      mkdirSync(join(root,file,'..'),{recursive:true});
      writeFileSync(join(root,file),'<html><head></head><body><main></main></body></html>');
    }
    addDevelopmentBanner(root,version,'1.2.3');
    for(const file of files)assert.match(readFileSync(join(root,file),'utf8'),/開発環境 ／ ver\. 1\.2\.3/);
    assert.match(readFileSync(join(root,'index.html'),'utf8'),/<body class="kazu-staging-game">/);
    const exporter=readFileSync('scripts/export-ui-preview.mjs','utf8');
    assert.match(exporter,/if \(local\) \{\s+localizePreview\([^)]*\);\s+addDevelopmentBanner\(/);
    assert.equal(exporter.match(/addDevelopmentBanner\(/g).length,1);
  }finally{rmSync(root,{recursive:true,force:true});}
});
