import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RELEASE_STAGE, releaseNotice } from '../src/releaseStage.ts';

test('the release band shows the stage, then nothing but the version once released',()=>{
  const account={account:true,guestSaveFailed:false},guest={account:false,guestSaveFailed:false},failed={account:false,guestSaveFailed:true};
  assert.equal(RELEASE_STAGE,'prototype');
  assert.equal(releaseNotice(account),'試作版');
  assert.equal(releaseNotice(account,'beta'),'β版');
  assert.equal(releaseNotice(account,'released'),'');
  assert.equal(releaseNotice(guest),'試作版・記録はこの端末だけに保存します');
  assert.equal(releaseNotice(guest,'released'),'');
  assert.equal(releaseNotice(failed,'released'),'この端末では記録を保存できません');
});

test('says that the server also keeps the record where it does', () => {
  assert.match(releaseNotice({account:false,guestSaveFailed:false,server:true}), /サーバー/);
});
