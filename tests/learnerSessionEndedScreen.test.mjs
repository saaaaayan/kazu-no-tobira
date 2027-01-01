import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('an action that finds the sign-in ended shows the login screen with the reason; other errors stay put',async()=>{
 const source=readFileSync(new URL('../account/screen.mjs',import.meta.url),'utf8');
 const run=source.slice(source.indexOf('async function run(fn){'),source.indexOf('function password(fields){'));
 class LearnerSessionEnded extends Error{}
 const shown=[],reported=[];
 const node={textContent:'',hidden:true};
 const context={busy:false,setBusy(){},notice:node,byId:()=>node,LearnerSessionEnded,show:id=>shown.push(id),report:error=>reported.push(error.message)};
 const call=runInNewContext(run+';run',context);
 await call(async()=>{throw new Error('other');});
 assert.deepEqual(shown,[]);
 await call(async()=>{throw new LearnerSessionEnded('ended');});
 assert.deepEqual(shown,['login']);
 assert.deepEqual(reported,['other','ended']);
});
