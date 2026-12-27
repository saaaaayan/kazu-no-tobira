// DEV only (C37): simple SVG drawings for K40's figures that the app has no component for.
// A drawing shows only what the question states; it never writes the answer.
const INK = '#29345d', BLUE = '#8fb8ee', YELLOW = '#f6d778', RED = '#ee9c8f', GREEN = '#a9d99a', PAPER = '#fffdf5';
const EMOJI = { apple: '🍎', flower: '🌼', star: '⭐', cat: '🐱', dog: '🐶', bear: '🐻', car: '🚗', train: '🚃', balloon: '🎈', orange: '🍊', strawberry: '🍓', bird: '🐦', frog: '🐸' };
const WIDTH = 320;

const esc = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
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
  if (type === 'ball') return circle(x + 40, y + 36, 28, BLUE) + `<ellipse cx="${x + 31}" cy="${y + 25}" rx="9" ry="6" fill="#fff" opacity="0.8"/>`;
  if (type === 'cylinder') return `<path d="M${x + 18} ${y + 16}v40a22 9 0 0 0 44 0v-40" fill="${GREEN}" stroke="${INK}" stroke-width="2"/>`
    + `<ellipse cx="${x + 40}" cy="${y + 16}" rx="22" ry="9" fill="${on('circle') ?? '#d5efcd'}" stroke="${INK}" stroke-width="2"/>`;
  if (type === 'triangularPrism') return poly(`${x + 12},${y + 26} ${x + 40},${y + 8} ${x + 70},${y + 28}`, on('triangle') ?? '#fbe9b4')
    + poly(`${x + 12},${y + 26} ${x + 70},${y + 28} ${x + 70},${y + 60} ${x + 12},${y + 58}`, YELLOW);
  return poly(`${x + 12},${y + 24} ${x + 28},${y + 10} ${x + 70},${y + 10} ${x + 54},${y + 24}`, on('square') ?? '#cfe0f8')
    + poly(`${x + 54},${y + 24} ${x + 70},${y + 10} ${x + 70},${y + 46} ${x + 54},${y + 60}`, '#6f98d0')
    + poly(`${x + 12},${y + 24} ${x + 54},${y + 24} ${x + 54},${y + 60} ${x + 12},${y + 60}`, BLUE);
}
const named = (item, x, y, face) => solid(item.solidType, x, y, face) + text(x + 40, y + 84, item.objectName, 12);

function showcase(d) {
  const items = d.items;
  if (d.scene === 'single') return { height: 100, body: named(items[0], 120, 4) };
  if (d.scene === 'traceFace') {
    const item = items[0];
    const sides = item.solidType === 'triangularPrism' && /側面/.test(d.description)
      ? poly('132,30 190,32 190,64 132,62', '#f2b766') : '';
    return { height: 130, body: solid(item.solidType, 120, 4, item.highlightFace) + sides
      + poly('70,96 250,96 230,124 90,124', PAPER) + text(160, 115, 'かみ', 12) + text(262, 40, item.objectName, 12) };
  }
  if (d.scene === 'rollTest') {
    if (items.length === 1) return { height: 100, body: solid('cylinder', 50, 4) + text(90, 92, 'たてに おく', 12)
      + `<g transform="rotate(90 230 40)">${solid('cylinder', 190, 4)}</g>` + text(230, 92, 'よこに おく', 12) };
    const list = /四角い積み木/.test(d.description) ? [...items, { solidType: 'box', objectName: 'しかくい つみき' }] : items;
    return { height: 180, body: poly('10,60 310,150 10,150', '#d9c7a0')
      + list.map((item, i) => `<g transform="translate(${14 + i * 96} ${22 + i * 29}) scale(0.8)">${solid(item.solidType, 0, 0)}</g>`
        + text(46 + i * 96, 168, item.objectName, 12)).join('') };
  }
  if (/枠/.test(d.description)) {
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
    + Array.from({ length: d.count }, (_, i) => rect(186 + i * 30, 6, 24, 48, BLUE)).join('') + body };
}

