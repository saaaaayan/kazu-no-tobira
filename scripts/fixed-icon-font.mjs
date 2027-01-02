// Fixed icons (K50): the app's emoji are drawn with them by packing the pictures into a
// colour bitmap font (sbix), so no screen or question has to change. The pictures are in
// assets/fixed-icons and every web build (development, test and production) uses them.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Emoji (or symbol) to icon number. Left out on purpose: the plain marks used in sums and
// figures (□●▲■○△→←▼◇◆).
export const iconOf = {
  '🍎': 1, '🚗': 2, '🧸': 3, '🎈': 4, '🍓': 5, '⭐': 6, '🌟': 6, '★': 6, '🔴': 7, '🍌': 9, '🍊': 10, '🍇': 11,
  '🍒': 160, '🍪': 13, '🍩': 14, '🍬': 15, '🚃': 16, '🚂': 17, '✈': 18, '🚀': 19, '🏠': 20, '🎁': 21, '🌙': 22,
  '🍽': 23, '🌼': 24, '🌸': 25, '🍀': 26, '💧': 27, '🐻': 28, '🐰': 29, '🐱': 30, '🐶': 31, '🐦': 32, '🐤': 33,
  '🐸': 34, '🐟': 35, '🐢': 36, '🦋': 37, '🐞': 38, '🔵': 39, '🟢': 40, '🟡': 41, '🟣': 42, '🟥': 43, '🟦': 44,
  '🔺': 45, '🔼': 70, '❤': 46, '♥': 46, '✓': 47, '✅': 47, '✕': 48, '💡': 49, '🔒': 50, '🏅': 51, '📚': 52, '📝': 53,
  '🔊': 54, '♪': 55, '⚔': 56, '✨': 57, '✦': 57, '🌱': 58, '🌲': 59, '🌊': 60, '🏰': 61, '♜': 62, '🧭': 63,
  // 71-158 (T20270102-K40-04). Only the pictures the app uses are packed, to keep the font small; add a line here
  // when a screen starts using another. 93 and 156 carry a red cross; the owner said to use them (2027-01-02).
  '🍰': 71, '🥚': 72, '🍙': 73, '🦆': 74, '🐠': 75, '🕊': 76, '✏': 77, '🖍': 78, '⚽': 79, '📘': 80, '🌰': 81, '🐚': 82, '🧒': 83, '🛶': 84, '🚲': 85, '🧴': 86, '🫖': 87, '🍾': 88, '🌳': 89, '🏫': 90, '🏪': 91, '🚉': 92, '🏣': 94, '🏥': 93, '🚑': 156, '🏺': 159,
  '🥛': 144, '🧺': 146, '📦': 147, '🛍': 148, '🥣': 149,
  // Colored candy, flower, star and heart (161-176), on private-use characters (src/domain/countingTokens.ts).
  ...Object.fromEntries(Array.from({ length: 16 }, (_, i) => [String.fromCodePoint(0xe000 + i), 161 + i])),
  '☁': 64, '🪄': 65, '📈': 66, '🔮': 67, '⚖': 68, '📐': 69,
};

const u16 = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16BE(x & 0xffff, i * 2)); return b; };
const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32BE(x >>> 0, i * 4)); return b; };
const cat = Buffer.concat;
const pad = b => cat([b, Buffer.alloc((4 - b.length % 4) % 4)]);
const sum = b => { const p = pad(b); let s = 0; for (let i = 0; i < p.length; i += 4) s = (s + p.readUInt32BE(i)) >>> 0; return s; };

