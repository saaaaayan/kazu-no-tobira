import test from 'node:test';
import assert from 'node:assert/strict';
import { askInstall, installLabel, installPlatform, installState, listenForInstall } from '../src/domain/installApp.ts';

const page = (standalone = false) => Object.assign(new EventTarget(), { navigator: {}, matchMedia: () => ({ matches: standalone }) });

test('the offer of the browser is kept, asked once, and the button goes away once added', async () => {
  const host = page();
  listenForInstall(host);
  assert.equal(installState(host), 'steps');
  let asked = 0;
  const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: async () => { asked++; } });
  host.dispatchEvent(offer);
  assert.equal(offer.defaultPrevented, true);
  assert.equal(installState(host), 'ready');
  await askInstall(host);
  await askInstall(host);
  assert.equal(asked, 1);
  assert.equal(installState(host), 'steps');
  host.dispatchEvent(new Event('appinstalled'));
  assert.equal(installState(host), 'added');
});

test('a game opened as an app offers nothing', () => {
  assert.equal(installState(page(true)), 'added');
});

test('the button names where the app goes', () => {
  assert.equal(installLabel('android'), 'ホーム画面に追加');
  assert.equal(installLabel('ios'), 'ホーム画面に追加');
  assert.equal(installLabel('computer'), 'デスクトップに追加');
});

test('the steps follow the device and browser', () => {
  assert.equal(installPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1'), 'ios');
  assert.equal(installPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari/605.1', 5), 'ios');
  assert.equal(installPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X) Version/18 Safari/605.1'), 'mac-safari');
  assert.equal(installPlatform('Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile Safari/537.36'), 'android');
  assert.equal(installPlatform('Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537.36 Edg/140'), 'computer');
  assert.equal(installPlatform('Mozilla/5.0 (Windows NT 10.0; rv:140.0) Firefox/140.0'), 'other');
});