function magicTriangle() {
  const points = [[160, 34], [105, 116], [50, 198], [160, 198], [270, 198], [215, 116]];
  return { height: 232, body: line(160, 34, 50, 198) + line(50, 198, 270, 198) + line(270, 198, 160, 34)
    + points.map(([x, y]) => circle(x, y, 22, PAPER)).join('') };
}

function shapeBoard(d) {
  if (d.options && d.tileSize) return tilePuzzle(d);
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
  if (d.mode === 'split') {
    const cut = d.parts === 'triangle' ? line(110, 116, 210, 16, dash) : line(160, 16, 160, 116, dash);
    return { height: 132, body: rect(110, 16, 100, 100, YELLOW) + cut };
  }
  const pair = (x, y) => poly(`${x},${y} ${x + 70},${y} ${x},${y + 70}`, BLUE) + poly(`${x + 70},${y} ${x + 70},${y + 70} ${x},${y + 70}`, YELLOW);
  if (d.transform === 'flip') return { height: 100, body: pair(30, 15) + arrow(130, 50)
    + poly('240,15 240,85 170,85', BLUE) + poly('240,15 310,85 240,85', YELLOW) };
  if (d.transform === 'slide') return { height: 100, body: pair(20, 15) + arrow(112, 50)
    + poly('150,85 220,15 220,85', BLUE) + poly('220,15 290,15 220,85', YELLOW) };
  if (d.shape === 'rectangle') return { height: 110, body: pair(90, 20)
    + poly('160,20 230,20 160,90', RED) + poly('230,20 230,90 160,90', GREEN) };
  if (d.shape === 'largeTriangle') return { height: 150, body: poly('160,10 125,70 195,70', BLUE)
    + poly('125,70 90,130 160,130', YELLOW) + poly('125,70 195,70 160,130', RED) + poly('195,70 160,130 230,130', GREEN) };
  return { height: 110, body: pair(125, 20) };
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

function people(total, mark, y) {
  const gap = 270 / total, r = Math.min(10, gap / 2 - 2);
  const x = i => 44 + gap * (i + 0.5);
  return { x, gap, body: text(18, y + 5, 'まえ', 13) + Array.from({ length: total }, (_, i) => circle(x(i), y, r, i === mark - 1 ? RED : PAPER)).join('') };
}
const brace = (x1, x2, y, label, up) => {
  const tip = up ? y - 8 : y + 8;
  const half = label.length * 6.5 + 3;
  return `<path d="M${x1} ${y}V${tip}H${x2}V${y}" fill="none" stroke="${INK}" stroke-width="2"/>` + text(Math.min(WIDTH - half, Math.max(half, (x1 + x2) / 2)), up ? tip - 6 : tip + 16, label, 13);
};

// Trial road variants: positions counted from either end, or numbers before and after one child.
function ordinalPositions(d) {
  const total = d.totalCount ?? (d.highlightB ? d.highlightB + 1
    : d.beforeCount !== undefined ? d.beforeCount + d.afterCount + 1 : d.frontIndex + d.backIndex - 1);
  const marks = d.highlightA ? [d.highlightA, d.highlightB]
    : d.beforeCount !== undefined ? [d.beforeCount + 1]
    : d.ask === 'between' ? [d.frontIndex, total - d.backIndex + 1] : [d.frontIndex];
  const gap = 270 / total, r = Math.min(10, gap / 2 - 1.5), y = 66;
  const x = i => 40 + gap * (i + 0.5);
  let body = text(18, y + 5, 'まえ', 13) + (d.ask === 'between' ? '' : text(298, y - 22, 'うしろ', 13))
    + Array.from({ length: total }, (_, i) => circle(x(i), y, r, marks.includes(i + 1) ? RED : PAPER)).join('');
  const span = (from, to, label, up) => brace(x(from) - r, x(to) + r, up ? 50 : 82, label, up);
  if (d.ask === 'between') {
    body += span(marks[0], marks[1] - 2, '？', false) + span(0, marks[0] - 1, `まえから ${marks[0]}ばんめ`, true)
      + (d.highlightA ? '' : span(marks[1] - 1, total - 1, `うしろから ${d.backIndex}ばんめ`, true));
    if (d.highlightA) body += text(x(marks[1] - 1), 30, `まえから ${marks[1]}ばんめ`, 12);
  } else if (d.beforeCount !== undefined) {
    body += span(0, d.beforeCount - 1, `まえに ${d.beforeCount}にん`, true)
      + span(d.beforeCount + 1, total - 1, `うしろに ${d.afterCount}にん`, false);
  } else {
    body += span(0, d.frontIndex - 1, `まえから ${d.frontIndex}ばんめ`, true)
      + span(d.frontIndex - 1, total - 1, d.backIndex ? `うしろから ${d.backIndex}ばんめ` : 'うしろから ？ばんめ', false);
  }
  return { height: 124, body: body + (d.totalCount ? text(160, 16, `ぜんぶで ${d.totalCount}にん`, 13) : '') };
}

function coinTray(d) {
  const coin = (x, y, value) => circle(x, y, value === 1 ? 10 : 13, value === 100 ? '#d9dde6' : value === 10 ? '#d99a62' : '#eef0f4')
    + text(x, y + 4, value, value === 100 ? 9 : 11);
  const wide = d.groups.length === 1;
  const perRow = wide ? 10 : 5, width = wide ? 312 : 154;
  let bottom = 0;
  const panels = d.groups.map((group, g) => {
    const left = 4 + g * 158;
    const coins = [...Array(group.coins100 ?? 0).fill(100), ...Array(group.coins10 ?? 0).fill(10), ...Array(group.coins1 ?? 0).fill(1)];
    // Ten-yen and one-yen coins start on separate rows.
    let row = 0, col = 0;
    const drawn = coins.map((value, i) => {
      if (i && (col === perRow || value !== coins[i - 1])) { row++; col = 0; }
      return coin(left + 20 + col++ * 29, 40 + row * 30, value);
    }).join('');
    bottom = Math.max(bottom, 40 + row * 30 + 20);
    return { left, label: group.label, drawn };
  });
  return { height: bottom + 4, body: panels.map(p => rect(p.left, 4, width, bottom - 4, PAPER) + text(p.left + width / 2, 20, p.label, 13) + p.drawn).join('') };
}

function clock(cx, cy, r, hour, minute) {
  const at = (deg, length) => [cx + Math.sin(deg * Math.PI / 180) * length, cy - Math.cos(deg * Math.PI / 180) * length];
  const [hx, hy] = at((hour % 12) * 30 + minute / 2, r * 0.45);
  const [mx, my] = at(minute * 6, r * 0.66);
  return circle(cx, cy, r, PAPER)
    + Array.from({ length: 12 }, (_, i) => { const [x, y] = at((i + 1) * 30, r - 9); return text(x, y + 4, i + 1, 10); }).join('')
    + line(cx, cy, hx, hy, 'style="stroke-width:5"') + line(cx, cy, mx, my, 'style="stroke:#c8452f;stroke-width:3"') + circle(cx, cy, 3, INK);
}

function clockShowcase(d) {
  const columns = d.clocks.length === 1 ? 1 : d.clocks.length === 3 ? 3 : 2;
  const cell = 312 / columns, r = columns === 3 ? 48 : 58, rowHeight = r * 2 + 30;
  return { height: Math.ceil(d.clocks.length / columns) * rowHeight + 8, body: d.clocks.map((item, i) => {
    const cx = 4 + cell * (i % columns) + cell / 2, top = 6 + Math.floor(i / columns) * rowHeight;
    return clock(cx, top + r, r, item.hour, item.minute) + text(cx, top + r * 2 + 18, item.label ?? '', 13);
  }).join('') };
}

function townMap(d) {
  const ref = d.referenceCell;
  return { height: d.rows * 92 + 8, body: d.cells.map(cell => {
    const x = 10 + (cell.col - 1) * 101, y = 6 + (cell.row - 1) * 92;
    const marked = ref && ref.row === cell.row && ref.col === cell.col;
    return rect(x, y, 96, 88, marked ? YELLOW : PAPER)
      + `<g transform="translate(${x + 20} ${y + 2}) scale(0.7)">${solid(cell.shape, 0, 0)}</g>` + text(x + 48, y + 80, cell.label, 12);
  }).join('') };
}

// Units of the same size share one length, so longer strings really look longer.
function unitBars(d) {
  const size = unit => unit === 'large' ? 1.6 : unit === 'small' ? 0.95 : 1;
  const longest = Math.max(...d.items.map(item => item.units * size(item.unitSize)));
  const step = Math.min(26, 228 / longest);
  return { height: d.items.length * 58 + 8, body: d.items.map((item, i) => {
    const y = 8 + i * 58, w = step * size(item.unitSize);
    return text(38, y + 24, item.label, 12) + rect(76, y + 4, w * item.units, 14, /あお/.test(item.label) ? BLUE : /き/.test(item.label) ? YELLOW : RED)
      + Array.from({ length: item.units }, (_, n) => rect(76 + n * w, y + 24, w - 1.5, 16, PAPER)).join('')
      + text(76 + w * item.units / 2, y + 53, d.unitName, 11);
  }).join('') };
}

function ordinalLine(d) {
  if (d.frontCount === undefined) return ordinalPositions(d);
  const total = d.totalCount ?? d.frontCount + d.backCount;
  const row = people(total, d.highlightIndex, 66);
  const front = brace(row.x(0) - 6, row.x(d.frontCount - 1) + 6, 50, `${d.frontCount}にん`, true);
  const back = brace(row.x(d.frontCount) - 6, row.x(total - 1) + 6, 82, d.ask === 'back' ? '？にん' : `うしろに ${d.backCount}にん`, false);
  const all = d.totalCount ? text(180, 20, `ぜんぶで ${d.totalCount}にん`, 13) : '';
  return { height: 120, body: row.body + front + back + all };
}

function ordinalAddition(d) {
  const row = people(d.frontInclusive + d.behind, d.frontInclusive, 36);
  return { height: 76, body: row.body + text(row.x(d.frontInclusive - 1), 66, 'はなさん', 12) };
}

function ringToss(d) {
  const panel = (x, label, count) => rect(x, 24, 140, 80, PAPER) + text(x + 70, 17, label, 13)
    + line(x + 70, 44, x + 70, 92, 'style="stroke:#a9742f;stroke-width:8"')
    + Array.from({ length: count }, (_, i) => `<ellipse cx="${x + 70}" cy="${88 - i * 12}" rx="28" ry="7" fill="none" stroke="#d85c4a" stroke-width="4"/>`).join('');
  return { height: 110, body: panel(12, '1かいめ', d.firstCount) + panel(168, '2かいめ', d.secondCount) };
}

function increase(d) {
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
  const emoji = /かえる/.test(d.description) ? EMOJI.frog : EMOJI.bird;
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
        + rect(x, ground - base - item.length * unit, 44, item.length * unit, FILL[item.color] || BLUE)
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
      body += line(left, y - 2, left, y + 30, 'stroke-dasharray="3 4" style="stroke-width:1"')
        + line(left + item.visualSpan * unit, y - 2, left + item.visualSpan * unit, y + 30, 'stroke-dasharray="3 4" style="stroke-width:1"');
      y += 40;
    } else if (units) {
      const scale = item.unitScale || 1;
      body += rect(x, y, (item.actualUnits || item.unitCount * scale) * unit, 14, color)
        + Array.from({ length: item.unitCount }, (_, i) => rect(x + i * scale * unit, y + 18, scale * unit, 16, PAPER)).join('');
      y += 46;
    } else {
      body += rect(x, y, item.length * unit, 16, color);
      y += 26;
    }
  }
  if (d.unitName) { body += rect(left, y, 16, 14, PAPER) + text(left + 70, y + 12, d.unitName + ' 1こ', 12); y += 22; }
  return { height: y + 6, body };
}

