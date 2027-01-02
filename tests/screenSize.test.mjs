import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseScreenSize, readScreenSize, screenSizeKey, screenViewport, subscribeScreenSize } from '../src/domain/screenSize.ts';
import { clearGuestDevice } from '../src/domain/freshStart.ts';

const memory = () => {
  const values = new Map();
  return {
    get length() { return values.size; },
    key: i => [...values.keys()][i] ?? null,
    getItem: k => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v),
    removeItem: k => values.delete(k),
  };
};

test('the screen size is the whole window until fixed is chosen, and is kept in the browser', () => {
  const store = memory();
  let changes = 0;
  const stop = subscribeScreenSize(() => changes++);
  assert.equal(readScreenSize(store), 'fit');
  chooseScreenSize('fixed', store);
  assert.equal(readScreenSize(store), 'fixed');
  assert.equal(changes, 1);
  clearGuestDevice(store);
  assert.equal(store.getItem(screenSizeKey), null);
  stop();
});

test('a browser that refuses storage keeps the choice while the page is open', () => {
  const refused = { getItem() { throw new Error('refused'); }, setItem() { throw new Error('refused'); } };
  chooseScreenSize('fixed', refused);
  assert.equal(readScreenSize(refused), 'fixed');
  chooseScreenSize('fit', memory());
  assert.equal(readScreenSize(memory()), 'fit');
});

test('fixed is a phone inside a large window and never larger than a small one', () => {
  assert.deepEqual(screenViewport({ width: 1440, height: 900 }, true), { width: 390, height: 780 });
  assert.deepEqual(screenViewport({ width: 360, height: 620 }, true), { width: 360, height: 620 });
  assert.deepEqual(screenViewport({ width: 1440, height: 900 }, false), { width: 1440, height: 900 });
});
