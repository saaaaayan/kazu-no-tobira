import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('guardian password rejection is specific; network, rate-limit and other failures are distinct',async()=>{
 const code=stripTypeScriptTypes(read('src/domain/learnerAccount.web.ts'),{mode:'strip'}).replace(/\bexport\s+/g,'');
 const queue=[new Response(JSON.stringify({access_token:'a',user:{id:'u'}})),new Response(JSON.stringify({account:{user_id:'u',membership:'free'},players:[]}))];
 const client=runInNewContext(code+';({loginLearner,unlockLearnerParent})',{crypto:globalThis.crypto,TextEncoder,AbortSignal,URLSearchParams,fetch:async()=>{const next=queue.shift();if(next instanceof Error)throw next;return next;}});
 await client.loginLearner('test@example.test','password');
 const failures=[
  [new Response(JSON.stringify({error:'保護者の認証ができませんでした。'}),{status:403}),/パスワードが正しくありません/],
  [new Response(JSON.stringify({error:'再ログインしてください。'}),{status:403}),/手続きができませんでした/],
  [new Response('{}',{status:429}),/少し時間をおいて/],
  [new Response('{}',{status:503}),/サーバーで一時的なエラー/],
  [new Error('offline'),/通信できませんでした/]
 ];
 for(const [response,expected] of failures){queue.push(response);await assert.rejects(client.unlockLearnerParent('wrong'),expected);}
 const grant='2000000000.'+'a'.repeat(64);
 queue.push(new Response(JSON.stringify({grant})));
 assert.equal(await client.unlockLearnerParent('correct'),grant);
});
test('guardian errors are displayed inside the form between password and submit, not at the viewport bottom',()=>{
 const html=read('account/index.html'),css=read('account/account.css'),source=read('account/screen.mjs');
 assert.match(html,/<form id="parent-auth-form">[\s\S]*?aria-describedby="parent-auth-error"[\s\S]*?<p id="parent-auth-error" role="alert" aria-atomic="true"><\/p><button type="submit">/);
 assert.match(css,/#parent-auth-error:empty\{display:none\}/);
 assert.match(css,/#parent-auth-error:not\(:empty\)\{color:#ffaaaa/);
 const nodes={'parent-auth':{hidden:false},'parent-auth-error':{textContent:''},'edit-player':{hidden:true},'edit-player-error':{textContent:''},'delete-account':{hidden:true},'delete-account-error':{textContent:''},'restart-adventure':{hidden:true},'delete-player':{hidden:true},'delete-player-error':{textContent:''},'pin-entry':{hidden:true},'pin-entry-error':{textContent:''}};
 const notice={textContent:'old',focused:false,focus(){this.focused=true;}};
 const report=runInNewContext(source.slice(source.indexOf('function report('),source.indexOf('async function run('))+';report',{byId:id=>nodes[id],notice,Error});
 report(new Error('パスワードが正しくありません。'));
 assert.equal(nodes['parent-auth-error'].textContent,'パスワードが正しくありません。');
 assert.equal(notice.textContent,'');assert.equal(notice.focused,false);
 nodes['parent-auth'].hidden=true;report(new Error('通信エラー'));
 assert.equal(notice.textContent,'通信エラー');assert.equal(notice.focused,true);
 nodes['edit-player'].hidden=false;report(new Error('変更エラー'));
 assert.equal(nodes['edit-player-error'].textContent,'変更エラー');assert.equal(notice.textContent,'');
 nodes['edit-player'].hidden=true;nodes['delete-player'].hidden=false;report(new Error('削除エラー'));
 assert.equal(nodes['delete-player-error'].textContent,'削除エラー');assert.equal(notice.textContent,'');
 nodes['delete-player'].hidden=true;nodes['pin-entry'].hidden=false;report(new Error('ひみつのパスワードエラー'));
 assert.equal(nodes['pin-entry-error'].textContent,'ひみつのパスワードエラー');assert.equal(notice.textContent,'');
 assert.match(source,/byId\('parent-auth-error'\).textContent=id==='parent-auth'\?message:''/);
 assert.match(source,/addEventListener\('input',\(\)=>\{byId\('parent-auth-error'\).textContent='';\}\)/);
});