export function buildIconFont(png) {
  const used = [...new Set(Object.values(iconOf))].sort((a, b) => a - b);
  // Glyph 0 is .notdef, glyph 1 the invisible emoji selector (U+FE0F).
  const images = [undefined, undefined, ...used.map(png)];
  const count = images.length;
  const chars = Object.entries(iconOf).map(([c, n]) => [c.codePointAt(0), used.indexOf(n) + 2])
    .concat([[0xfe0f, 1]]).sort((a, b) => a[0] - b[0]);
  const groups = cat(chars.map(([code, glyph]) => u32(code, code, glyph)));
  const format12 = cat([u16(12, 0), u32(16 + groups.length, 0, chars.length), groups]);
  const cmap = cat([u16(0, 1, 3, 10), u32(12), format12]);
  const advance = i => i === 1 ? 0 : 1100;
  const head = cat([u32(0x00010000, 0x00010000, 0, 0x5f0f3cf5), u16(11, 1024), Buffer.alloc(16),
    u16(0, -224, 1100, 900, 0, 8, 2, 0, 0)]);
  const hhea = cat([u32(0x00010000), u16(900, -224, 0, 1100, 0, 0, 1100, 1, 0, 0, 0, 0, 0, 0, 0, count)]);
  const hmtx = cat(images.map((_, i) => u16(advance(i), 0)));
  const maxp = cat([u32(0x00010000), u16(count, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)]);
  const names = [[1, 'KazuIcons'], [2, 'Regular'], [3, 'KazuIcons'], [4, 'KazuIcons'], [5, 'Version 1.0'], [6, 'KazuIcons']]
    .map(([id, text]) => [id, Buffer.from(text, 'utf16le').swap16()]);
  let at = 0;
  const records = cat(names.map(([id, text]) => { const r = u16(3, 1, 0x409, id, text.length, at); at += text.length; return r; }));
  const name = cat([u16(0, names.length, 6 + records.length), records, ...names.map(n => n[1])]);
  const os2 = cat([u16(4, 1100, 400, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0), Buffer.alloc(10), u32(0, 0, 0, 0),
    Buffer.from('KAZU'), u16(0x40, Math.min(chars[0][0], 0xffff), 0xffff, 900, -224, 0, 900, 224), u32(1, 0), u16(500, 700, 0, 32, 1)]);
  const post = cat([u32(0x00030000, 0), u16(-100, 50), u32(0, 0, 0, 0, 0)]);
  const loca = Buffer.alloc((count + 1) * 2);
  const glyf = Buffer.alloc(4);
  // One strike: 256 pixels to the em, the picture dropped a little below the baseline.
  const data = images.map(image => image ? cat([u16(0, -32), Buffer.from('png '), image]) : Buffer.alloc(0));
  let offset = 4 + (count + 1) * 4;
  const offsets = [offset, ...data.map(d => offset += d.length)];
  const sbix = cat([u16(1, 1), u32(1, 12), u16(256, 72), u32(...offsets), ...data]);
  const tables = Object.entries({ 'OS/2': os2, cmap, glyf, head, hhea, hmtx, loca, maxp, name, post, sbix }).sort((a, b) => a[0] < b[0] ? -1 : 1);
  const log = Math.floor(Math.log2(tables.length));
  const header = cat([u32(0x00010000), u16(tables.length, 16 << log, log, (tables.length - (1 << log)) * 16)]);
  let position = 12 + tables.length * 16, headAt = 0;
  const directory = cat(tables.map(([tag, body]) => {
    const record = cat([Buffer.from(tag), u32(sum(body), position, body.length)]);
    if (tag === 'head') headAt = position;
    position += pad(body).length;
    return record;
  }));
  const font = cat([header, directory, ...tables.map(t => pad(t[1]))]);
  font.writeUInt32BE((0xb1b0afba - sum(font)) >>> 0, headAt + 8);
  return font;
}

// Puts the font first for the elements that hold one of the characters; others are untouched.
function pageScript(url) {
  const chars = '[' + Object.keys(iconOf).join('') + ']';
  return `<style>@font-face{font-family:KazuIcons;src:url(${url}) format("truetype")}</style><script>(()=>{const has=new RegExp(${JSON.stringify(chars)},'u');`
    + `const fix=n=>{const e=n.parentElement;if(!e||!e.style||!has.test(n.data)||/^(SCRIPT|STYLE|TEXTAREA|OPTION)$/.test(e.tagName))return;`
    + `const f=getComputedStyle(e).fontFamily;if(!f.includes('KazuIcons'))e.style.fontFamily='KazuIcons, '+f;};`
    + `const walk=r=>{if(r.nodeType===3)return fix(r);const w=document.createTreeWalker(r,4);for(let n;n=w.nextNode();)fix(n);};`
    + `new MutationObserver(l=>{for(const m of l){if(m.type==='childList')m.addedNodes.forEach(walk);else if(m.type==='characterData')fix(m.target);`
    + `else m.target.childNodes.forEach(n=>n.nodeType===3&&fix(n));}}).observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','style']});`
    + `walk(document.documentElement);})();</script>`;
}

export function writeFixedIcons(iconsDir, target, pages) {
  mkdirSync(resolve(target, 'fonts'), { recursive: true });
  const font = buildIconFont(n => readFileSync(resolve(iconsDir, 'icon-' + String(n).padStart(2, '0') + '.png')));
  writeFileSync(resolve(target, 'fonts', 'kazu-icons.ttf'), font);
  // The address changes with the pictures: a browser otherwise keeps the old file for hours.
  const url = '/kazu-no-tobira/fonts/kazu-icons.ttf?v=' + createHash('sha256').update(font).digest('hex').slice(0, 8);
  for (const page of pages) {
    const path = resolve(target, page);
    writeFileSync(path, readFileSync(path, 'utf8').replace('</head>', () => pageScript(url) + '</head>'));
  }
  return new Set(Object.values(iconOf)).size;
}
