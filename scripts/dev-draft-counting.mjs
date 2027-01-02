// C75 sample: the counting board drawn as picture data, laid out by the component's own rules.
// Only plain rows (no plates, places or comparisons). Not used by the import yet.
import { fitCountingBoardSizes } from '../src/domain/countingBoardSizes.ts';
import { countingTokenArt } from '../src/domain/countingTokens.ts';

const esc = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const picture = (token, x, y, symbol) => token === 'dot'
  ? `<circle cx="${x}" cy="${y}" r="${symbol / 2}" fill="#253e70"/>`
  : `<text x="${x}" y="${y}" font-size="${symbol}" text-anchor="middle" dominant-baseline="central" fill="#253e70">${countingTokenArt[token][0]}</text>`;
const figure = (diagram, width, height, body, taps) => ({ kind: 'devFigure', width, height,
  label: diagram.rows.map(row => (row.label ?? '') + ' ' + row.tokens.map(t => countingTokenArt[t][1]).join('、')).join('。'),
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" rx="12" fill="#edf4ff"/>${body.join('')}</svg>`, taps });
const label = (words, x, y) => `<text x="${x}" y="${y}" font-size="18" font-weight="700" fill="#293f61">${esc(words)}</text>`;

// Two groups that stay left and right; each is counted on its own.
function drawSideBySide(diagram, width) {
  const pad = 10, space = 8, inside = 6, box = (width - pad * 2 - space) / 2;
  const { tile, symbol } = fitCountingBoardSizes(Math.max(110, (width - 34) / 2), false, 2);
  const perRow = Math.max(1, Math.floor((box - inside * 2 + space) / (tile + space)));
  const lines = Math.max(...diagram.rows.map(row => Math.ceil(row.tokens.length / perRow)));
  const boxHeight = inside * 2 + 25 + 5 + lines * tile + (lines - 1) * space;
  const body = [], taps = [];
  diagram.rows.forEach((row, group) => {
    const left = pad + group * (box + space);
    body.push(`<rect x="${left + 0.5}" y="${pad + 0.5}" width="${box - 1}" height="${boxHeight - 1}" rx="9" fill="#fff9e9" stroke="#c8d4e2"/>`,
      label(row.label ?? '', left + inside, pad + inside + 18));
    row.tokens.forEach((token, i) => {
      const x = left + inside + (i % perRow) * (tile + space) + tile / 2;
      const y = pad + inside + 30 + Math.floor(i / perRow) * (tile + space) + tile / 2;
      body.push(picture(token, x, y, symbol));
      taps.push({ x, y, size: tile, name: countingTokenArt[token][1], group });
    });
  });
  return figure(diagram, width, boxHeight + pad * 2, body, taps);
}

export function drawCountingBoard(diagram, width = 341) {
  if (diagram.arrangement === 'side-by-side') return drawSideBySide(diagram, width);
  const columns = Math.max(1, ...diagram.rows.map(row => row.tokens.length));
  const { tile, symbol, gap } = fitCountingBoardSizes(width, Boolean(diagram.guide), columns);
  const rowGap = 8, pad = 10, labelHeight = 25;
  const spacing = diagram.guide ? gap : diagram.spacing === 'wide' ? 20 : 8;
  const lineWidth = count => count * tile + (count - 1) * spacing;
  const left = (width - lineWidth(columns)) / 2;
  const body = [], taps = [];
  let y = pad;
  diagram.rows.forEach((row, index) => {
    if (index) y += rowGap;
    if (row.label) {
      body.push(`<text x="${left}" y="${y + 18}" font-size="18" font-weight="700" fill="#293f61">${esc(row.label)}</text>`);
      y += labelHeight;
    }
    const from = diagram.guide ? (width - lineWidth(row.tokens.length)) / 2 : left;
    row.tokens.forEach((token, i) => {
      const x = from + i * (tile + spacing) + tile / 2, middle = y + tile / 2;
      const name = countingTokenArt[token][1];
      body.push(picture(token, x, middle, symbol));
      taps.push({ x, y: middle, size: tile, name, ...(diagram.targetToken && token !== diagram.targetToken ? { skip: true } : {}) });
    });
    y += tile;
  });
  return figure(diagram, width, y + pad, body, taps);
}