// [width, height] of each vessel; the drawing keeps the same baseline.
const VESSEL = { bottleWide: [70, 80], bottleNarrow: [34, 80], bottleSmall: [40, 56], bottleLarge: [66, 96], bottleTall: [36, 100],
  kettle: [66, 56], pot: [80, 44], bucket: [58, 66], pitcher: [50, 80], cupNarrow: [32, 70], cupWide: [66, 50] };

function vessel(cx, base, c) {
  const [w, h] = VESSEL[c.shape] || [50, 70];
  const x = cx - w / 2, y = base - h, level = c.fillLevel === undefined ? 0 : c.fillLevel * (h - 4);
  let body = rect(x, y, w, h, PAPER);
  if (level) body += `<rect x="${x + 2}" y="${base - 2 - level}" width="${w - 4}" height="${level}" fill="${WATER}"/>`;
  if (c.shape === 'kettle') body += line(x + w, y + 18, x + w + 16, y + 4) + line(x + 10, y - 10, x + w - 10, y - 10);
  if (c.shape === 'pot') body += line(x - 10, y + 10, x, y + 10) + line(x + w, y + 10, x + w + 10, y + 10);
  if (c.shape === 'bucket') body += `<path d="M${x} ${y}q${w / 2} -24 ${w} 0" fill="none" stroke="${INK}" stroke-width="2"/>`;
  if (c.shape === 'pitcher') body += `<path d="M${x + w} ${y + 16}q22 18 0 36" fill="none" stroke="${INK}" stroke-width="3"/>`;
  if (c.overflow) body += text(x - 9, y + 12, '💧', 15) + text(x + w + 9, y + 12, '💧', 15) + text(x + w + 14, base - 4, '💧', 15);
  return body;
}

