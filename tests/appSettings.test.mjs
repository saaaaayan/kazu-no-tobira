import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appSettings, settingsAnswer } from '../server/app-settings.mjs';
import { appLines, appText, applySettings, builtInSettings, noticesOn, readSettings } from '../src/domain/appSettings.ts';
import { naturalJapaneseSpeechText } from '../src/domain/japaneseSpeech.ts';

test('what the server holds is read whole, and the same revision is not sent again', () => {
  const first = settingsAnswer('');
  assert.deepEqual(readSettings(first.settings), readSettings(appSettings));
  assert.equal(readSettings(appSettings).notices.length, appSettings.notices.length);
  assert.deepEqual(settingsAnswer(first.revision), { revision: first.revision });
});

test('only known switches, plain text and notices without links are taken', () => {
  const read = readSettings({ features: { report: false, readAloud: 'no', other: false },
    notices: [{ id: 'a', title: 'お', body: 'https://example.com' }, { id: 'b', title: 'お知らせ', body: '本文', from: '2027-01-02', until: '2027-01-03' }],
    texts: { one: 'ことば', many: ['あ', 'い'], bad: 3, empty: [] }, readings: [['1こ', 'いっこ'], ['x']] });
  assert.deepEqual(read.features, { readAloud: true, report: false, notices: true });
  assert.deepEqual(read.notices.map(notice => notice.id), ['b']);
  assert.deepEqual(Object.keys(read.texts), ['one', 'many']);
  assert.equal(read.readings.length, 1);
  assert.deepEqual(readSettings(null), builtInSettings);
  assert.equal(noticesOn(read, new Date('2027-01-01T14:59:00Z')).length, 0);
  assert.equal(noticesOn(read, new Date('2027-01-01T15:00:00Z')).length, 1);
  assert.equal(noticesOn(read, new Date('2027-01-03T15:00:00Z')).length, 0);
});

test('a received sentence and reading replace the built-in ones', () => {
  applySettings(readSettings({ texts: { a: '新しい', b: ['ひとつ'] }, readings: [['九九', 'くく']] }));
  assert.equal(appText('a', '元'), '新しい');
  assert.equal(appText('b', '元'), '元');
  assert.deepEqual(appLines('b', ['元']), ['ひとつ']);
  assert.equal(naturalJapaneseSpeechText('九九を いう'), 'くくをいう');
  applySettings(builtInSettings);
  assert.equal(appText('a', '元'), '元');
});
