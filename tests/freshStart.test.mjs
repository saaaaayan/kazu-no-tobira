import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const {clearGuestDevice,guestDeviceKeys,guestDeviceKeyPrefixes}=await import('../src/domain/freshStart.ts');
const {stageDeckKey}=await import('../src/domain/stageDeck.ts');

const browser=names=>{
  const saved=new Map(names.map(name=>[name,'x']));
  return {saved,get length(){return saved.size;},key:index=>[...saved.keys()][index]??null,removeItem:name=>saved.delete(name)};
};
const kept=['kazu.learner.login.v1','kazu.learner.last-player.v1','kazu.learner.pending.v1','kazu-admin-login-v1',
  'kazu.checkBare','kazu.checkSmall','kazu-no-tobira:question-checks:v1','kazu-no-tobira:admin-review:v1','other-site-key'];

test('a fresh start forgets the guest and keeps logins and admin marks',()=>{
  const store=browser([...guestDeviceKeys,stageDeckKey('normal','toc.a'),stageDeckKey('test','toc.b')+':balanced',...kept]);
  clearGuestDevice(store);
  assert.deepEqual([...store.saved.keys()],kept);
});

// A new name kept on the device must be put on one side or the other here.
test('every name the game keeps on a device is either cleared or deliberately kept',()=>{
  const found=new Set();
  for(const file of readdirSync('src',{recursive:true}).filter(name=>/\.tsx?$/.test(name))){
    for(const [,name] of readFileSync('src/'+file,'utf8').matchAll(/['"](kazu(?:[.:]|-no-tobira:|-admin-|-refreshed-)[A-Za-z0-9.:_-]*)['"]/g))found.add(name);
  }
  const known=new Set([...guestDeviceKeys,...guestDeviceKeyPrefixes.map(prefix=>prefix),...kept,
    // Not records: a message channel between frames and a once-per-release reload mark.
    'kazu-learner-account-v1','kazu-refreshed-',
    // Style names of the admin screens.
    'kazu-admin-metric','kazu-admin-banner-art','kazu-admin-shell']);
  const unknown=[...found].filter(name=>!known.has(name)&&!guestDeviceKeyPrefixes.some(prefix=>name.startsWith(prefix)));
  assert.deepEqual(unknown,[]);
});

test('only a development build carries the fresh-start button',()=>{
  const build=readFileSync('scripts/export-ui-preview.mjs','utf8');
  assert.match(build,/EXPO_PUBLIC_KAZU_FRESH_START:local\?'1':'0'/);
  assert.match(build,/includes\('dev-fresh-start'\)!==Boolean\(local\)/);
  const app=readFileSync('src/FullAdventure.tsx','utf8');
  assert.match(app,/process\.env\.EXPO_PUBLIC_KAZU_FRESH_START === '1'\s*\? \(require\('\.\/components\/FreshStartButton'\)/);
  assert.doesNotMatch(app,/^import .*FreshStartButton/m);
});
