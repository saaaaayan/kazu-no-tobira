import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const {clearGuestDevice,guestDeviceKeys,guestDeviceKeyPrefixes,showFreshStart,freshStartPress,savedLoginKey}=await import('../src/domain/freshStart.ts');
const {stageDeckKey}=await import('../src/domain/stageDeck.ts');

const browser=names=>{
  const saved=new Map(names.map(name=>[name,'x']));
  return {saved,getItem:name=>saved.get(name)??null,get length(){return saved.size;},key:index=>[...saved.keys()][index]??null,removeItem:name=>saved.delete(name)};
};
const kept=['kazu.learner.login.v1','kazu.learner.last-player.v1','kazu.learner.pending.v1','kazu-admin-login-v1',
  'kazu:guest-activity-consent-v1','kazu.ownerDevice','kazu.device.mark.v1','kazu.device.kid.v1','kazu.checkBare','kazu.checkSmall','kazu-no-tobira:question-checks:v1','kazu-no-tobira:admin-review:v1','other-site-key'];

const guestNames=[...guestDeviceKeys,stageDeckKey('normal','toc.a'),stageDeckKey('test','toc.b')+':balanced'];
test('a fresh start forgets the guest and keeps logins, admin marks and the parent choice',()=>{
  const store=browser([...guestNames,...kept]);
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
    // Which boxes of the administrator's page are closed (AdminFold), one name per box.
    'kazu.admin.closed.',
    // Style names of the admin screens.
    'kazu-admin-metric','kazu-admin-banner-art','kazu-admin-shell']);
  const unknown=[...found].filter(name=>!known.has(name)&&!guestDeviceKeyPrefixes.some(prefix=>name.startsWith(prefix)));
  assert.deepEqual(unknown,[]);
});

const guest={guest:true,signedIn:false,accountName:null,savedLogin:false};
test('the button is for a guest only',()=>{
  assert.equal(showFreshStart(guest),true);
  assert.equal(showFreshStart({...guest,guest:false}),false,'an account or admin frame');
  assert.equal(showFreshStart({...guest,signedIn:true}),false,'a signed-in player');
  assert.equal(showFreshStart({...guest,accountName:''}),false,'a parent who has not chosen a child yet');
  assert.equal(showFreshStart({...guest,accountName:'たろう'}),false,'a chosen child');
  assert.equal(showFreshStart({...guest,savedLogin:true}),false,'a login kept on the device');
});

const press=(steps,names)=>{
  const store=browser(names);
  let step='closed',erased=false;
  for(const button of steps)({step,erased}=freshStartPress(step,button,()=>store));
  return {step,erased,left:[...store.saved.keys()]};
};
test('nothing is erased until both questions are answered',()=>{
  for(const steps of [['open'],['open','next'],['open','cancel'],['open','next','cancel'],['erase'],['open','erase'],['open','next','next']]){
    const result=press(steps,guestNames);
    assert.equal(result.erased,false,steps.join());
    assert.deepEqual(result.left,guestNames,steps.join());
  }
  assert.deepEqual(press(['open','next','erase'],guestNames),{step:'closed',erased:true,left:[]});
});
test('a login made in another tab stops the erasing',()=>{
  const names=[...guestNames,savedLoginKey];
  assert.deepEqual(press(['open','next','erase'],names).left,names);
});
test('the title screen asks through these rules',()=>{
  const home=readFileSync('src/components/AdventureHome.tsx','utf8');
  assert.match(home,/showFreshStart\(\{guest,signedIn,accountName:titleAccountName,savedLogin\}\)/);
  // Logging out happens inside the account frame: both ways of hearing about it.
  assert.match(home,/addEventListener\('storage',read\)/);
  assert.equal(home.match(/openLearnerAccountDialog\((?:false|register),setTitleAccountName\)/g).length,2);
  assert.match(home,/freshStartPress\(resetStep,press/);
  assert.doesNotMatch(home,/clearGuestDevice/);
  assert.match(readFileSync('src/FullAdventure.tsx','utf8'),/<AdventureHome [\s\S]*?guest=\{guest\}/);
});
