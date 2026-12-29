import test from 'node:test';
import assert from 'node:assert/strict';
import { hasRuby, rubyBase, rubyReading, splitRuby } from '../src/domain/ruby.ts';
import { naturalJapaneseSpeechText } from '../src/domain/japaneseSpeech.ts';
import { displayMathParts } from '../src/domain/mathDisplayParts.ts';

const text = '｜数《かず》を ｜数《かぞ》えよう';

test('furigana markup splits into base and reading', () => {
  assert.deepEqual(splitRuby(text), [{ base: '数', reading: 'かず' }, { base: 'を ' }, { base: '数', reading: 'かぞ' }, { base: 'えよう' }]);
  assert.equal(rubyBase(text), '数を 数えよう');
  assert.equal(rubyReading(text), 'かずを かぞえよう');
});

test('text without the bar is left alone', () => {
  assert.equal(hasRuby('《こたえ》'), false);
  assert.deepEqual(splitRuby('《こたえ》'), [{ base: '《こたえ》' }]);
});

test('read-aloud says each word once', () => {
  assert.doesNotMatch(naturalJapaneseSpeechText(text), /[数｜《》]/u);
});

test('formula detection keeps the markup whole', () => {
  const parts = displayMathParts('｜数《かず》は 8+5 です。');
  assert.match(parts.map(part => part.text).join(''), /｜数《かず》/u);
});
