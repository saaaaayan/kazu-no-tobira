// Things a question names are drawn as the thing itself (owner, 2027-01-02). Each shape fills the
// given rectangle exactly, so that a length read from the picture stays the true one.
const INK = '#29345d';
const path = (d, fill, width = 2) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
const box = (x, y, w, h, fill, rx = 2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${INK}" stroke-width="2"/>`;
const dot = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;

export const lying = {
  えんぴつ(x, y, w, h, color) {
    const tip = Math.min(h * 1.1, w / 4), end = Math.min(h * 0.6, w / 8), m = y + h / 2;
    return box(x, y, end, h, '#f2a0b5') + box(x + end, y, w - end - tip, h, color, 0)
      + path(`M${x + w - tip} ${y}L${x + w} ${m}L${x + w - tip} ${y + h}Z`, '#f3dcb2') + path(`M${x + w - tip / 3} ${m - h / 6}L${x + w} ${m}L${x + w - tip / 3} ${m + h / 6}Z`, INK, 1);
  },
  クレヨン(x, y, w, h, color) {
    const tip = Math.min(h * 0.8, w / 5), m = y + h / 2;
    return box(x, y, w - tip, h, color) + path(`M${x + w - tip} ${y + h * 0.15}L${x + w} ${m - h * 0.12}V${m + h * 0.12}L${x + w - tip} ${y + h * 0.85}Z`, color)
      + box(x + (w - tip) * 0.18, y, (w - tip) * 0.6, h, '#fff7e0', 0);
  },
  けしゴム(x, y, w, h) {
    return box(x, y, w, h, '#ffffff', 4) + box(x + w * 0.2, y, w * 0.55, h, '#5b86d6', 0) + box(x + w * 0.2, y + h * 0.36, w * 0.55, h * 0.28, '#ffffff', 0);
  },
  クリップ(x, y, w, h) {
    const r = h / 2;
    return `<path d="M${x + w * 0.3} ${y + h * 0.35}H${x + w - r}a${r * 0.35} ${r * 0.35} 0 0 1 0 ${h * 0.35}H${x + r}a${r} ${r} 0 0 1 0 -${h}H${x + w - r}a${r} ${r} 0 0 1 0 ${h}H${x + w * 0.35}" fill="none" stroke="#6b7280" stroke-width="2.5" stroke-linecap="round"/>`;
  },
  リボン(x, y, w, h, color) {
    const n = Math.min(h / 2, w / 10);
    return path(`M${x} ${y}H${x + w}L${x + w - n} ${y + h / 2}L${x + w} ${y + h}H${x}L${x + n} ${y + h / 2}Z`, color)
      + `<line x1="${x + n * 2}" y1="${y + h / 2}" x2="${x + w - n * 2}" y2="${y + h / 2}" stroke="#ffffff" stroke-width="2" stroke-dasharray="4 4"/>`;
  },
};

// A tree or a tower as tall as its length says.
export const standing = {
  とう(x, y, w, h, color) {
    const cx = x + w / 2, roof = Math.min(16, h * 0.25);
    let windows = '';
    for (let i = y + roof + 6; i < y + h - 10; i += 18) windows += box(cx - 4, i, 8, 9, '#fff7e0', 3);
    return box(x + 7, y + roof, w - 14, h - roof, color, 0) + path(`M${x} ${y + roof}L${cx} ${y}L${x + w} ${y + roof}Z`, '#8a5a2b') + windows;
  },
  き(x, y, w, h, color) {
    const trunk = Math.min(h * 0.3, 22), cx = x + w / 2;
    return box(cx - 6, y + h - trunk - 2, 12, trunk + 2, '#a9742f') + path(`M${cx} ${y}C${x + w + 8} ${y + (h - trunk) * 0.45} ${x + w} ${y + h - trunk} ${cx} ${y + h - trunk}C${x} ${y + h - trunk} ${x - 8} ${y + (h - trunk) * 0.45} ${cx} ${y}Z`, color);
  },
};

// The thing a label names, among those that have a picture.
export const namedIn = (table, label) => Object.keys(table).find(name => (label ?? '').includes(name));

// Only places with a made icon get a picture; the others are named in words (owner, 2027-01-02).
const PLACES = { こうえん: '🌲', いえ: '🏠', としょかん: '📚' };
export const placeOf = label => PLACES[namedIn(PLACES, label)];

export const ball = (cx, cy, color) => dot(cx, cy, 11, color)
  + `<path d="M${cx - 9} ${cy - 4}q9 8 18 0M${cx - 10} ${cy + 3}q10 7 20 0M${cx - 4} ${cy - 10}q8 10 2 20" fill="none" stroke="${INK}" stroke-width="1"/>`;

// A vessel for water. The body is the given rectangle; a neck, lid, spout or handle stands outside it.
export function vesselShape(kind, x, y, w, h) {
  const cx = x + w / 2;
  if (kind === 'すいとう') return box(cx - w * 0.28, y - 10, w * 0.56, 10, '#e9796f') + `<path d="M${x} ${y + 8}q-14 ${h / 2 - 8} 0 ${h - 16}" fill="none" stroke="${INK}" stroke-width="2.5"/>`;
  if (kind === 'ボトル') return path(`M${cx - w * 0.2} ${y - 8}V${y - 2}L${x + 2} ${y}H${x + w - 2}L${cx + w * 0.2} ${y - 2}V${y - 8}Z`, '#fffdf5') + box(cx - w * 0.22, y - 14, w * 0.44, 7, '#5b86d6');
  if (kind === 'びん') return box(cx - w * 0.22, y - 14, w * 0.44, 14, '#fffdf5') + box(cx - w * 0.28, y - 18, w * 0.56, 5, '#a9742f');
  if (kind === 'やかん') return `<path d="M${x + 8} ${y}C${x + 8} ${y - 24} ${x + w - 8} ${y - 24} ${x + w - 8} ${y}" fill="none" stroke="${INK}" stroke-width="3.5"/>`
    + path(`M${x + w} ${y + h * 0.55}L${x + w + 18} ${y + 4}L${x + w + 12} ${y}L${x + w} ${y + h * 0.28}Z`, '#f2c230') + box(cx - 14, y - 5, 28, 5, '#f2c230');
  if (kind === 'なべ') return box(x - 12, y + 8, 12, 7, '#6b7280') + box(x + w, y + 8, 12, 7, '#6b7280') + box(x, y - 6, w, 6, '#9aa3b2') + box(cx - 6, y - 12, 12, 6, '#6b7280');
  if (kind === 'じょうろ') return path(`M${x + w} ${y + h * 0.7}L${x + w + 26} ${y + 6}L${x + w + 20} ${y}L${x + w} ${y + h * 0.45}Z`, '#7cc47f') + path(`M${x + w + 18} ${y - 6}L${x + w + 32} ${y + 10}`, 'none', 4)
    + `<path d="M${x + 6} ${y}C${x - 22} ${y - 10} ${x - 22} ${y + h * 0.7} ${x} ${y + h * 0.7}" fill="none" stroke="${INK}" stroke-width="3.5"/>`;
  if (kind === 'コップ') return `<path d="M${x + w} ${y + h * 0.22}q16 0 14 ${h * 0.22}q-2 ${h * 0.18} -14 ${h * 0.18}" fill="none" stroke="${INK}" stroke-width="3"/>`;
  return '';
}

// A kettle's round body with its lid, spout and handle.
export const kettle = (x, y, w, h, fill) => vesselShape('やかん', x, y, w, h)
  + path(`M${x} ${y + h}C${x - 6} ${y + h * 0.35} ${x + w * 0.15} ${y} ${x + w / 2} ${y}S${x + w + 6} ${y + h * 0.35} ${x + w} ${y + h}Z`, fill)
  + box(x + w / 2 - 6, y - 5, 12, 6, '#8a5a2b');

// A cup with water in it, as a unit of measure.
export const cup = (x, y, w, h, fill) => `<path d="M${x} ${y}H${x + w}L${x + w - 3} ${y + h}H${x + 3}Z" fill="${fill}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`
  + `<path d="M${x + w - 1} ${y + 4}q8 0 6 6q-2 4 -8 4" fill="none" stroke="${INK}" stroke-width="2"/>`;
