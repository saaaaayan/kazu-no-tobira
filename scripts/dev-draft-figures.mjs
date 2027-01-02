// DEV only (C37): simple SVG drawings for K40's figures that the app has no component for.
// A drawing shows only what the question states; it never writes the answer.
import { toCells } from '../src/domain/matchstick.ts';
import { countingTokenArt } from '../src/domain/countingTokens.ts';
import { gradeTwoFigures } from './dev-draft-figures-e2.mjs';

const INK = '#29345d', BLUE = '#8fb8ee', YELLOW = '#f6d778', RED = '#ee9c8f', GREEN = '#a9d99a', PAPER = '#fffdf5';
const EMOJI = { apple: '🍎', flower: '🌼', star: '⭐', cat: '🐱', dog: '🐶', bear: '🐻', car: '🚗', train: '🚃', balloon: '🎈', orange: '🍊', strawberry: '🍓', bird: '🐦', frog: '🐸', fish: '🐟' };
// Every other token takes the picture the app uses, so none falls back to a plain dot.
for (const [token, [picture]] of Object.entries(countingTokenArt)) EMOJI[token] ??= picture;
const WIDTH = 320;

// Figure labels have no room for ruby: furigana words are drawn by their reading.
const esc = text => String(text).replace(/｜[^｜《》]+《([^｜《》]+)》/g, '$1').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
import { lying, standing, namedIn, placeOf, ball, vesselShape, kettle, cup } from './dev-draft-pictures.mjs';
const text = (x, y, value, size = 14, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="700" text-anchor="middle" fill="${INK}" ${extra}>${esc(value)}</text>`;
const rect = (x, y, w, h, fill = 'none', extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${fill}" stroke="${INK}" stroke-width="2" ${extra}/>`;
const circle = (x, y, r, fill = 'none') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${INK}" stroke-width="2"/>`;
const line = (x1, y1, x2, y2, extra = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${INK}" stroke-width="3" stroke-linecap="round" ${extra}/>`;
const poly = (points, fill, extra = '') => `<polygon points="${points}" fill="${fill}" stroke="${INK}" stroke-width="2" stroke-linejoin="round" ${extra}/>`;
const arrow = (x, y) => `<path d="M${x} ${y}h22m-8-7l8 7-8 7" fill="none" stroke="${INK}" stroke-width="3"/>`;
const tokens = (emoji, count, x, y, perRow, step = 24) => Array.from({ length: count }, (_, i) =>
  text(x + (i % perRow) * step, y + Math.floor(i / perRow) * step, emoji, 18)).join('');

// A solid drawn inside an 80x70 cell whose top-left corner is (x, y).
function solid(type, x, y, face) {
  const on = name => face === name ? RED : undefined;
  // A box whose faces differ in size: long, low and shallow.
  if (type === 'cuboid') return poly(`${x - 8},${y + 28} ${x + 10},${y + 12} ${x + 92},${y + 12} ${x + 74},${y + 28}`, on('square') ?? '#cfe0f8')
    + poly(`${x + 74},${y + 28} ${x + 92},${y + 12} ${x + 92},${y + 40} ${x + 74},${y + 56}`, '#6f98d0')
    + poly(`${x - 8},${y + 28} ${x + 74},${y + 28} ${x + 74},${y + 56} ${x - 8},${y + 56}`, BLUE);
  // A shadow on the floor and a dark side: they must read as solids, not as flat shapes.
  if (type === 'ball') return `<ellipse cx="${x + 40}" cy="${y + 63}" rx="24" ry="5" fill="#b9c2d8"/>` + circle(x + 40, y + 36, 28, '#5f86c4')
    + `<circle cx="${x + 36}" cy="${y + 32}" r="21" fill="${BLUE}"/><circle cx="${x + 33}" cy="${y + 28}" r="13" fill="#b9d6f7"/>`
    + `<ellipse cx="${x + 30}" cy="${y + 24}" rx="7" ry="5" fill="#fff"/>`;
  if (type === 'cylinder') return `<path d="M${x + 18} ${y + 16}v40a22 9 0 0 0 44 0v-40" fill="${GREEN}" stroke="${INK}" stroke-width="2"/>`
    + `<path d="M${x + 47} ${y + 25}v39q9 -2 14 -7v-40q-5 6 -14 8z" fill="#4f8f52" opacity="0.55"/><path d="M${x + 24} ${y + 24}v36" stroke="#fff" stroke-width="5" opacity="0.6"/>`
    + `<ellipse cx="${x + 40}" cy="${y + 16}" rx="22" ry="9" fill="${on('circle') ?? '#d5efcd'}" stroke="${INK}" stroke-width="2"/>`;
  if (type === 'triangularPrism') return poly(`${x + 12},${y + 26} ${x + 40},${y + 8} ${x + 70},${y + 28}`, on('triangle') ?? '#fbe9b4')
    + poly(`${x + 12},${y + 26} ${x + 70},${y + 28} ${x + 70},${y + 60} ${x + 12},${y + 58}`, YELLOW);
  return poly(`${x + 12},${y + 24} ${x + 28},${y + 10} ${x + 70},${y + 10} ${x + 54},${y + 24}`, on('square') ?? '#cfe0f8')
    + poly(`${x + 54},${y + 24} ${x + 70},${y + 10} ${x + 70},${y + 46} ${x + 54},${y + 60}`, '#6f98d0')
    + poly(`${x + 12},${y + 24} ${x + 54},${y + 24} ${x + 54},${y + 60} ${x + 12},${y + 60}`, BLUE);
}
// The things named in the solid questions, drawn so that each is known at a glance while its shape (box, tube,
// ball) stays plain. Made-up patterns only: no real product or logo. Drawn in the same 80x70 cell as solid().
const WOOD = { top: '#f6dcae', front: '#e9c27d', side: '#c99a55', grain: '#a87a3c' };
const path = (d, fill = 'none', stroke = INK, width = 2, extra = '') =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`;
const oval = (cx, cy, rx, ry, fill, stroke = INK, width = 2) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;

// Front face left, top, width, height; the depth goes up and to the right.
function block(left, top, width, height, fill) {
  const right = left + width, bottom = top + height;
  return poly(`${left},${top} ${left + 16},${top - 14} ${right + 16},${top - 14} ${right},${top}`, fill.top)
    + poly(`${right},${top} ${right + 16},${top - 14} ${right + 16},${bottom - 14} ${right},${bottom}`, fill.side)
    + poly(`${left},${top} ${right},${top} ${right},${bottom} ${left},${bottom}`, fill.front);
}

// An upright tube: centre x, top and bottom of its side, and its half width.
function tube(cx, top, bottom, rx, fill, shade, lid) {
  const ry = Math.round(rx * 0.4);
  return path(`M${cx - rx} ${top}V${bottom}a${rx} ${ry} 0 0 0 ${rx * 2} 0V${top}`, fill)
    + `<path d="M${cx + rx * 0.35} ${top + ry}V${bottom + ry - 1}q${rx * 0.45} -2 ${rx * 0.65} -${ry}V${top}q-${rx * 0.2} ${ry * 0.7} -${rx * 0.65} ${ry}z" fill="${shade}" opacity="0.5"/>`
    + oval(cx, top, rx, ry, lid);
}

const round = (cx, cy, r, fill) => `<ellipse cx="${cx}" cy="${cy + r - 1}" rx="${r * 0.85}" ry="5" fill="#b9c2d8"/>` + circle(cx, cy, r, fill);
const shine = (cx, cy, r) => `<ellipse cx="${cx - r * 0.38}" cy="${cy - r * 0.42}" rx="${r * 0.24}" ry="${r * 0.17}" fill="#fff" opacity="0.9"/>`;

const THINGS = {
  'ティッシュのはこ': (x, y, face) => block(x + 2, y + 34, 60, 26, { top: face ? RED : '#f7d3dd', front: '#f2a9bd', side: '#d9809a' })
    + path(`M${x + 2} ${y + 46}q15 -7 30 0t30 0`, 'none', '#fff', 3)
    + oval(x + 40, y + 27, 17, 4.5, '#5d3b55', INK, 1.5)
    + path(`M${x + 30} ${y + 27}q2 -10 -3 -17q9 1 13 7q4 -9 14 -10q-6 9 -3 20q-10 4 -21 0z`, '#fff', INK, 1.5),
  'サイコロ': (x, y, face) => block(x + 14, y + 22, 38, 38, { top: face ? RED : '#fff', front: '#fffdf5', side: '#d9dde8' })
    + [[22, 30], [33, 41], [44, 52]].map(([px, py]) => `<circle cx="${x + px}" cy="${y + py}" r="4" fill="${INK}"/>`).join('')
    + `<ellipse cx="${x + 41}" cy="${y + 15}" rx="6" ry="3.5" fill="${face ? '#fff' : '#d63a2f'}"/>`
    + [[57, 40], [65, 23]].map(([px, py]) => `<ellipse cx="${x + px}" cy="${y + py}" rx="2.6" ry="3.6" fill="${INK}"/>`).join(''),
  'おかしのはこ': (x, y, face) => {
    const cookie = (cx, cy, r) => circle(cx, cy, r, '#c98b45') + [[-3, -3], [4, -1], [-1, 4]].map(([dx, dy]) =>
      `<circle cx="${cx + dx * r / 10}" cy="${cy + dy * r / 10}" r="${r / 6}" fill="#5a3418"/>`).join('');
    // Lies flat when one of its faces is pointed out, so that face is wide enough to see.
    if (face) return block(x + 2, y + 34, 60, 26, { top: RED, front: '#f7a440', side: '#c9751c' }) + cookie(x + 32, y + 47, 10);
    return block(x + 14, y + 20, 38, 44, { top: '#ffd9a0', front: '#f7a440', side: '#c9751c' })
      + rect(x + 18, y + 25, 30, 7, '#fff') + cookie(x + 33, y + 48, 12);
  },
  'けしゴム': (x, y, face) => block(x + 6, y + 38, 54, 22, { top: face ? RED : '#fff', front: '#fffdf5', side: '#d9dde8' })
    + poly(`${x + 24},${y + 38} ${x + 40},${y + 24} ${x + 76},${y + 24} ${x + 60},${y + 38}`, face ? RED : '#6fa0e0')
    + poly(`${x + 60},${y + 38} ${x + 76},${y + 24} ${x + 76},${y + 46} ${x + 60},${y + 60}`, '#3f6cae')
    + poly(`${x + 24},${y + 38} ${x + 60},${y + 38} ${x + 60},${y + 60} ${x + 24},${y + 60}`, '#5b8bd0')
    + path(`M${x + 30} ${y + 46}h24M${x + 30} ${y + 52}h24`, 'none', '#fff', 3),
  'つみきの はこ': (x, y, face) => woodBlock(x, y, face),
  'しかくい つみき': (x, y, face) => woodBlock(x, y, face),
  'さんかくの つみき': (x, y, face) => solid('triangularPrism', x, y, face)
    + poly(`${x + 12},${y + 26} ${x + 40},${y + 8} ${x + 70},${y + 28}`, face === 'triangle' ? RED : WOOD.top)
    + poly(`${x + 12},${y + 26} ${x + 70},${y + 28} ${x + 70},${y + 60} ${x + 12},${y + 58}`, WOOD.front)
    + path(`M${x + 18} ${y + 38}q20 -5 46 3M${x + 18} ${y + 49}q24 5 46 1`, 'none', WOOD.grain, 1.5),
  'ジュースのかん': (x, y, face) => tube(x + 40, y + 13, y + 59, 20, '#f59a32', '#a8540c', face ? RED : '#dfe4ee')
    + path(`M${x + 21} ${y + 27}q19 8 38 0M${x + 21} ${y + 58}q19 8 38 0`, 'none', '#dfe4ee', 4)
    + circle(x + 37, y + 44, 10, '#ffd257') + path(`M${x + 37} ${y + 34}v20M${x + 27} ${y + 44}h20M${x + 30} ${y + 37}l14 14M${x + 44} ${y + 37}l-14 14`, 'none', '#fff', 1.2)
    + oval(x + 40, y + 13, 14, 5, 'none', '#7d869c', 1.2) + oval(x + 43, y + 13, 5, 2.4, '#9aa3b8', INK, 1),
  'トイレットペーパー': (x, y) => tube(x + 40, y + 18, y + 56, 24, '#fff', '#aab2c6', '#f4f5f9')
    + oval(x + 40, y + 18, 9, 3.6, '#b98a55', INK, 1.5) + oval(x + 40, y + 18.5, 5, 2, '#5a3a1c', 'none', 0)
    + path(`M${x + 24} ${y + 26}v37l-14 -3v-34z`, '#fff', INK, 1.5) + path(`M${x + 12} ${y + 44}l11 2`, 'none', '#aab2c6', 1.5, 'stroke-dasharray="2 2"'),
  'たいこ': (x, y, face) => tube(x + 40, y + 22, y + 52, 28, '#d8523f', '#7c2013', face ? RED : '#f6e7c4')
    + path(`M${x + 12} ${y + 22}a28 11 0 0 0 56 0M${x + 12} ${y + 52}a28 11 0 0 0 56 0`, 'none', '#6b3d1e', 5)
    + [0, 1, 2, 3, 4].map(i => { const px = 18 + i * 11, dip = 10 - Math.abs(i - 2) * 2;
      return `<circle cx="${x + px}" cy="${y + 23 + dip}" r="2.2" fill="#f6d778"/><circle cx="${x + px}" cy="${y + 52 + dip}" r="2.2" fill="#f6d778"/>`; }).join(''),
  'のりの つつ': (x, y, face) => tube(x + 40, y + 24, y + 60, 15, '#ffe27a', '#b08a00', '#ffe27a')
    + rect(x + 27, y + 36, 24, 18, '#fff') + path(`M${x + 39} ${y + 40}q8 9 0 11q-8 -2 0 -11z`, '#8fb8ee', INK, 1.2)
    + tube(x + 40, y + 13, y + 25, 15, '#d8523f', '#7c2013', face ? RED : '#f08a78'),
  'サッカーボール': (x, y) => round(x + 40, y + 36, 29, '#fff')
    + poly(`${x + 40},${y + 26} ${x + 50},${y + 33} ${x + 46},${y + 45} ${x + 34},${y + 45} ${x + 30},${y + 33}`, INK)
    + path(`M${x + 40} ${y + 26}V${y + 13}M${x + 50} ${y + 33}l12 -5M${x + 46} ${y + 45}l8 11M${x + 34} ${y + 45}l-8 11M${x + 30} ${y + 33}l-12 -5`, 'none', INK, 2)
    + [[40, 10, 0], [65, 27, 72], [56, 59, 144], [24, 59, 216], [15, 27, 288]].map(([px, py, turn]) =>
      `<path transform="rotate(${turn} ${x + px} ${y + py})" d="M${x + px - 7} ${y + py - 2}q7 -3 14 0l-3 7h-8z" fill="${INK}"/>`).join(''),
  'テニスボール': (x, y) => round(x + 40, y + 38, 25, '#cfe548')
    + path(`M${x + 22} ${y + 20}q22 18 0 36M${x + 58} ${y + 20}q-22 18 0 36`, 'none', '#fff', 3.5) + shine(x + 40, y + 38, 25),
  'ビーだま': (x, y) => round(x + 40, y + 46, 17, '#7fd6d2')
    + path(`M${x + 28} ${y + 52}q6 -18 22 -14q-14 2 -8 14q-6 6 -14 0z`, '#1f8f8a', 'none', 0)
    + path(`M${x + 36} ${y + 58}q16 0 17 -14q-2 10 -17 14z`, '#f08a78', 'none', 0) + shine(x + 40, y + 46, 17) + `<circle cx="${x + 47}" cy="${y + 53}" r="2" fill="#fff"/>`,
  'ピンポンだま': (x, y) => round(x + 40, y + 46, 17, '#ffb02e')
    + path(`M${x + 27} ${y + 51}q13 9 27 -1`, 'none', '#c77700', 1.5)
    + `<circle cx="${x + 44}" cy="${y + 44}" r="5" fill="none" stroke="#fff" stroke-width="1.5"/>` + shine(x + 40, y + 46, 17),
};
Object.assign(THINGS, {
  'ティッシュ': THINGS['ティッシュのはこ'],
  'とうふ': (x, y) => block(x + 8, y + 32, 50, 30, { top: '#fffefa', front: '#fdf8e6', side: '#e6dcc0' })
    + path(`M${x + 16} ${y + 42}h2M${x + 30} ${y + 52}h2M${x + 45} ${y + 39}h2M${x + 50} ${y + 55}h2`, 'none', '#d8cca6', 2.5),
  'レンガ': (x, y) => block(x + 2, y + 36, 60, 26, { top: '#e08a66', front: '#c4623f', side: '#98452a' })
    + [[12, 44], [26, 55], [41, 42], [52, 52], [18, 57]].map(([px, py]) => `<circle cx="${x + px}" cy="${y + py}" r="1.8" fill="#8a3a22"/>`).join(''),
  'かんづめ': (x, y) => tube(x + 40, y + 30, y + 56, 27, '#c8cfdc', '#6b7489', '#e4e8f0')
    + path(`M${x + 13} ${y + 37}q27 12 54 0v14q-27 12 -54 0z`, '#f08a78', INK, 1.5)
    + path(`M${x + 30} ${y + 50}q10 -8 18 0q-8 8 -18 0l-5 -4v8z`, '#fff', 'none', 0)
    + oval(x + 40, y + 30, 20, 7, 'none', '#8b94aa', 1.5) + oval(x + 46, y + 30, 6, 2.6, '#aab2c6', INK, 1),
  'でんち': (x, y) => tube(x + 40, y + 17, y + 62, 15, '#4a4f60', '#1c2030', '#d9dde8')
    + `<path d="M${x + 25} ${y + 17}v13q15 8 30 0v-13q-15 8 -30 0z" fill="#e8a33c" stroke="${INK}" stroke-width="1.5"/>`
    + tube(x + 40, y + 9, y + 16, 6, '#c8cfdc', '#6b7489', '#eef0f4')
    + path(`M${x + 34} ${y + 45}h12M${x + 40} ${y + 39}v12`, 'none', '#fff', 3),
  'あきかん': (x, y) => tube(x + 40, y + 13, y + 59, 20, '#7fc4a0', '#2f6e50', '#dfe4ee')
    + path(`M${x + 21} ${y + 27}q19 8 38 0M${x + 21} ${y + 58}q19 8 38 0`, 'none', '#dfe4ee', 4)
    + path(`M${x + 27} ${y + 40}l10 6l-7 7`, 'none', '#3d7a5c', 2.5)
    + oval(x + 40, y + 13, 14, 5, 'none', '#7d869c', 1.2) + oval(x + 43, y + 13, 5, 2.4, '#3a3f52', INK, 1),
  'すいか': (x, y) => round(x + 40, y + 36, 29, '#5cae4a')
    + [-18, 0, 18].map(dx => path(`M${x + 40 + dx * 0.35} ${y + 9}q${dx * 0.5} 6 ${dx * 0.7} 13l${dx * 0.25 - 4} 7l${dx * 0.1 + 5} 7l-6 8l5 8q-${Math.abs(dx) * 0.1} 7 -${dx * 0.4} 11`, 'none', '#1f5a24', 4.5)).join('')
    + path(`M${x + 40} ${y + 7}q1 -6 8 -6`, 'none', '#6b4a1e', 3) + shine(x + 40, y + 36, 29),
});
const woodBlock = (x, y, face) => block(x + 12, y + 24, 42, 36, { top: face ? RED : WOOD.top, front: WOOD.front, side: WOOD.side })
  + path(`M${x + 17} ${y + 35}q14 -5 32 1M${x + 17} ${y + 47}q18 6 32 0M${x + 24} ${y + 20}q16 -4 36 -5`, 'none', WOOD.grain, 1.5);
// A thing by its name; a name that asks for the shape itself (はこ, つつ, ボール) keeps the plain solid.
// 「はこの かたち」 asks which shapes a box can trace, long ones too: drawn with faces of different sizes.
const thing = (item, x, y, face) => THINGS[item.objectName]?.(x, y, face)
  ?? solid(item.objectName === 'はこの かたち' ? 'cuboid' : item.solidType, x, y, face);
const named = (item, x, y, face) => thing(item, x, y, face) + text(x + 40, y + 84, item.objectName, 12);

function showcase(d) {
  const items = d.items;
  // A box whose faces differ, so that no face of it reads as a circle or only as a square.
  if (d.scene === 'single') return { height: 100, body: items[0].solidType === 'box' && !THINGS[items[0].objectName]
    ? solid('cuboid', 120, 4) + text(160, 88, items[0].objectName, 12) : named(items[0], 120, 4) };
  if (d.scene === 'traceFace') {
    const item = items[0];
    const sides = item.solidType === 'triangularPrism' && /側面/.test(d.description)
      ? poly('132,30 190,32 190,64 132,62', '#f2b766') : '';
    const shape = item.solidType === 'box' && !/サイコロ/.test(item.objectName) ? 'cuboid' : item.solidType;
    // 「ちいさい そこの めんと、ほそながい よこの めん」: the box stands on its small face.
    const standing = /底面/.test(d.description) && item.solidType === 'box';
    const drawn = standing ? block(145, 24, 30, 50, { top: RED, front: '#f7a440', side: '#c9751c' }) + rect(149, 30, 22, 7, '#fff')
      + circle(160, 54, 8, '#c98b45')
      : THINGS[item.objectName] ? thing(item, 120, 4, item.highlightFace) : solid(shape, 120, 4, item.highlightFace);
    // The name stands above the thing, so that the picture stays in the middle.
    return { height: 148, body: text(160, 14, item.objectName, 12) + `<g transform="translate(0 18)">` + drawn + sides
      + rect(104, 82, 112, 44, PAPER) + text(160, 109, 'かみ', 12) + '</g>' };
  }
  if (d.scene === 'rollTest') {
    if (items.length === 1) return { height: 100, body: thing(items[0], 50, 4) + text(90, 92, 'たてに おく', 12)
      + `<g transform="rotate(90 230 40)">${thing(items[0], 190, 4)}</g>` + text(230, 92, 'よこに おく', 12) };
    const list = /四角い積み木/.test(d.description) ? [...items, { solidType: 'box', objectName: 'しかくい つみき' }] : items;
    return { height: 180, body: poly('10,60 310,150 10,150', '#d9c7a0')
      + list.map((item, i) => `<g transform="translate(${14 + i * 96} ${22 + i * 29}) scale(0.8)">${thing(item, 0, 0)}</g>`
        + text(46 + i * 96, 168, item.objectName, 12)).join('') };
  }
  if (/枠/.test(d.description)) {
    if (items.length === 4) {
      // Two and two: 「はこ・サイコロ」 and 「つつ・ボール」.
      return { height: 110, body: rect(2, 4, 154, 100, PAPER) + rect(164, 4, 154, 100, PAPER)
        + [0, 76, 162, 238].map((x, i) => named(items[i], x, 10)).join('') };
    }
    // The last listed item is alone in the right-hand frame.
    const left = items.slice(0, -1);
    return { height: 110, body: rect(4, 4, 196, 100, PAPER) + rect(212, 4, 104, 100, PAPER)
      + left.map((item, i) => named(item, 14 + i * 96, 10)).join('') + named(items.at(-1), 224, 10) };
  }
  return { height: items.length > 2 ? 190 : 100, body: items.map((item, i) => named(item, 60 + (i % 2) * 120, 4 + Math.floor(i / 2) * 94)).join('') };
}

// Which of four shapes cannot be covered by long tiles: the shapes and one tile.
function tilePuzzle(d) {
  const size = 26;
  const body = d.options.map((option, i) => {
    const left = 20 + (i % 2) * 160, top = 66 + Math.floor(i / 2) * 134;
    return text(left - 4, top + 14, option.label, 16) + option.cells.map(([row, col]) =>
      rect(left + 14 + col * size, top + row * size, size, size, YELLOW)).join('');
  }).join('');
  return { height: 66 + Math.ceil(d.options.length / 2) * 134, body: text(92, 34, `ながい いろいた ${d.count}まい`, 14)
    + // Each long tile is two squares: the middle line shows it.
    Array.from({ length: d.count }, (_, i) => rect(186 + i * 30, 6, 24, 48, BLUE)
      + line(186 + i * 30, 30, 210 + i * 30, 30, 'style="stroke-width:2"')).join('') + body };
}

// Where each circle of the triangle sits, clockwise from the top left side. Low and wide, so the
// circles stay large when the figure is shrunk to fit a phone.
const TRIANGLE = [[160, 26], [100, 80], [40, 134], [160, 134], [280, 134], [220, 80]];

function magicTriangle(d = {}) {
  const points = TRIANGLE;
  const side = d.cards ? '<line x1="160" y1="26" x2="40" y2="134" stroke="#f6d778" stroke-width="54" stroke-linecap="round" opacity="0.75"/>'
    + text(46, 58, 'ここの れつ', 13) : '';
  return { height: 162, body: side + line(160, 26, 40, 134) + line(40, 134, 280, 134) + line(280, 134, 160, 26)
    + points.map(([x, y]) => circle(x, y, 24, PAPER)).join('') };
}

const ROD_SHAPES = ['twoTriangles', 'house', 'threeSquaresRow', 'window2x2', 'fourSquaresRowPlusOne', 'twoSeparateTriangles', 'threeSquares'];
const TILE_SHAPES = ['threeSquaresRow', 'threeSquaresWithLeftover', 'largeSquare2x2Partial', 'house', 'bigSquare', 'rocket', 'ribbon'];

// Sticks laid end to end; each is drawn a little short so they can be counted.
function rods(shape) {
  const stick = ([a, b, c, e]) => {
    const length = Math.hypot(c - a, e - b), dx = (c - a) / length * 6, dy = (e - b) / length * 6;
    return line(a + dx, b + dy, c - dx, e - dy, 'style="stroke:#a9742f;stroke-width:6"');
  };
  const squares = (x, y, size, columns, rows) => {
    const list = [];
    for (let r = 0; r <= rows; r++) for (let c = 0; c < columns; c++) list.push([x + c * size, y + r * size, x + (c + 1) * size, y + r * size]);
    for (let c = 0; c <= columns; c++) for (let r = 0; r < rows; r++) list.push([x + c * size, y + r * size, x + c * size, y + (r + 1) * size]);
    return list;
  };
  if (shape === 'twoTriangles') return { height: 130, body: [[100, 100, 180, 100], [180, 100, 140, 31], [140, 31, 100, 100],
    [140, 31, 220, 31], [220, 31, 180, 100]].map(stick).join('') };
  if (shape === 'house') return { height: 190, body: [...squares(120, 90, 80, 1, 1), [120, 90, 160, 21], [160, 21, 200, 90]].map(stick).join('') };
  if (shape === 'threeSquaresRow' || shape === 'threeSquares') return { height: 120, body: squares(55, 25, 70, 3, 1).map(stick).join('') };
  if (shape === 'twoSeparateTriangles') return { height: 110, body: [50, 180].flatMap(x => [[x, 90, x + 90, 90], [x + 90, 90, x + 45, 12], [x + 45, 12, x, 90]]).map(stick).join('') };
  if (shape === 'window2x2') return { height: 180, body: squares(90, 20, 70, 2, 2).map(stick).join('') };
  return { height: 130, body: [...squares(20, 30, 60, 4, 1), [290, 30, 290, 90]].map(stick).join('') };
}

// Squares made of two right-triangle tiles.
function tileShapes(shape) {
  const tile = (points, i) => poly(points, i % 2 ? YELLOW : BLUE);
  const half = (x, y, size, upper) => upper ? `${x},${y} ${x + size},${y} ${x},${y + size}` : `${x + size},${y} ${x + size},${y + size} ${x},${y + size}`;
  const square = (x, y, size) => tile(half(x, y, size, true), 0) + tile(half(x, y, size, false), 1);
  const row = x => [0, 1, 2].map(i => square(x + i * 60, 20, 60)).join('');
  if (shape === 'house') return { height: 180, body: square(120, 90, 80) + tile('120,90 200,90 160,30', 0) };
  if (shape === 'bigSquare') return { height: 180, body: [0, 1, 2, 3].map(i => square(90 + (i % 2) * 70, 20 + Math.floor(i / 2) * 70, 70)).join('') };
  // A tip, a body cut into four and one tail fin.
  if (shape === 'rocket') return { height: 220, body: tile('120,70 200,70 160,20', 0)
    + ['120,70 200,70 160,110', '200,70 200,150 160,110', '200,150 120,150 160,110', '120,150 120,70 160,110'].map((points, i) => tile(points, i + 1)).join('')
    + tile('120,150 200,150 160,200', 1) };
  if (shape === 'ribbon') return { height: 130, body: tile('90,25 90,105 160,65', 0) + tile('230,25 230,105 160,65', 1) };
  if (shape === 'threeSquaresRow') return { height: 100, body: row(70) };
  if (shape === 'threeSquaresWithLeftover') return { height: 160, body: row(70)
    + [0, 1, 2, 3].map(i => tile(half(54 + i * 60, 96, 46, true), i)).join('') };
  return { height: 190, body: [0, 1, 2, 3].map(i => rect(90 + (i % 2) * 80, 15 + Math.floor(i / 2) * 80, 80, 80, PAPER, 'stroke-dasharray="5 5"')).join('')
    + square(90, 15, 80) + tile(half(170, 15, 80, true), 0) };
}

// Sticks or tiles given by their points, with y growing upwards.
function latticeBoard(d) {
  const slanted = d.coordinateSystem === 'triangularLattice';
  const place = ([x, y]) => slanted ? [x + y / 2, y * Math.sqrt(3) / 2] : [x, y];
  const shapes = (d.segments ?? d.tiles).map(shape => shape.map(place));
  const all = shapes.flat(), xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  const u = Math.min(280 / (Math.max(...xs) - Math.min(...xs)), 180 / (Math.max(...ys) - Math.min(...ys)), 100);
  const left = (WIDTH - (Math.max(...xs) - Math.min(...xs)) * u) / 2, height = (Math.max(...ys) - Math.min(...ys)) * u + 30;
  const at = ([x, y]) => [left + (x - Math.min(...xs)) * u, 15 + (Math.max(...ys) - y) * u];
  const body = d.segments ? shapes.map(([a, b]) => {
    const [x1, y1] = at(a), [x2, y2] = at(b), length = Math.hypot(x2 - x1, y2 - y1);
    const dx = (x2 - x1) / length * 6, dy = (y2 - y1) / length * 6;
    return line(x1 + dx, y1 + dy, x2 - dx, y2 - dy, 'style="stroke:#a9742f;stroke-width:6"');
  }).join('') : shapes.map((tile, i) => poly(tile.map(p => at(p).join(',')).join(' '), i % 2 ? YELLOW : BLUE)).join('');
  return { height, body };
}

function shapeBoard(d) {
  if (d.segments || (d.mode === 'tiles' && d.tiles)) return latticeBoard(d);
  if (d.options && d.tileSize) return tilePuzzle(d);
  if (d.mode === 'rods' && ROD_SHAPES.includes(d.shape)) return rods(d.shape);
  // A change of pieces is what the question asks about: draw only the start.
  if (d.mode === 'tiles' && d.transform) return beforeMove(/大きな三角形から/.test(d.description));
  if (d.mode === 'tiles' && TILE_SHAPES.includes(d.shape)) return tileShapes(d.shape);
  // An unknown shape is better left out than drawn as something else.
  const known = ['square', 'rectangle', 'triangle', 'twoSquares', 'largeTriangle', 'slantedSquare'];
  if (d.shape && !known.includes(d.shape)) throw new Error('unknown shapeBoard shape: ' + d.shape);
  const dash = 'stroke-dasharray="6 6"';
  if (d.mode === 'rods') {
    const rod = (a, b, c, e) => line(a, b, c, e, `style="stroke:#a9742f;stroke-width:6"`);
    if (d.shape === 'triangle') return { height: 130, body: rod(110, 110, 210, 110) + rod(212, 104, 164, 22) + rod(156, 22, 108, 104) };
    const squares = d.shape === 'twoSquares' ? 2 : 1, x0 = 160 - squares * 45;
    let body = rod(x0, 24, x0, 108);
    for (let i = 0; i < squares; i++) {
      const x = x0 + i * 90;
      body += rod(x + 6, 18, x + 84, 18) + rod(x + 6, 114, x + 84, 114) + rod(x + 90, 24, x + 90, 108);
    }
    return { height: 130, body };
  }
  if (d.mode === 'split' && d.shape === 'triangle') {
    return { height: 132, body: poly('160,14 100,118 220,118', YELLOW) + line(160, 16, 160, 116, dash) };
  }
  if (d.mode === 'split') {
    const cut = d.parts === 'triangle' ? line(110, 116, 210, 16, dash) : line(160, 16, 160, 116, dash);
    return { height: 132, body: rect(110, 16, 100, 100, YELLOW) + cut };
  }
  const pair = (x, y) => poly(`${x},${y} ${x + 70},${y} ${x},${y + 70}`, BLUE) + poly(`${x + 70},${y} ${x + 70},${y + 70} ${x},${y + 70}`, YELLOW);
  if (d.shape === 'rectangle') return { height: 110, body: pair(90, 20)
    + poly('160,20 230,20 160,90', RED) + poly('230,20 230,90 160,90', GREEN) };
  if (d.shape === 'largeTriangle') return { height: 150, body: poly('160,10 125,70 195,70', BLUE)
    + poly('125,70 90,130 160,130', YELLOW) + poly('125,70 195,70 160,130', RED) + poly('195,70 160,130 230,130', GREEN) };
  return { height: 110, body: pair(125, 20) };
}

// Two triangle tiles as they are before being moved, then a question mark.
function beforeMove(largeTriangle) {
  const tiles = largeTriangle
    ? poly('100,14 100,90 30,90', BLUE) + poly('100,14 170,90 100,90', YELLOW)
    : poly('60,18 130,18 60,88', BLUE) + poly('130,18 130,88 60,88', YELLOW);
  return { height: 104, body: tiles + arrow(188, 52) + text(260, 66, '？', 40) };
}

function positionGrid(d) {
  const ref = d.referenceCell;
  return { height: d.rows * 62 + 8, body: d.cells.map(cell => {
    const x = 16 + (cell.col - 1) * 98, y = 4 + (cell.row - 1) * 62;
    const marked = ref && ref.row === cell.row && ref.col === cell.col;
    return rect(x, y, 92, 56, marked ? YELLOW : PAPER) + text(x + 46, y + 28, EMOJI[cell.token] ?? '●', 24) + text(x + 46, y + 49, cell.label, 11);
  }).join('') };
}

function numberLine(d) {
  const values = [];
  for (let v = d.start; v <= d.end; v += d.step) values.push(v);
  const gap = 280 / (values.length - 1);
  return { height: 70, body: line(12, 26, 308, 26) + values.map((v, i) => {
    const x = 20 + i * gap;
    return line(x, 16, x, 36) + (v === d.hidden ? rect(x - 15, 42, 30, 24, YELLOW) + text(x, 60, '？', 16) : text(x, 60, v, 16));
  }).join('') };
}

const brace = (x1, x2, y, label, up) => {
  const tip = up ? y - 8 : y + 8;
  const half = label.length * 6.5 + 3;
  return `<path d="M${x1} ${y}V${tip}H${x2}V${y}" fill="none" stroke="${INK}" stroke-width="2"/>` + text(Math.min(WIDTH - half, Math.max(half, (x1 + x2) / 2)), up ? tip - 6 : tip + 16, label, 13);
};

function coinTray(d) {
  const coin = (x, y, value) => circle(x, y, value === 1 ? 10 : 13, value === 100 ? '#d9dde6' : value === 10 ? '#d99a62' : '#eef0f4')
    + text(x, y + 4, value, value === 100 ? 9 : 11);
  const wide = d.groups.length === 1;
  const perRow = wide ? 10 : 5, width = wide ? 312 : 146;
  let bottom = 0;
  const panels = d.groups.map((group, g) => {
    // Two purses stand apart (owner, 2027-01-02: 「図どうしがひっついている」).
    const left = (wide ? 4 : 8) + g * 158;
    const coins = [...Array(group.coins100 ?? 0).fill(100), ...Array(group.coins10 ?? 0).fill(10), ...Array(group.coins1 ?? 0).fill(1)];
    // Ten-yen and one-yen coins start on separate rows.
    let row = 0, col = 0;
    const drawn = coins.map((value, i) => {
      if (i && (col === perRow || value !== coins[i - 1])) { row++; col = 0; }
      return coin(wide ? left + 20 + col++ * 29 : left + 18 + col++ * 28, 40 + row * 30, value);
    }).join('');
    bottom = Math.max(bottom, 40 + row * 30 + 20);
    return { left, label: group.label, drawn };
  });
  return { height: bottom + 4, body: panels.map(p => rect(p.left, 4, width, bottom - 4, PAPER)
    // A purse named by a color has a band of that color.
    + (namedColor(p.label) ? rect(p.left, 4, width, 22, namedColor(p.label)) : '') + text(p.left + width / 2, 20, p.label, 13) + p.drawn).join('') };
}

function clock(cx, cy, r, hour, minute) {
  const at = (deg, length) => [cx + Math.sin(deg * Math.PI / 180) * length, cy - Math.cos(deg * Math.PI / 180) * length];
  const [hx, hy] = at((hour % 12) * 30 + minute / 2, r * 0.45);
  const [mx, my] = at(minute * 6, r * 0.66);
  // The numbers grow with the face, so that they are read also when the picture is set small.
  const size = Math.max(11, Math.round(r * 0.28));
  return circle(cx, cy, r, PAPER)
    + Array.from({ length: 12 }, (_, i) => { const [x, y] = at((i + 1) * 30, r - size + 1); return text(x, y + Math.round(size * 0.38), i + 1, size); }).join('')
    + line(cx, cy, hx, hy, 'style="stroke-width:5"') + line(cx, cy, mx, my, 'style="stroke:#c8452f;stroke-width:3"') + circle(cx, cy, 3, INK);
}

function clockShowcase(d) {
  // Four stand in one row: a low picture is not set small on a phone.
  const columns = d.clocks.length === 1 ? 1 : d.clocks.length === 3 ? 3 : d.clocks.length === 4 ? 4 : 2;
  const cell = 312 / columns, r = columns === 4 ? 37 : columns === 3 ? 48 : 58;
  // Three clocks leave no room for a long name beside the time of day: it goes on its own line.
  const two = columns >= 3 && d.clocks.some(item => item.period && `${item.label ?? ''}（${item.period}）`.length > (columns === 4 ? 5 : 7));
  const rowHeight = r * 2 + (two ? 48 : 30);
  return { height: Math.ceil(d.clocks.length / columns) * rowHeight + 8, body: d.clocks.map((item, i) => {
    const cx = 4 + cell * (i % columns) + cell / 2, top = 6 + Math.floor(i / columns) * rowHeight;
    // 「（7こ）」 is a number of stars.
    const name = item.label?.replace(/（(\d+)こ）/, '（⭐$1こ）');
    return clock(cx, top + r, r, item.hour, item.minute)
      // Morning, noon or night is part of the time, so it is written with it.
      + (two ? text(cx, top + r * 2 + 18, name ?? '', 13) + text(cx, top + r * 2 + 36, item.period ? `（${item.period}）` : '', 13)
        : text(cx, top + r * 2 + 18, [name, item.period && `（${item.period}）`].filter(Boolean).join(''), 13));
  }).join('') };
}

// Grade-two legend figures: one clock, one coin of each kind, and a row that goes on.
function analogClock(d) {
  return { height: 132, body: clock(160, 66, 63, d.hour, d.minute) };
}

function coinTypes(d) {
  const priced = d.priceFrom !== undefined, y = priced ? 70 : 28;
  const coins = d.coins.map((value, i) => {
    const x = 160 + (i - (d.coins.length - 1) / 2) * 64;
    return circle(x, y, 24, value === 10 ? '#d99a62' : value === 5 ? '#e8cf6a' : '#eef0f4') + text(x, y + 5, value + '円', 14);
  }).join('');
  if (!priced) return { height: 56, body: coins };
  // A price tag above, and an open purse whose number of coins is asked.
  return { height: 180, body: rect(90, 8, 140, 30, PAPER) + circle(102, 23, 4) + text(166, 29, `${d.priceFrom}円〜${d.priceTo}円`, 16)
    + coins + poly('112,118 208,118 224,168 96,168', '#f4b9d0') + line(104, 108, 112, 118) + line(216, 108, 208, 118)
    + text(160, 150, '？まい', 18) };
}

function numberSequence(d) {
  if (d.layout === 'heights') {
    // Each number is a pile of that many blocks; nothing marks where the pattern repeats.
    const tall = Math.max(...d.values), base = 14 + tall * 22;
    return { height: base + 30, body: d.values.map((value, i) => Array.from({ length: value }, (_, n) =>
      rect(8 + i * 26, base - (n + 1) * 22, 22, 22, BLUE)).join('') + text(19 + i * 26, base + 20, value, 15)).join('')
      + text(227, base - 4, '……', 14) + rect(246, base - 62, 68, 56, YELLOW)
      + text(280, base - 40, `${d.targetIndex}ばんめ`, 12) + text(280, base - 16, '？', 20) };
  }
  const step = 312 / (d.values.length + 1);
  return { height: 52, body: d.values.map((value, i) => rect(4 + i * step + 1, 8, step - 3, 36, PAPER) + text(4 + i * step + step / 2, 32, value, 16)).join('')
    + text(4 + d.values.length * step + step / 2, 32, '……', 14) };
}

// Both sides are level: the same box on each pan, and small blocks of one.
function balanceScale(d) {
  const box = (x, y) => rect(x, y, 30, 30, YELLOW) + text(x + 15, y + 22, '□', 18);
  const pan = (cx, side) => {
    const boxes = side.boxes ?? 0, blocks = side.blocks ?? 0;
    const width = boxes * 34 + (blocks ? Math.ceil(blocks / 2) * 14 + 4 : 0), left = cx - width / 2;
    return line(cx - 68, 74, cx + 68, 74) + line(cx, 74, cx, 100)
      + Array.from({ length: boxes }, (_, i) => box(left + i * 34, 43)).join('')
      + Array.from({ length: blocks }, (_, i) => rect(left + boxes * 34 + 4 + Math.floor(i / 2) * 14, 60 - (i % 2) * 14, 13, 13, BLUE)).join('');
  };
  return { height: 160, body: pan(84, d.left) + pan(236, d.right) + line(84, 100, 236, 100)
    + poly('160,102 136,146 184,146', '#c9a27e') };
}

// Two tapes from the same start. Their lengths are 2 to 1 on purpose, not the answer.
function tapeSumDifference(d) {
  // Moved down so the name above the upper brace is not cut off.
  return { height: 138, body: '<g transform="translate(0 10)">' + text(24, 45, '●', 18) + rect(40, 30, 200, 22, RED) + text(24, 81, '▲', 18) + rect(40, 66, 100, 22, BLUE)
    + line(140, 56, 140, 66, 'stroke-dasharray="3 3"') + brace(141, 240, 24, `ちがい ${d.difference}`, true)
    + `<path d="M250 30h12v58h-12" fill="none" stroke="${INK}" stroke-width="2"/>` + text(288, 56, 'あわせて', 12) + text(288, 74, d.sum, 18) + '</g>' };
}

// The nine-by-nine table without its answers; one pair shows what "an answer appears" means.
function kukuTableFrame() {
  const size = 28, x0 = 20, y0 = 10;
  let body = '';
  for (let r = 0; r <= 9; r++) for (let c = 0; c <= 9; c++) {
    const shown = (r === 2 && c === 3) || (r === 3 && c === 2);
    body += rect(x0 + c * size, y0 + r * size, size, size, shown ? YELLOW : r && c ? PAPER : '#cfe0f8');
    const value = shown ? r * c : !r && c ? c : r && !c ? r : !r && !c ? '×' : '';
    if (value !== '') body += text(x0 + c * size + size / 2, y0 + r * size + 19, value, 13);
  }
  return { height: y0 * 2 + size * 10, body };
}

// The starting time, and a clock whose hands are not drawn.
function clockLater(d) {
  const empty = circle(250, 78, 56, PAPER) + Array.from({ length: 12 }, (_, i) => {
    const a = (i + 1) * Math.PI / 6;
    return text(250 + Math.sin(a) * 47, 82 - Math.cos(a) * 47, i + 1, 10);
  }).join('') + circle(250, 78, 3, INK);
  return { height: 172, body: clock(70, 78, 56, d.hour, d.minute) + text(160, 62, `${d.laterHours}じかん`, 12) + arrow(149, 80)
    + text(160, 104, 'たつと', 12) + empty + text(70, 160, `${d.hour}じ`, 16) + text(250, 160, '？じ', 16) };
}

// Three unknowns at the corners, the product of two on each side.
function productTriangle(d) {
  const at = { [d.labels[0]]: [160, 40], [d.labels[1]]: [62, 188], [d.labels[2]]: [258, 188] };
  const sides = d.edges.map(([a, b, product]) => {
    const [x1, y1] = at[a], [x2, y2] = at[b], x = (x1 + x2) / 2, y = (y1 + y2) / 2;
    return line(x1, y1, x2, y2) + rect(x - 45, y - 13, 90, 26, YELLOW) + text(x, y + 5, `かけると ${product}`, 13);
  }).join('');
  return { height: 224, body: sides + d.labels.map(label => {
    const [x, y] = at[label];
    return rect(x - 24, y - 24, 48, 48, PAPER) + text(x, y + 7, label, 20);
  }).join('') };
}

function townMap(d) {
  const ref = d.referenceCell;
  // A priced shelf: each price stands beside its solid, so the shelf is low and the prices are read.
  if (d.cells.every(cell => cell.shape && /えん$/.test(cell.label))) {
    return { height: d.rows * 64 + 8, body: d.cells.map(cell => {
      const x = 4 + (cell.col - 1) * 105, y = 4 + (cell.row - 1) * 64;
      return rect(x, y, 102, 60, PAPER) + `<g transform="translate(${x + 1} ${y + 5}) scale(0.62)">${solid(cell.shape, 0, 0)}</g>`
        + text(x + 72, y + 39, cell.label, Math.min(21, Math.floor(58 / ([...cell.label].length - 0.4))));
    }).join('') };
  }
  // A shelf of things (owner, 2027-01-02: 「棚と身の回りの物」): each is drawn as itself, on a board.
  const things = d.cells.every(cell => THINGS[cell.label]);
  const boards = things ? Array.from({ length: d.rows }, (_, row) =>
    rect(4, 6 + row * 92 + 58, d.cols * 101 + 7, 5, '#c99a55')).join('') : '';
  return { height: d.rows * 92 + 8, body: d.cells.map(cell => {
    const x = 10 + (cell.col - 1) * 101, y = 6 + (cell.row - 1) * 92;
    const marked = ref && ref.row === cell.row && ref.col === cell.col;
    return rect(x, y, 96, 88, marked ? YELLOW : PAPER)
      + (things ? '' : `<g transform="translate(${x + 20} ${y + 2}) scale(0.7)">${solid(cell.shape, 0, 0)}</g>`) + text(x + 48, y + (things ? 82 : 83), cell.label, Math.min(things ? 20 : 17, Math.floor(90 / [...cell.label].length)));
  }).join('') + boards + (things ? d.cells.map(cell =>
    `<g transform="translate(${10 + (cell.col - 1) * 101 + 20} ${6 + (cell.row - 1) * 92 + 13}) scale(0.72)">${THINGS[cell.label](0, 0)}</g>`).join('') : '') };
}

// Units of the same size share one length, so longer strings really look longer.
function unitBars(d) {
  const size = unit => unit === 'large' ? 1.6 : unit === 'small' ? 0.95 : 1;
  const longest = Math.max(...d.items.map(item => item.units * size(item.unitSize)));
  const step = Math.min(26, 228 / longest);
  // 「えんぴつを つないで」: the bars are pencils.
  const pencil = /えんぴつ/.test((d.story ?? '').replace(/《[^》]*》|｜/g, ''));
  return { height: d.items.length * 58 + 8, body: d.items.map((item, i) => {
    const y = 8 + i * 58, w = step * size(item.unitSize);
    const color = /あお/.test(item.label) ? BLUE : /き/.test(item.label) ? YELLOW : /みどり/.test(item.label) ? GREEN : RED;
    return text(38, y + 24, item.label, 12) + (pencil ? lying.えんぴつ(76, y + 2, w * item.units, 18, color) : rect(76, y + 4, w * item.units, 14, color))
      + Array.from({ length: item.units }, (_, n) => lying[d.unitName] ? lying[d.unitName](76 + n * w + 1, y + 24, w - 3, 16, YELLOW) : rect(76 + n * w, y + 24, w - 1.5, 16, PAPER)).join('')
      + text(76 + w * item.units / 2, y + 53, d.unitName, 11);
  }).join('') };
}

// A line of children is drawn as a band, never as circles that can be counted (owner, 2027-01-01):
// only the numbers and names of the question are written, and what is asked is ？.
// parts: 'name' is one child, a number of people or ？ is a stretch, '' is a stretch without words.
// braces: [first part, last part, words, above the band]
function band(parts, braces, whole) {
  const named = part => Math.max(48, part.name.length * 12 + 8);
  const blanks = parts.filter(part => !part.name && !part.words).length;
  // A stretch without words still holds several: as wide as a child where there is room.
  const spare = 248 - parts.reduce((sum, part) => sum + (part.name ? named(part) : 0), 0) - 60 * parts.filter(part => !part.name && part.words).length;
  const width = part => part.name ? named(part) : part.words ? 0 : Math.max(26, Math.min(74, spare / Math.max(1, blanks)));
  const open = parts.filter(part => !part.name && part.words).length;
  const taken = parts.reduce((sum, part) => sum + width(part), 0);
  const rest = (248 - taken) / Math.max(1, open || parts.filter(part => !part.name).length);
  let widths = parts.map(part => width(part) + (open ? (!part.name && part.words ? rest : 0) : part.name ? 0 : rest));
  // A stretch of several people is wider than one child, so that the child is not read as the second
  // (screen check item 28). The two ends share the rest by how many they hold.
  if (parts.length === 3 && parts[1].name && parts[0].count > 1) {
    const own = named(parts[1]), free = 248 - own, both = parts[2].count ?? parts[0].count;
    const least = Math.min(own * 1.5, free / 2);
    const first = Math.max(least, Math.min(free - least, free * parts[0].count / (parts[0].count + both)));
    widths = [first, own, free - first];
  }
  if (parts.length === 5) {
    // A name at 12px takes 12px a letter: the box holds it, and the stretches beside it are narrower.
    const own = [1, 3].map(i => Math.max(48, parts[i].name.length * 12 + 6)), middle = 44, ends = (248 - own[0] - own[1] - middle) / 2;
    widths = [ends, own[0], middle, own[1], ends];
  }
  const xs = widths.reduce((list, w) => [...list, list.at(-1) + w], [34]);
  const y = whole ? 52 : 36;
  const body = (whole ? text(164, 16, whole, 14) : '') + text(16, y + 25, 'まえ', 12)
    + (parts.some(part => part.name) ? text(301, y + 25, 'うしろ', 11) : '')
    + parts.map((part, i) => rect(xs[i], y, widths[i] - 2, 40, part.name ? RED : part.words?.startsWith('？') ? YELLOW : PAPER)
      + (part.name ? text(xs[i] + widths[i] / 2 - 1, y + 17, /いぬ/.test(part.name) ? '🐶' : /ねこ/.test(part.name) ? '🐱' : '🧒', 16) + text(xs[i] + widths[i] / 2 - 1, y + 34, part.name, 12)
        : part.words ? text(xs[i] + widths[i] / 2 - 1, y + 25, part.words, 13) : widths[i] >= 34 ? text(xs[i] + widths[i] / 2 - 1, y + 25, '・・・', Math.min(16, Math.floor((widths[i] - 6) / 3))) : '')).join('')
    + braces.map(([from, to, words, up]) => brace(xs[from] + 2, xs[to + 1] - 4, up ? y - 4 : y + 44, words, up)).join('');
  return { height: y + (braces.some(item => !item[3]) ? 74 : 48), body };
}

const child = d => ({ name: d.name ?? 'このこ' });
const people = count => ({ words: count + 'にん', count });

function ordinalLine(d) {
  const blank = { words: '' };
  if (d.highlightA) return band([blank, child(d), { words: '？ひき' }, { name: d.nameB ?? 'このこ' }, blank],
    [[0, 1, `まえから ${d.highlightA}ばんめ`, true], [0, 3, `まえから ${d.highlightB}ばんめ`, false]]);
  if (d.ask === 'between') return band([blank, child(d), { words: '？にん' }, { name: d.nameB ?? 'このこ' }, blank],
    [[0, 1, `まえから ${d.frontIndex}ばんめ`, true], [3, 4, `うしろから ${d.backIndex}ばんめ`, false]], `ぜんぶで ${d.totalCount}にん`);
  if (d.beforeCount !== undefined) return band([people(d.beforeCount), child(d), people(d.afterCount)], [], 'みんなで ？にん');
  if (d.ask === 'back') return band([{ words: '', count: d.frontCount - 1 }, child(d), { words: '？にん' }], [[0, 1, `まえから ${d.frontCount}ばんめ`, true]], `ぜんぶで ${d.totalCount}にん`);
  if (d.frontCount !== undefined) return band([{ words: '', count: d.frontCount - 1 }, child(d), people(d.backCount)], [[0, 1, `まえから ${d.frontCount}ばんめ`, true]], 'みんなで ？にん');
  const counted = [[0, 1, `まえから ${d.frontIndex}ばんめ`, true],
    [1, 2, `うしろから ${d.ask === 'backIndex' ? '？' : d.backIndex}ばんめ`, false]];
  return band([blank, child(d), blank], counted, d.totalCount ? `ぜんぶで ${d.totalCount}にん` : 'みんなで ？にん');
}

function ordinalAddition(d) {
  // 「まえに 4にん、うしろに 4にん」 does not count the person in between.
  if (d.frontCount) return band([people(d.frontCount), child(d), people(d.behindCount)], [], 'みんなで ？にん');
  return band([{ words: '', count: d.frontInclusive - 1 }, child(d), people(d.behind)], [[0, 1, `まえから ${d.frontInclusive}ばんめ`, true]], 'みんなで ？にん');
}

function ringToss(d) {
  if (/たまいれ/.test(d.description)) {
    // A basket per try, with its balls in rows of four inside it.
    const basket = (x, label, count) => text(x + 70, 17, label, 13)
      + poly(`${x + 8},30 ${x + 132},30 ${x + 112},104 ${x + 28},104`, PAPER)
      + Array.from({ length: count }, (_, i) =>
        circle(x + 43 + (i % 4) * 18, 92 - Math.floor(i / 4) * 18, 8, RED)).join('');
    return { height: 112, body: basket(12, '1かいめ', d.firstCount) + basket(168, '2かいめ', d.secondCount) };
  }
  const panel = (x, label, count) => rect(x, 24, 140, 80, PAPER) + text(x + 70, 17, label, 13)
    + line(x + 70, 44, x + 70, 92, 'style="stroke:#a9742f;stroke-width:8"')
    + Array.from({ length: count }, (_, i) => `<ellipse cx="${x + 70}" cy="${88 - i * 12}" rx="28" ry="7" fill="none" stroke="#d85c4a" stroke-width="4"/>`).join('');
  return { height: 110, body: panel(12, '1かいめ', d.firstCount) + panel(168, '2かいめ', d.secondCount) };
}

function increase(d) {
  // Here the first number is the unknown one; drawing it would be the answer.
  if (d.total && d.initial === undefined) return { height: 76, body: rect(8, 8, 100, 60, PAPER) + text(58, 46, '？わ', 18)
    + arrow(122, 40) + text(133, 24, `＋${d.total - d.start}わ`, 13)
    + rect(164, 8, 148, 60, PAPER) + text(238, 44, `ぜんぶで ${d.total}わ`, 15) };
  const emoji = EMOJI[d.token] ?? '●';
  return { height: 76, body: tokens(emoji, d.initial, 24, 46, 5, 28) + arrow(122, 40) + text(133, 24, '＋？だい', 13)
    + rect(164, 8, 148, 60, PAPER) + text(238, 44, `ぜんぶで ${d.total}だい`, 15) };
}

function bundles(d) {
  const side = (x, value) => {
    let out = rect(x, 4, 148, 86, PAPER);
    for (let t = 0; t < value.tens; t++) out += rect(x + 12 + t * 30, 16, 24, 62, BLUE) + text(x + 24 + t * 30, 52, '10', 13);
    return out + Array.from({ length: value.ones }, (_, i) => circle(x + 58 + (i % 4) * 22, 26 + Math.floor(i / 4) * 24, 8, YELLOW)).join('');
  };
  return { height: 94, body: side(6, d.left) + side(166, d.right) };
}

function story(d) {
  const emoji = /かえる/.test(d.description) ? EMOJI.frog : /魚|さかな/.test(d.description) ? EMOJI.fish : EMOJI.bird;
  const panel = (i, label, count) => rect(4 + i * 106, 24, 100, 76, PAPER) + text(54 + i * 106, 17, label, 12)
    + tokens(emoji, count, 18 + i * 106, 46, 4, 23);
  const step = value => value < 0 ? `${-value} いなくなる` : `${value} くる`;
  return { height: 106, body: panel(0, 'はじめ', d.initial) + panel(1, step(d.step1), Math.abs(d.step1)) + panel(2, step(d.step2), Math.abs(d.step2)) };
}

const FILL = { red: RED, blue: BLUE, yellow: YELLOW, green: GREEN, orange: '#f5b36b', brown: '#c9a27e' };
const WATER = '#9fd0f5';

// A sine-shaped string over `span` pixels whose arc length is about `length` pixels.
function wave(x, y, span, length) {
  const points = amp => Array.from({ length: 61 }, (_, i) => [x + span * i / 60, y + amp * Math.sin(Math.PI * 6 * i / 60)]);
  const arc = ps => ps.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - ps[i][0], p[1] - ps[i][1]), 0);
  let lo = 0, hi = 60;
  for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (arc(points(mid)) < length) lo = mid; else hi = mid; }
  return points(lo).map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ');
}

function lengthCompare(d) {
  const items = d.items;
  if (d.orientation === 'vertical') {
    const unit = 22, ground = 150, gap = WIDTH / (items.length + 1);
    return { height: 180, body: line(20, ground, WIDTH - 20, ground) + items.map((item, i) => {
      const x = gap * (i + 1) - 22, base = (item.baseOffset || 0) * unit;
      return (base ? rect(x - 8, ground - base, 60, base, '#d9d9e3') : '')
        + (standing[namedIn(standing, item.label) ?? namedIn(standing, d.story)] ?? rect)(x, ground - base - item.length * unit, 44, item.length * unit, FILL[item.color] || BLUE)
        + text(x + 22, ground + 20, item.label, 13);
    }).join('') };
  }
  const span = item => (item.offset || 0) + (item.visualSpan || item.actualUnits || item.unitCount * (item.unitScale || 1) || item.length);
  const reference = d.referenceLength || 0;
  const unit = Math.min(30, 270 / Math.max(reference, ...items.map(span)));
  const left = 25;
  let y = 12, body = '';
  if (d.originLabel) body += text(left, 20, '🏠', 18) + text(left + 26, 20, d.originLabel, 13);
  if (d.originLabel) y = 30;
  if (d.referenceLabel) {
    body += text(WIDTH / 2, y + 8, d.referenceLabel, 13);
    if (reference) body += rect(left, y + 14, reference * unit, 10, '#c9a27e');
    y += reference ? 34 : 18;
  }
  for (const item of items) {
    const x = left + (item.offset || 0) * unit, color = FILL[item.color] || BLUE;
    const units = item.actualUnits || item.unitCount;
    body += `<text x="${left}" y="${y + 12}" font-size="13" font-weight="700" fill="${INK}">${esc(item.label)}</text>`;
    y += 18;
    if (item.curved !== undefined) {
      body += item.curved
        ? `<polyline points="${wave(x, y + 14, item.visualSpan * unit, item.length * unit)}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round"/>`
        : line(x, y + 14, x + item.visualSpan * unit, y + 14, `style="stroke:${color};stroke-width:6"`);
      // Yarn comes off a ball.
      if (/けいと/.test(item.label)) body += ball(x, y + 14, color);
      body += line(left, y - 2, left, y + 30, 'stroke-dasharray="3 4" style="stroke-width:1"')
        + line(left + item.visualSpan * unit, y - 2, left + item.visualSpan * unit, y + 30, 'stroke-dasharray="3 4" style="stroke-width:1"');
      y += 40;
    } else if (units) {
      const scale = item.unitScale || 1;
      const measured = lying[namedIn(lying, item.label) ?? (namedIn(lying, d.story) !== d.unitName ? namedIn(lying, d.story) : undefined)], one = lying[d.unitName];
      body += (measured ?? rect)(x, y, (item.actualUnits || item.unitCount * scale) * unit, 14, color)
        + Array.from({ length: item.unitCount }, (_, i) => (one ? one(x + i * scale * unit + 1, y + 18, scale * unit - 2, 16, color) : rect(x + i * scale * unit, y + 18, scale * unit, 16, PAPER))).join('');
      y += 46;
    } else {
      const drawn = lying[namedIn(lying, item.label) ?? namedIn(lying, d.story)], place = d.originLabel && placeOf(item.label);
      body += (drawn ?? rect)(x, y, item.length * unit, 16, color) + (place ? text(x + item.length * unit + 16, y + 15, place, 18) : '');
      y += 26;
    }
  }
  if (d.unitName) {
    const size = (items.find(item => item.unitCount)?.unitScale || 1) * unit;
    body += (lying[d.unitName] ?? ((a, b, c, e) => rect(a, b, c, e, PAPER)))(left, y, size, 16) + text(left + size + 50, y + 13, d.unitName + ' 1こ', 12); y += 22;
  }
  return { height: y + 6, body };
}

// [width, height] of each vessel; the drawing keeps the same baseline.
const VESSEL = { bottleWide: [70, 80], bottleNarrow: [34, 80], bottleSmall: [40, 56], bottleLarge: [66, 96], bottleTall: [36, 100],
  kettle: [66, 56], pot: [80, 44], bucket: [58, 66], pitcher: [50, 80], cupNarrow: [32, 70], cupWide: [66, 50] };

// Water is the color its name says (owner, 2027-01-01); water with no color in its name is blue.
const NAMED_WATER = [[/あか|赤/, '#e9796f'], [/きいろ|黄/, '#f5cf45'], [/みどり|緑/, '#7cc47f'], [/あお|青/, '#6fa8ee']];
const namedColor = label => NAMED_WATER.find(([name]) => name.test(label ?? ''))?.[1];
const waterOf = label => namedColor(label) ?? WATER;

// What the vessel is: said in its name, or by its shape.
const VESSEL_NAMES = [[/すいとう/, 'すいとう'], [/ペットボトル|ボトル/, 'ボトル'], [/びん|ビン/, 'びん'], [/やかん/, 'やかん'], [/なべ/, 'なべ'], [/コップ/, 'コップ']];
const vesselKind = c => VESSEL_NAMES.find(([name]) => name.test(c.label ?? ''))?.[1]
  ?? ({ kettle: 'やかん', pot: 'なべ', cupNarrow: 'コップ', cupWide: 'コップ', bottleNarrow: 'びん', bottleWide: 'びん', bottleSmall: 'びん', bottleLarge: 'びん', bottleTall: 'びん' })[c.shape];

function vessel(cx, base, c) {
  const [w, shapeHeight] = VESSEL[c.shape] || [50, 70], h = c.height ?? shapeHeight;
  const x = cx - w / 2, y = base - h, level = c.fillLevel === undefined ? 0 : c.fillLevel * (h - 4);
  let body = vesselKind(c) === 'やかん' && !c.fillLevel ? '' : rect(x, y, w, h, PAPER);
  if (level) body += `<rect x="${x + 2}" y="${base - 2 - level}" width="${w - 4}" height="${level}" fill="${waterOf(c.label)}"/>`;
  if (c.overflow && vesselKind(c) === 'コップ') body += `<path d="M${x + w} ${y + 8}q16 2 14 16q-2 10 -14 10" fill="none" stroke="${INK}" stroke-width="3.5"/>`;
    if (!c.overflow) body += vesselKind(c) === 'やかん' && !c.fillLevel ? kettle(x, y, w, h, PAPER) : vesselShape(vesselKind(c), x, y, w, h);
  if (c.shape === 'bucket') body += `<path d="M${x} ${y}q${w / 2} -24 ${w} 0" fill="none" stroke="${INK}" stroke-width="2"/>`;
  if (c.shape === 'pitcher') body += `<path d="M${x + w} ${y + 16}q22 18 0 36" fill="none" stroke="${INK}" stroke-width="3"/>`;
  // Overflowing: the water stands above the rim, runs down both sides and lies in a pool below.
  if (c.overflow) {
    const water = waterOf(c.label);
    const drop = (a, b) => `<path d="M${a} ${b - 9}q7 9 0 12q-7 -3 0 -12Z" fill="${water}" stroke="${INK}" stroke-width="1"/>`;
    body += `<ellipse cx="${cx}" cy="${base + 3}" rx="${w / 2 + 18}" ry="5" fill="${water}" stroke="${INK}" stroke-width="1"/>`
      + rect(x, y, w, h, water)
      + `<path d="M${x - 4} ${y + 1}Q${cx} ${y - 14} ${x + w + 4} ${y + 1}Z" fill="${water}" stroke="${INK}" stroke-width="1.5"/>`
      + drop(x - 9, y + 14) + drop(x - 12, y + 34) + drop(x - 10, y + h - 4) + drop(x + w + 22, y + 22) + drop(x + w + 24, y + h - 2);
  }
  return body;
}

function capacityCompare(d) {
  const list = d.containers;
  if (d.mode === 'pourDirect') {
    const [a, from] = list;
    // The same water after pouring: it takes the same room in the new vessel (owner's check).
    const size = c => VESSEL[c.shape] || [50, 70];
    const water = (size(a)[0] - 4) * (size(a)[1] - 4) * (a.fillLevel ?? 1);
    const [bw, bh] = size(from), level = water / (bw - 4);
    const b = from.overflow ? from : from.fillLevel === 1 ? { ...from, height: Math.round(level) + 4, fillLevel: 1 }
      : { ...from, fillLevel: Math.min(1, level / (bh - 4)) };
    return { height: 150, body: vessel(70, 122, a) + arrow(148, 80) + vessel(240, 122, b)
      + text(70, 142, a.label + '（いれる まえ）', 12) + text(240, 142, b.label + '（うつした あと）', 12) };
  }
  const cell = WIDTH / list.length;
  if (list.every(c => c.cupCount === undefined)) {
    return { height: 152, body: list.map((c, i) => vessel(cell * (i + 0.5), 124, c) + text(cell * (i + 0.5), 142, c.label, 12)).join('') };
  }
  const rows = Math.ceil(Math.max(...list.map(c => c.cupCount)) / 5);
  // A tall bottle needs a lower base line so that its top stays in the picture.
  const base = Math.max(92, ...list.map(c => (VESSEL[c.shape] || [50, 70])[1] + 24)), down = base - 92;
  return { height: 130 + down + rows * 26, body: list.map((c, i) => {
    const cx = cell * (i + 0.5);
    return vessel(cx, base, c) + text(cx, base + 16, c.label, 12) + Array.from({ length: c.cupCount }, (_, n) =>
      cup(cx - 62 + (n % 5) * 26, base + 26 + Math.floor(n / 5) * 26, 17, 20, WATER)).join('');
  }).join('') };
}

function areaGridCompare(d) {
  const shapes = d.shapes;
  const cellsOf = s => s.rowCounts || Array.from({ length: s.height }, () => s.width);
  const widthOf = s => Math.max(...cellsOf(s)), heightOf = s => cellsOf(s).length;
  const grid = d.mode === 'gridCount' || d.mode === 'gridCompare';
  const draw = (s, x, base, unit, fill) => grid
    ? cellsOf(s).map((n, row) => Array.from({ length: n }, (_, col) =>
      rect(x + col * unit, base - (heightOf(s) - row) * unit, unit, unit, fill)).join('')).join('')
    : rect(x, base - s.height * unit, s.width * unit, s.height * unit, fill, 'fill-opacity="0.65"');
  if (d.mode === 'overlap' && !/並べ/.test(d.description)) {
    const unit = 28, x = 90, base = 12 + Math.max(...shapes.map(heightOf)) * unit;
    return { height: base + 34, body: shapes.map(s => draw(s, x, base, unit, FILL[s.color] || BLUE)).join('')
      + shapes.map((s, i) => rect(20 + i * 150, base + 12, 14, 14, FILL[s.color] || BLUE)
        + `<text x="${40 + i * 150}" y="${base + 24}" font-size="12" font-weight="700" fill="${INK}">${esc(s.label)}</text>`).join('') };
  }
  const cell = WIDTH / shapes.length;
  const unit = Math.min(28, (cell - 20) / Math.max(...shapes.map(widthOf)));
  const base = 12 + Math.max(...shapes.map(heightOf)) * unit;
  return { height: base + 28, body: shapes.map((s, i) => draw(s, cell * i + (cell - widthOf(s) * unit) / 2, base, unit, FILL[s.color] || BLUE)
    + text(cell * (i + 0.5), base + 20, s.label, 12)).join('') };
}

function pictureGraphLayout(d) {
  const layouts = d.layouts || [{ rows: d.rows }];
  // Pictures are drawn as large as the card allows (owner, 2027-01-01). A bigger picture is one and a
  // half times the usual one and takes that much more room, so its row looks longer.
  const size = row => (row.iconScale || 1) > 1 ? 1.5 : 1;
  const rows = layouts.flatMap(layout => layout.rows);
  const gap = row => row.gap || 1;
  const unit = Math.min(40, ...rows.map(row => 204 / ((((row.startOffset || 0) + (row.count - 1) * gap(row)) + 0.5) * size(row))));
  // Rows of the same picture size share it; only the spacing may then differ.
  const base = row => Math.floor(Math.min(30, ...rows.filter(other => size(other) === size(row)).map(other => gap(other) * unit / 1.22)));
  let y = 8, body = '';
  for (const layout of layouts) {
    if (layout.id) { body += text(16, y + 14, layout.id, 16); y += 4; }
    for (const row of layout.rows) {
      const px = Math.round(base(row) * size(row)), height = Math.max(36, Math.round(px * 1.35)), pitch = unit * size(row);
      body += `<text x="32" y="${y + height / 2 + 5}" font-size="14" font-weight="700" fill="${INK}">${esc(row.label)}</text>`
        + Array.from({ length: row.count }, (_, i) => text(76 + px * 0.6 + ((row.startOffset || 0) + i * gap(row)) * pitch,
          y + height / 2 + px * 0.36, EMOJI[row.token] || '●', px)).join('');
      y += height;
    }
    y += 6;
    if (layout.id && layout !== layouts.at(-1)) body += line(8, y - 3, WIDTH - 8, y - 3, 'style="stroke-width:1"');
  }
  return { height: y + 4, body };
}

const gradeTwoMakers = gradeTwoFigures({ text, rect, circle, line, poly, arrow, INK, BLUE, YELLOW, RED, GREEN, PAPER, WIDTH, namedColor });

// Number cards in a row; a named group gets its own row with its name in front.
function numberCards(d) {
  const colors = { red: RED, blue: BLUE, green: GREEN, yellow: YELLOW };
  const named = d.groups.some(group => group.label), left = named ? 48 : 0;
  const body = d.groups.map((group, row) => {
    const step = Math.min(56, (WIDTH - 16 - left) / group.cards.length), y = 10 + row * 66;
    const x0 = left + (WIDTH - left - step * group.cards.length) / 2;
    return (group.label ? text(28, y + 35, group.label, 16) : '') + group.cards.map((card, i) =>
      rect(x0 + i * step + 3, y, step - 6, 56, colors[group.color] ?? PAPER) + text(x0 + i * step + step / 2, y + 37, card, 24)).join('');
  }).join('');
  return { height: 10 + d.groups.length * 66, body };
}

const makers = {
  numberCards,
  hundredChart, indirectComparePair, lengthCompare, capacityCompare, areaGridCompare, pictureGraphLayout,
  solidShapeShowcase: showcase, shapeBoard, positionGrid, numberLineStep5: numberLine, ordinalLine,
  ordinalAdditionLine: ordinalAddition, ringTossScore: ringToss, increaseUnknownGain: increase,
  compareBundlesAndOnes: bundles, threeStepStory: story,
  magicTriangle, balanceScale, tapeSumDifference, kukuTableFrame, clockLater, productTriangle, coinTray, clockShowcase, analogClock, coinTypes, numberSequence, townMapGrid: townMap, unitMeasureBar: unitBars,
  ...gradeTwoMakers,
};

const PIECES = [BLUE, RED, GREEN, '#c9b3ee'];

// Places 1x2 tiles on the cells; undefined when it cannot be done.
function tiling(cells) {
  if (!cells.length) return [];
  const [first, ...rest] = [...cells].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [dr, dc] of [[0, 1], [1, 0]]) {
    const i = rest.findIndex(([r, c]) => r === first[0] + dr && c === first[1] + dc);
    if (i < 0) continue;
    const others = tiling(rest.filter((_, k) => k !== i));
    if (others) return [[first, rest[i]], ...others];
  }
  return undefined;
}

// How each shape is filled; a shape that cannot be filled is chequered to show why.
function tileSolution(d) {
  const size = 26;
  const body = d.options.map((option, i) => {
    const left = 34 + (i % 2) * 160, top = 12 + Math.floor(i / 2) * 140;
    const pieces = tiling(option.cells);
    let part = text(left - 18, top + 14, option.label, 16);
    if (pieces) {
      part += pieces.map(([[r1, c1], [r2, c2]], k) => rect(left + c1 * size + 1, top + r1 * size + 1,
        (c2 - c1 + 1) * size - 2, (r2 - r1 + 1) * size - 2, PIECES[k % 4])
        // Each tile is two squares: the middle line shows it, as on the four tiles of the question.
        + (r1 === r2
          ? line(left + c2 * size, top + r1 * size + 1, left + c2 * size, top + (r1 + 1) * size - 1, 'style="stroke-width:2"')
          : line(left + c1 * size + 1, top + r2 * size, left + (c1 + 1) * size - 1, top + r2 * size, 'style="stroke-width:2"'))).join('');
      part += text(left + 40, top + 122, 'ならべられる', 12);
    } else {
      const dark = option.cells.filter(([r, c]) => (r + c) % 2 === 0).length;
      part += option.cells.map(([r, c]) => rect(left + c * size, top + r * size, size, size, (r + c) % 2 ? PAPER : '#59628c')).join('');
      part += text(left + 40, top + 122, `くろ ${dark}・しろ ${option.cells.length - dark}`, 12);
    }
    return part;
  }).join('');
  return { height: 12 + Math.ceil(d.options.length / 2) * 140, body };
}

const INDIRECT = { 'あか': RED, 'あお': BLUE, 'きいろ': YELLOW, 'みどり': GREEN, 'しろ': PAPER, 'ももいろ': '#f4b9d0', 'みずいろ': '#b8e4f5', 'つくえ': '#c9a27e' };

// Two comparisons side by side. Sizes come from the data; no number is written.
function indirectComparePair(d) {
  const full = /満杯/.test(d.description) ? 4 : 5;
  const item = (cx, label, value) => {
    const color = INDIRECT[label] || BLUE;
    if (d.metric === 'area') {
      // A handkerchief: hemmed cloth.
      const side = 14 * value;
      return rect(cx - side / 2, 110 - side, side, side, color) + `<rect x="${cx - side / 2 + 4}" y="${114 - side}" width="${side - 8}" height="${side - 8}" fill="none" stroke="${INK}" stroke-width="1" stroke-dasharray="3 3"/>`;
    }
    const level = Math.min(value / full, 1) * 66;
    // An open cup of the same shape for each; its colour is a band at the foot, not a lid.
    return `<path d="M${cx - 22} 40V110H${cx + 22}V40" fill="${PAPER}" stroke="${INK}" stroke-width="2"/>`
      + `<rect x="${cx - 20}" y="${108 - level}" width="40" height="${level}" fill="${WATER}"/>`
      + (value > full ? text(cx - 30, 52, '💧', 14) + text(cx + 30, 52, '💧', 14) : '') + rect(cx - 22, 110, 44, 8, color);
  };
  // Each comparison is headed, so that the thing shown twice is read as two tries.
  const head = (x, y, i) => text(x, y, `${i + 1}かいめ`, d.metric === 'length' ? 16 : 12);
  if (d.metric === 'length') {
    // The two tries stand side by side: a low picture is not made small to fit a phone (e1.t19).
    const unit = 92 / Math.max(...d.panels.flatMap(p => [p.leftValue, p.rightValue]));
    return { height: 104, body: d.panels.map((p, i) => head(80 + i * 160, 18, i)
      + [[p.leftLabel, p.leftValue], [p.rightLabel, p.rightValue]].map(([label, value], k) => {
        const y = 32 + k * 36, x = i * 160 + 6;
        const width = value * unit;
        return `<text x="${x}" y="${y + 17}" font-size="16" font-weight="700" fill="${INK}">${esc(label)}</text>`
          + (label === 'つくえ' ? rect(x + 56, y, width, 8, '#c9a27e') + rect(x + 60, y + 8, 5, 18, '#a9742f') + rect(x + 47 + width, y + 8, 5, 18, '#a9742f')
            : rect(x + 56, y, width, 24, INDIRECT[label] || BLUE));
      }).join('') + line(i * 160 + 62, 26, i * 160 + 62, 100, 'style="stroke-width:1"')).join('') + line(160, 8, 160, 100, 'style="stroke-width:1"') };
  }
  // 「かさねて くらべました」: the smaller cloth lies on the larger, with one corner together.
  const laid = d.metric === 'area' && /かさね/.test(d.story ?? '');
  const onTop = (cx, p) => {
    const pairs = [[p.leftLabel, p.leftValue], [p.rightLabel, p.rightValue]].sort((a, b) => b[1] - a[1]);
    const x = cx - pairs[0][1] * 9;
    return pairs.map(([label, value]) => {
      const side = 18 * value;
      return rect(x, 112 - side, side, side, INDIRECT[label] || BLUE) + `<rect x="${x + 4}" y="${116 - side}" width="${side - 8}" height="${side - 8}" fill="none" stroke="${INK}" stroke-width="1" stroke-dasharray="3 3"/>`;
    }).join('');
  };
  return { height: 158, body: line(160, 10, 160, 150, 'style="stroke-width:1"') + d.panels.map((p, i) => {
    const left = 45 + i * 160, right = 115 + i * 160;
    return head(80 + i * 160, 18, i) + `<g transform="translate(0 16)">` + (laid ? onTop(80 + i * 160, p) : item(left, p.leftLabel, p.leftValue) + item(right, p.rightLabel, p.rightValue))
      + (laid && p.leftValue > p.rightValue ? text(left, 134, p.rightLabel, 12) + text(right, 134, p.leftLabel, 12) : text(left, 134, p.leftLabel, 12) + text(right, 134, p.rightLabel, 12)) + '</g>';
  }).join('') };
}

// A piece cut out of the table of numbers from 1 to 100.
function hundredChart(d) {
  const size = 48, cross = /十字/.test(d.description);
  const x0 = (WIDTH - d.rows[0].length * size) / 2;
  return { height: 20 + d.rows.length * size, body: d.rows.map((row, r) => row.map((value, c) =>
    value === null && cross ? '' : rect(x0 + c * size, 10 + r * size, size, size, value === '?' ? YELLOW : PAPER)
      + (value === null ? '' : text(x0 + c * size + size / 2, 10 + r * size + 31, value === '?' ? '？' : value, 20))).join('')).join('') };
}

// Each side adds up to 12 with 4, 5 and 6 in the corners.
function magicSolution() {
  const { height, body } = magicTriangle();
  return { height, body: body + [4, 3, 5, 1, 6, 2].map((n, i) => text(TRIANGLE[i][0], TRIANGLE[i][1] + 8, n, 24)).join('') };
}

// The equation after the move: the stick that moved is red, its old place dashed.
function stickSolution(equation, answer) {
  const start = toCells(equation), now = toCells(answer);
  const digit = { a: [6, 0, 34, 0], b: [40, 4, 40, 34], c: [40, 42, 40, 72], d: [6, 76, 34, 76], e: [0, 42, 0, 72], f: [0, 4, 0, 34], g: [6, 38, 34, 38] };
  const sign = { m: [4, 38, 36, 38], v: [20, 22, 20, 54], l: [4, 58, 36, 58] };
  const step = 300 / now.length;
  const body = now.map((cell, i) => {
    const x = 10 + i * step + (step - 40) / 2;
    const stick = (slot, style) => {
      const [a, b, c, e] = (cell.sign ? sign : digit)[slot];
      return line(x + a, 20 + b, x + c, 20 + e, style);
    };
    return [...cell.on].map(slot => stick(slot, `style="stroke:${start[i].on.includes(slot) ? '#d9822b' : '#d63a2f'};stroke-width:7"`)).join('')
      + [...start[i].on].filter(slot => !cell.on.includes(slot)).map(slot => stick(slot, 'stroke-dasharray="4 5" style="stroke:#9aa0b8;stroke-width:4"')).join('');
  }).join('');
  return { height: 128, body: body + text(160, 118, 'あかい ぼうを うごかしたよ', 12) };
}

// Countable line of people (or animals) shown only in the explanation so the question diagram stays unspoiled.
function ordinalSolution(d) {
  const iconFor = name => /いぬ/.test(name ?? '') ? '🐶' : /ねこ/.test(name ?? '') ? '🐱' : '🧒';
  const marks = new Map();
  let total = 0, range = undefined;
  const animalOnly = d.highlightA !== undefined;
  if (d.proposedKind === 'ordinalAdditionLine') {
    if (d.frontCount !== undefined) {
      total = d.frontCount + 1 + d.behindCount;
      marks.set(d.frontCount + 1, { name: d.name ?? 'このこ', icon: iconFor(d.name) });
    } else {
      total = d.frontInclusive + d.behind;
      marks.set(d.frontInclusive, { name: d.name ?? 'このこ', icon: iconFor(d.name) });
    }
  } else if (d.highlightA !== undefined) {
    total = d.highlightB;
    marks.set(d.highlightA, { name: d.name ?? 'このこ', icon: iconFor(d.name) });
    marks.set(d.highlightB, { name: d.nameB ?? 'このこ', icon: iconFor(d.nameB) });
    range = [d.highlightA + 1, d.highlightB - 1];
  } else if (d.ask === 'between') {
    total = d.totalCount;
    const p1 = d.frontIndex, p2 = d.totalCount - d.backIndex + 1;
    marks.set(p1, { name: d.name ?? 'このこ', icon: iconFor(d.name) });
    marks.set(p2, { name: d.nameB ?? 'このこ', icon: iconFor(d.nameB) });
    range = [p1 + 1, p2 - 1];
  } else if (d.beforeCount !== undefined) {
    total = d.beforeCount + 1 + d.afterCount;
    marks.set(d.beforeCount + 1, { name: d.name ?? 'このこ', icon: iconFor(d.name) });
  } else if (d.ask === 'back') {
    total = d.totalCount;
    marks.set(d.frontCount, { name: d.name ?? 'このこ', icon: iconFor(d.name) });
    range = [d.frontCount + 1, d.totalCount];
  } else if (d.frontCount !== undefined) {
    total = d.frontCount + d.backCount;
    marks.set(d.frontCount, { name: d.name ?? 'このこ', icon: iconFor(d.name) });
  } else {
    total = d.totalCount ?? (d.frontIndex + d.backIndex - 1);
    marks.set(d.frontIndex, { name: d.name ?? 'このこ', icon: iconFor(d.name) });
  }
  const perRow = total <= 8 ? total : Math.ceil(total / 2);
  const rowCount = Math.ceil(total / perRow);
  const step = Math.min(44, 292 / perRow), cw = Math.floor(step - 4);
  const x0 = (WIDTH - perRow * step) / 2;
  let body = `<text x="${x0}" y="16" font-size="11" font-weight="700" text-anchor="start" fill="${INK}">まえ →</text>`;
  if (rowCount === 1) body += `<text x="${x0 + perRow * step}" y="16" font-size="11" font-weight="700" text-anchor="end" fill="${INK}">うしろ</text>`;
  for (let i = 1; i <= total; i++) {
    const row = Math.floor((i - 1) / perRow), col = (i - 1) % perRow;
    const cx = x0 + col * step + step / 2, rowY = 24 + row * 68;
    const hit = marks.get(i), inRange = range && i >= range[0] && i <= range[1];
    const fill = hit ? RED : inRange ? YELLOW : PAPER;
    body += rect(cx - cw / 2, rowY, cw, 42, fill);
    if (hit) {
      const half = hit.name.length * 5.5 + 4;
      const nx = Math.max(half + 4, Math.min(WIDTH - half - 4, cx));
      body += text(cx, rowY + 20, hit.icon, 17) + text(cx, rowY + 37, i, 11) + text(nx, rowY + 56, hit.name, 11);
    } else if (animalOnly) {
      body += circle(cx, rowY + 15, 6, inRange ? '#e5a93c' : BLUE) + text(cx, rowY + 37, i, 11);
    } else {
      body += text(cx, rowY + 20, '🧒', 17) + text(cx, rowY + 37, i, 11);
    }
  }
  if (rowCount > 1) body += `<text x="${WIDTH - 12}" y="${24 + rowCount * 68 + 6}" font-size="11" font-weight="700" text-anchor="end" fill="${INK}">うしろ</text>`;
  return { height: rowCount === 1 ? 90 : 24 + rowCount * 68 + 14, body };
}

const asFigure = ({ height, body }, label) => ({ kind: 'devFigure', width: WIDTH, height, label,
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${height}">${rect(1, 1, WIDTH - 2, height - 2, '#eef3ff')}${body}</svg>` });

