import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('staging same-origin release requests retain Cloudflare Access authentication without sending cookies to Supabase',()=>{
 for(const [path,count] of [['src/domain/learnerAccountDialog.ts',1],['account/screen.mjs',2]]){
  const source=read(path);
  const matches=source.split('\n').filter(l=>l.includes("fetch('/version.json?"));
  assert.equal(matches.length,count);
  for(const line of matches){assert.ok(line.includes("credentials:'same-origin'"));assert.ok(line.includes("redirect:'error'"));}
 }
 assert.match(read('src/domain/learnerAccount.web.ts'),/credentials:'omit'/);
});
