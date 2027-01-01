import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {writeNotFoundPage} from '../scripts/not-found-page.mjs';

test('the build carries a top-level 404.html so missing files are not answered with the game page',()=>{
  const dir=mkdtempSync(join(tmpdir(),'kazu-404-'));
  try{
    writeNotFoundPage(dir);
    const html=readFileSync(join(dir,'404.html'),'utf8');
    assert.match(html,/<\/head><body[ >]/);
    assert.doesNotMatch(html,/<script/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
