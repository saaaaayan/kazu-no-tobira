import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const code=stripTypeScriptTypes(read('src/domain/learnerAccount.web.ts'),{mode:'strip'}).replace(/\bexport\s+/g,'');
const key='kazu.learner.login.v1';
const account={account:{user_id:'test',membership:'free'},players:[]};
function environment(){
 const data=new Map(),calls=[],queue=[];
 let clock=Date.now(),pending=Promise.resolve();
 const localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const locks={request:(_key,fn)=>{const next=pending.then(fn);pending=next.catch(()=>{});return next;}};
 const globals={window:{localStorage},navigator:{locks},Date:class extends Date{static now(){return clock;}},crypto:globalThis.crypto,TextEncoder,AbortSignal,URLSearchParams,fetch:async(url,options)=>{
   calls.push({url,options});assert.ok(queue.length,'unexpected fetch '+url);
   const next=queue.shift();if(next instanceof Error)throw next;
   return new Response(JSON.stringify(next.body??{}),{status:next.status??200});
 }};
 const open=()=>runInNewContext(code+';({loginLearner,restoreLearner,keepLearnerLoginAlive,logoutLearner,learnerSignedIn,hasSavedLearnerLogin,loadLearnerProgress,learnerSessionWasReplaced,discardReplacedLearnerLogin,changeLearnerPassword})',{...globals});
 return {open,data,calls,queue,advance:ms=>clock+=ms,enqueue:(...bodies)=>queue.push(...bodies.map(body=>({body})))};
}
const tokens=(n,expires_in=3600)=>({access_token:'access.test.'+n,refresh_token:'refresh-'+n,expires_in,user:{id:'test'}});
test('reload restores account and rotates only the refresh credential, with no stored passwords or access tokens',async()=>{
 const e=environment(),a=e.open();
 e.enqueue(tokens(1),account);await a.loginLearner('test@example.test','oldpassword');
 const saved=JSON.parse(e.data.get(key));assert.deepEqual(Object.keys(saved).sort(),['generation','refreshToken']);
 assert.equal(saved.refreshToken,'refresh-1');
 assert.doesNotMatch(e.data.get(key),/oldpassword|test@example|access.test/);
 const b=e.open();e.enqueue(tokens(2),account);
 assert.deepEqual(await b.restoreLearner(),account);
 assert.equal(JSON.parse(e.data.get(key)).refreshToken,'refresh-2');
 assert.equal(JSON.parse(e.calls.at(-2).options.body).refresh_token,'refresh-1');
 assert.equal(e.calls.at(-1).options.headers.Authorization,'Bearer access.test.2');
 e.advance(3600000);
 e.enqueue(tokens(3),{progress:[]});await a.loadLearnerProgress('player');
 assert.equal(JSON.parse(e.calls.at(-2).options.body).refresh_token,'refresh-2');
 assert.equal(e.calls.at(-1).options.headers.Authorization,'Bearer access.test.3');
 assert.equal(e.queue.length,0);
});
test('temporary network errors and rate limits preserve login and retry safely',async()=>{
 const e=environment(),a=e.open();
 e.enqueue(tokens(1),account);await a.loginLearner('test@example.test','oldpassword');
 const b=e.open();e.queue.push(new Error('offline'));
 await assert.rejects(b.restoreLearner(),/通信/);
 assert.equal(b.hasSavedLearnerLogin(),true);
 assert.equal(b.learnerSignedIn(),true);
 e.queue.push({status:503});await assert.rejects(b.restoreLearner(),/一時的/);
 e.queue.push({status:429});await assert.rejects(b.restoreLearner(),/時間/);
 e.enqueue(tokens(2),account);assert.deepEqual(await b.restoreLearner(),account);
 e.queue.push({status:401});e.enqueue(tokens(3),{progress:[]});
 await b.loadLearnerProgress('player');
 assert.equal(e.calls.at(-1).options.headers.Authorization,'Bearer access.test.3');
 assert.equal(e.queue.length,0);
});
test('multiple tabs serialize rotating refreshes and logout invalidates the browser record',async()=>{
 const e=environment(),a=e.open();e.enqueue(tokens(1),account);await a.loginLearner('test@example.test','oldpassword');
 const b=e.open(),c=e.open();
 // Initialize requests may overlap refreshes, so dispatch the restore test
 // sequentially, then test simultaneous refreshes without account reads.
 e.enqueue(tokens(2),account);await b.restoreLearner();
 e.enqueue(tokens(3),account);await c.restoreLearner();
 e.advance(3600000);e.enqueue(tokens(4),tokens(5));
 await Promise.all([b.keepLearnerLoginAlive(),c.keepLearnerLoginAlive()]);
 assert.deepEqual(e.calls.slice(-2).map(c=>JSON.parse(c.options.body).refresh_token),['refresh-3','refresh-4']);
 e.enqueue({});await c.logoutLearner();
 assert.equal(e.data.has(key),false);
 assert.equal(b.learnerSessionWasReplaced(),true);
 b.discardReplacedLearnerLogin();assert.equal(b.learnerSignedIn(),false);
 assert.equal(await e.open().restoreLearner(),null);
 assert.equal(e.queue.length,0);
});
test('explicitly revoked credentials require login; transient errors never erase them',async()=>{
 const e=environment(),a=e.open();e.enqueue(tokens(1),account);await a.loginLearner('test@example.test','oldpassword');
 const b=e.open();e.queue.push({status:400,body:{error_code:'refresh_token_not_found'}});
 assert.equal(await b.restoreLearner(),null);
 assert.equal(e.data.has(key),false);
 assert.equal(b.learnerSignedIn(),false);
});
test('title auto-opens account on return and reconnect screen retries rather than requesting credentials',()=>{
 const home=read('src/components/AdventureHome.tsx'),screen=read('account/screen.mjs'),html=read('account/index.html');
 assert.match(home,/window.localStorage.getItem\('kazu.learner.login.v1'\)/);
 assert.match(screen,/callback.type==='none'&&hasSavedLearnerLogin\(\)/);
 assert.match(screen,/void run\(restoreAccount\)/);
 assert.match(screen,/window.addEventListener\('online'/);
 assert.match(screen,/setInterval\(\(\)=>void maintainLogin\(\),30000\)/);
 assert.match(html,/id="restore-login"/);
 assert.match(html,/id="retry-restore"/);
 assert.match(screen,/if\(!byId\('restore-login'\).hidden\|\|hasSavedLearnerLogin\(\)\)\{notifyDialog\(\{action:'close'\}\);return;\}/);
});

test('normal session restoration hides reconnect controls and opens a single player without flashing the selector',()=>{
 const html=read('account/index.html'),css=read('account/account.css'),screen=read('account/screen.mjs');
 assert.match(html,/class="restore-loading" role="status"/);
 assert.match(html,/class="restore-retry">[\s\S]*?id="retry-restore"/);
 assert.match(css,/body.account-busy \.restore-retry\{display:none\}/);
 assert.match(css,/body.account-busy \.restore-loading\{display:flex/);
 assert.match(screen,/classList.toggle\('account-busy',value\)/);
 assert.match(screen,/if\(autoLaunch&&result.players.length===1\)\{await launchPlayer\(result.players\[0\]\);return;\}\s*show\('players'\)/);
});