/** A figure for the explanation of the questions whose answer is an arrangement. */
export function solutionFor(question) {
  const d = question.diagram;
  if (d?.kind === 'matchstick') return asFigure(stickSolution(d.equation, question.answers?.[0] ?? question.answer), 'かいせつの え');
  if (d?.proposedKind === 'numberLineStep5') return asFigure(numberLine({ ...d, hidden: undefined }), 'かいせつの え');
  if (d?.proposedKind === 'magicTriangle') return asFigure(magicSolution(), 'かいせつの え');
  if (d?.proposedKind === 'ordinalLine' || d?.proposedKind === 'ordinalAdditionLine') return asFigure(ordinalSolution(d), 'かいせつの え');
  if (d?.options && d.tileSize) return asFigure(tileSolution(d), 'かいせつの え');
  return undefined;
}

/** Returns the app diagram for a proposed figure, or undefined when it cannot be drawn. */
export function drawProposed(diagram) {
  const make = makers[diagram.proposedKind];
  if (!make) return undefined;
  const { height, body } = make(diagram);
  const fill = diagram.proposedKind === 'magicTriangle' ? { slots: TRIANGLE, numbers: [1, 2, 3, 4, 5, 6],
    ...(diagram.judge ? { judge: diagram.judge, lines: diagram.lines } : {}) } : {};
  // The pictured story is read aloud with its counts; other figures keep a short name.
  const label = diagram.proposedKind === 'threeStepStory'
    ? `はじめ ${diagram.initial}。${[diagram.step1, diagram.step2].map(v => v < 0 ? `${-v} いなくなる` : `${v} くる`).join('。')}`
    : 'もんだいの え';
  // Text in a figure cannot carry furigana, so the words that would need it are written in kana.
  const kana = body.replace(/(<text[^>]*>)([^<]*)/g, (all, tag, words) => tag + words.replace(/こ分/g, 'こぶん').replace(/円/g, 'えん')
    .replace(/人数/g, 'にんずう').replace(/数/g, 'かず').replace(/□人/g, '□にん'));
  return { kind: 'devFigure', ...fill, width: WIDTH, height, label,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${height}">${rect(1, 1, WIDTH - 2, height - 2, '#eef3ff')}${kana}</svg>` };
}
