import test from 'node:test';
import assert from 'node:assert/strict';
import { markLabels } from '../src/domain/letterLabels.ts';

const boxed = text => [...markLabels(text).matchAll(/\ue100(.)\ue101/g)].map(m => m[1]);

test('記号の名前だけを四角にする', () => {
  assert.deepEqual(boxed('あ は 10の たばが 16こ、い は 4こ です。'), ['あ', 'い']);
  assert.deepEqual(boxed('「あ ＜ い」と（ア・イ・ウ）と、すいとう A'), ['あ', 'い', 'ア', 'イ', 'ウ', 'A']);
  assert.deepEqual(boxed('ア＝6、マット イは 9こ。あは 4、いが 6'), ['ア', 'イ', 'あ', 'い']);
  assert.deepEqual(boxed('1つの えが 1こ。あと 1こ。あかい ｜赤《あか》い いえ えを おおい アメ 3cm DL $A$'), []);
});
