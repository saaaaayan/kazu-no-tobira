import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildIconFont, iconOf } from '../scripts/fixed-icon-font.mjs';

test('each mapped emoji has a picture, and unmapped marks stay as text', () => {
  const asked = [];
  const font = buildIconFont(number => { asked.push(number); return Buffer.from('image ' + number); });
  assert.equal(asked.length, new Set(Object.values(iconOf)).size);
  assert.equal(font.readUInt32BE(0), 0x00010000);
  assert.ok(font.includes(Buffer.from('sbix')));
  for (const mark of ['□', '●', '▲', '→']) assert.equal(iconOf[mark], undefined);
  assert.equal(iconOf['🔼'], 70);
  assert.equal(iconOf['🔴'], 7);
});

test('every mapped icon picture is in the repository and every web build uses them', () => {
  for (const number of new Set(Object.values(iconOf))) {
    const png = readFileSync('assets/fixed-icons/icon-' + String(number).padStart(2, '0') + '.png');
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
  }
  assert.match(readFileSync('scripts/export-ui-preview.mjs', 'utf8'), /if \(pages\) console\.log\('Fixed icons: '\+writeFixedIcons\(resolve\('assets\/fixed-icons'\)/);
});
