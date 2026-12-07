import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('title opens an in-page modal and keeps account tokens in the existing account page',()=>{
 const home=read('src/components/AdventureHome.tsx'),dialog=read('src/domain/learnerAccountDialog.ts'),account=read('account/screen.mjs');
 assert.match(home,/accountDialog.current=openLearnerAccountDialog\(register,setTitleAccountName\)/);
 assert.doesNotMatch(home,/window.location.assign\('\/account\//);
 assert.match(dialog,/document.createElement\('dialog'\)/);
 assert.match(dialog,/dialog.showModal\(\)/);
 assert.match(dialog,/frame.src=url/);
 assert.match(dialog,/fetch\('\/version\.json\?account_refresh='/);
 assert.match(dialog,/manifest\.learnerAccountVersioned!==true/);
 assert.match(dialog,/release\+'\/index\.html'/);
 assert.match(dialog,/entry\+'\?modal=1'/);
 assert.match(dialog,/event.origin!==origin\|\|event.source!==frame.contentWindow/);
 assert.match(account,/event.origin===location.origin&&event.source===window.parent&&event.data\?\.channel===dialogChannel/);
 assert.doesNotMatch(dialog,/access_token|refresh_token|Authorization|localStorage|sessionStorage/);
 assert.match(dialog,/updateLayout\(authenticated,event.data.titleBehind===true,authenticated&&/);
 assert.match(dialog,/if\(closed\|\|busy\|\|adventure\)return/);
 assert.match(account,/if\(!embeddedDialog\|\|busy\|\|progressPending\)return/);
 assert.match(account,/await logoutLearner\(\);\}finally\{show\('login'\);notifyDialog\(\{action:'close'\}\)/);
 assert.match(account,/frame.src=learnerTrialURL\(verified.start_grade\)/);
 assert.match(account,/saveLearnerProgress\(player,message.stageId/);
});

// The authenticated native dialog is in the top layer; an ordinary body marker
// cannot be drawn above it, even with a large z-index.
test('fullscreen account modal keeps the staging-only banner and reserves its height',()=>{
 const dialog=read('src/domain/learnerAccountDialog.ts'),build=read('scripts/build-staging-pages.mjs');
 assert.ok(dialog.includes("document.getElementById('kazu-staging-banner')?.cloneNode(true)"));
 assert.ok(dialog.includes("stagingMarker.removeAttribute('id')"));
 assert.ok(dialog.includes("dialog.prepend(stagingMarker)"));
 assert.ok(dialog.includes("stagingMarker.hidden=!full||titlePanel"));
 assert.ok(dialog.includes("if(!stagingMarker.hidden)frame.style.height='calc(100% - 32px)'"));
 assert.ok(build.includes('#kazu-staging-banner,.kazu-staging-dialog-banner{'));
 assert.ok(build.includes('.kazu-staging-dialog-banner[hidden]{display:none!important}'));
});