function capacityCompare(d) {
  const list = d.containers;
  if (d.mode === 'pourDirect') {
    const [a, b] = list;
    return { height: 150, body: vessel(70, 122, a) + arrow(148, 80) + vessel(240, 122, b)
      + text(70, 142, a.label + '（いれる まえ）', 12) + text(240, 142, b.label + '（うつした あと）', 12) };
  }
  const cell = WIDTH / list.length;
  if (list.every(c => c.cupCount === undefined)) {
    return { height: 140, body: list.map((c, i) => vessel(cell * (i + 0.5), 112, c) + text(cell * (i + 0.5), 130, c.label, 12)).join('') };
  }
  const rows = Math.ceil(Math.max(...list.map(c => c.cupCount)) / 5);
  return { height: 130 + rows * 26, body: list.map((c, i) => {
    const cx = cell * (i + 0.5);
    return vessel(cx, 92, c) + text(cx, 108, c.label, 12) + Array.from({ length: c.cupCount }, (_, n) =>
      rect(cx - 62 + (n % 5) * 26, 118 + Math.floor(n / 5) * 26, 18, 20, WATER)).join('');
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
  let y = 8, body = '';
  for (const layout of layouts) {
    if (layout.id) { body += text(16, y + 14, layout.id, 16); y += 4; }
    for (const row of layout.rows) {
      body += `<text x="32" y="${y + 24}" font-size="12" font-weight="700" fill="${INK}">${esc(row.label)}</text>`
        + Array.from({ length: row.count }, (_, i) => text(96 + ((row.startOffset || 0) + i * (row.gap || 1)) * 24,
          y + 26, EMOJI[row.token] || '●', Math.round(18 * (row.iconScale || 1)))).join('');
      y += 36;
    }
    y += 6;
    if (layout.id && layout !== layouts.at(-1)) body += line(8, y - 3, WIDTH - 8, y - 3, 'style="stroke-width:1"');
  }
  return { height: y + 4, body };
}

const makers = {
  lengthCompare, capacityCompare, areaGridCompare, pictureGraphLayout,
  solidShapeShowcase: showcase, shapeBoard, positionGrid, numberLineStep5: numberLine, ordinalLine,
  ordinalAdditionLine: ordinalAddition, ringTossScore: ringToss, increaseUnknownGain: increase,
  compareBundlesAndOnes: bundles, threeStepStory: story,
  magicTriangle, coinTray, clockShowcase, townMapGrid: townMap, unitMeasureBar: unitBars,
};

/** Returns the app diagram for a proposed figure, or undefined when it cannot be drawn. */
export function drawProposed(diagram) {
  const make = makers[diagram.proposedKind];
  if (!make) return undefined;
  const { height, body } = make(diagram);
  return { kind: 'devFigure', width: WIDTH, height, label: 'もんだいの え',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${height}">${rect(1, 1, WIDTH - 2, height - 2, '#eef3ff')}${body}</svg>` };
}
