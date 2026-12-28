import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIconFont, iconOf } from '../scripts/dev-icon-font.mjs';

test('each mapped emoji has a picture, and unmapped marks stay as text', () => {
  const asked = [];
  const font = buildIconFont(number => { asked.push(number); return Buffer.from('image ' + number); });
  assert.equal(asked.length, new Set(Object.values(iconOf)).size);
  assert.equal(font.readUInt32BE(0), 0x00010000);
  assert.ok(font.includes(Buffer.from('sbix')));
  for (const mark of ['□', '●', '▲', '→', '🔼']) assert.equal(iconOf[mark], undefined);
  assert.equal(iconOf['🔵'], 39);
  assert.equal(iconOf['🔴'], 7);
});
