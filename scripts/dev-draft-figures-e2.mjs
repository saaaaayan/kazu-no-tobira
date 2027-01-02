import { vesselShape, kettle } from './dev-draft-pictures.mjs';
import { lying, namedIn } from './dev-draft-pictures.mjs';
// DEV only (C37): drawings for K40's grade-two figures. A drawing shows only what
// the question states; unknown values are drawn as ？.
export function gradeTwoFigures({ text, rect, circle, line, poly, arrow, INK, BLUE, YELLOW, RED, GREEN, PAPER, WIDTH, namedColor }) {
  const FILL = { red: RED, blue: BLUE, yellow: YELLOW, green: GREEN };
  // A part named by a color is painted in that color, not in the next one in turn.
  const NAMED = [[/^(あか|赤)/, RED], [/^(あお|青)/, BLUE], [/^(きいろ|黄)/, YELLOW], [/^(みどり|緑)/, GREEN], [/^(しろ|白)/, PAPER], [/^(くろ|黒)/, '#9aa0b4']];
  const paintFor = (label, other) => {
    const plain = String(label ?? '').replace(/｜|《[^》]*》/g, '');
    return NAMED.find(([word]) => word.test(plain))?.[1] ?? other;
  };
  const q = value => value === '?' ? '？' : value;
  const known = value => typeof value === 'number';
  const sum = list => list.reduce((a, b) => a + b, 0);
  const thin = (x1, y1, x2, y2, extra = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${INK}" stroke-width="1.5" ${extra}/>`;
  const textEnd = (x, y, value, size = 12) => `<text x="${x}" y="${y}" font-size="${size}" font-weight="700" text-anchor="end" fill="${INK}">${value}</text>`;
  const brace = (x1, x2, y, label, up) => {
    const tip = up ? y - 7 : y + 7;
    return `<path d="M${x1} ${y}V${tip}H${x2}V${y}" fill="none" stroke="${INK}" stroke-width="2"/>`
      + text(Math.max(50, Math.min(WIDTH - 50, (x1 + x2) / 2)), up ? tip - 5 : tip + 15, label, 13);
  };

  function placeValueBlocks(d) {
    const plainStory = (d.story ?? '').replace(/《[^》]*》|｜/g, '');
    // 「10こいりの あめの ふくろが 19ふくろ」: fixed icons for candy and bag, no answer written (e2.n05:012).
    if (!d.groups && !d.thousands && !d.hundreds && !d.ones && d.tens > 0 && /あめ/.test(plainStory) && /ふくろ/.test(plainStory)) {
      const perRow = Math.min(10, d.tens), step = 29, x0 = (WIDTH - perRow * step) / 2;
      const rows = Math.ceil(d.tens / perRow);
      let bags = text(108, 22, '🍬', 16) + text(168, 22, '1ふくろ 10こ', 13);
      for (let i = 0; i < d.tens; i++) {
        const cx = x0 + (i % perRow) * step + step / 2, top = 34 + Math.floor(i / perRow) * 48;
        bags += text(cx, top + 20, '🛍', 20) + text(cx, top + 38, '10', 11);
      }
      return { height: 34 + rows * 48 + 4, body: bags };
    }
    const groups = d.groups ?? [d];
    let y = 4, body = '';
    // 「どこに そろえて 書きますか」: neither number stands over the other.
    if (groups.length === 2 && /そろえて/.test(plainStory)) {
      return { height: 84, body: groups.map((g, i) => {
        const left = 14 + i * 170;
        return text(left + 60, 18, g.label, 18)
          + Array.from({ length: g.tens ?? 0 }, (_, t) => rect(left + t * 16, 28, 11, 44, BLUE) + Array.from({ length: 9 }, (_, n) => thin(left + t * 16, 28 + 4.4 * (n + 1), left + t * 16 + 11, 28 + 4.4 * (n + 1))).join('')).join('')
          + Array.from({ length: g.ones ?? 0 }, (_, o) => rect(left + (g.tens ?? 0) * 16 + 6 + o * 14, 62, 10, 10, YELLOW)).join('');
      }).join('') + line(160, 8, 160, 76, 'style="stroke-width:1"') };
    }
    // Numbers set one under another: the ones stand in one column, right of the longest tens.
    // Where a hundred is compared with ten or more tens, it is drawn as wide as ten rods of ten
    // (screen check, e2.n05:002): the child has to see that it is ten of them.
    const tenRods = groups.some(g => (g.tens ?? 0) >= 10) && groups.some(g => g.hundreds);
    const before = g => (g.thousands ?? 0) * 53 + (g.hundreds ?? 0) * (tenRods ? 115 : 35) + (g.tens ?? 0) * 16;
    const lead = groups.length > 1 ? Math.max(...groups.map(before)) : 0;
    for (const g of groups) {
      if (g.label) {
        // Numbers added in writing stand with their ones one under another.
        body += groups.every(one => /^[0-9]+$/.test(one.label ?? ''))
          ? [...g.label].reverse().map((digit, i) => text(WIDTH / 2 + 8 - i * 11, y + 16, digit, 18)).join('')
          : text(WIDTH / 2, y + 14, g.label, 13);
        y += 20;
      }
      // Blocks of a named color are that color (owner, 2027-01-01).
      const own = namedColor(g.label);
      let x = 10, rowTop = y, rowHeight = 46;
      const first = rowTop, from = body.length;
      const place = (w, h, draw) => {
        if (x + w > WIDTH - 8) { x = 10; rowTop += rowHeight + 6; rowHeight = 46; }
        body += draw(x, rowTop); rowHeight = Math.max(rowHeight, h); x += w + 5;
      };
      // Sheets of paper and books are drawn as themselves, with the same sizes as the blocks.
      const sheets = /おり｜?紙|おりがみ/.test(d.story ?? ''), books = /本/.test(d.story ?? '') && !sheets;
      const stack = (a, b, w, h, fill) => rect(a + 4, b, w - 4, h - 4, fill) + rect(a + 2, b + 2, w - 4, h - 4, fill) + rect(a, b + 4, w - 4, h - 4, fill);
      const book = (a, b, w, h, fill) => `<rect x="${a}" y="${b}" width="${w}" height="${h}" fill="${fill}" stroke="#29345d" stroke-width="1.5"/>` + thin(a + Math.max(2, w * 0.22), b, a + Math.max(2, w * 0.22), b + h);
      for (let i = 0; i < (g.thousands ?? 0); i++) place(48, 46, (a, b) => rect(a, b, 44, 44, '#c9b3ee') + text(a + 22, b + 27, '1000', 12));
      if (tenRods) for (let i = 0; i < (g.hundreds ?? 0); i++) place(110, 46, (a, b) => rect(a, b, 110, 44, own ?? GREEN)
        + Array.from({ length: 9 }, (_, n) => thin(a + 11 * (n + 1), b, a + 11 * (n + 1), b + 44) + thin(a, b + 4.4 * (n + 1), a + 110, b + 4.4 * (n + 1))).join('')
        + rect(a + 39, b + 13, 32, 18, '#fff') + text(a + 55, b + 27, '100', 13));
      else for (let i = 0; i < (g.hundreds ?? 0); i++) place(30, 34, (a, b) => (sheets ? stack(a, b, 30, 34, own ?? GREEN) : rect(a, b, 30, 34, own ?? GREEN)) + text(a + 15, b + 21, '100', 11));
      for (let i = 0; i < (g.tens ?? 0); i++) place(11, 46, (a, b) => books ? Array.from({ length: 10 }, (_, n) => book(a, b + 4.4 * n, 11, 4.4, own ?? BLUE)).join('')
        : rect(a, b, 11, 44, own ?? BLUE) + (sheets ? rect(a, b + 18, 11, 8, PAPER) : Array.from({ length: 9 }, (_, n) => thin(a, b + 4.4 * (n + 1), a + 11, b + 4.4 * (n + 1))).join('')));
      if (lead && 10 + lead + (g.ones ?? 0) * (sheets ? 20 : 14) <= WIDTH - 8) x = Math.max(x, 10 + lead);
      for (let i = 0; i < (g.ones ?? 0); i++) place(sheets ? 15 : 9, sheets ? 18 : 10, (a, b) => books ? book(a, b, 9, 13, own ?? YELLOW) : sheets ? `<path d="M${a} ${b}H${a + 10}L${a + 15} ${b + 5}V${b + 18}H${a}Z" fill="${own ?? YELLOW}" stroke="#29345d" stroke-width="1.5"/>` + thin(a + 10, b, a + 10, b + 5) + thin(a + 10, b + 5, a + 15, b + 5) : rect(a, b, 9, 9, own ?? YELLOW));
      y = rowTop + rowHeight + 10;
      // A short group stands in the middle, not to the left (screen check item 98).
      if (!lead || !groups.some(one => one.ones)) {
        const right = rowTop === first ? x - 5 : WIDTH - 10;
        body = body.slice(0, from) + `<g transform="translate(${Math.max(0, (WIDTH - 10 - right) / 2)} 0)">${body.slice(from)}</g>`;
      }
    }
    return { height: y, body };
  }

  function numberLineScale(d) {
    const x = v => 16 + (v - d.start) / (d.end - d.start) * 288;
    const count = Math.round((d.end - d.start) / d.step);
    const hidden = new Set((d.markers ?? []).filter(m => m.hideValue).map(m => m.value));
    let body = thin(10, 44, 312, 44);
    for (let i = 0; i <= count; i++) {
      const v = d.start + i * d.step, major = v === d.start || v === d.end || (d.majorStep && v % d.majorStep === 0);
      body += thin(x(v), major ? 34 : 38, x(v), 52);
      if (major && !hidden.has(v)) body += text(Math.min(WIDTH - 20, Math.max(16, x(v))), 68, v, 12);
    }
    for (const m of d.markers ?? []) body += text(x(m.value), 18, m.label ?? q(m.value), 15) + thin(x(m.value), 22, x(m.value), 34, 'stroke-width="3"');
    return { height: 76, body };
  }

  // Columns of a written calculation; the answer row stays empty.
  function written(top, bottom, op, { highlight, borrow, result } = {}) {
    const width = Math.max(String(top).length, String(bottom).length, String(result ?? '').length) + 1;
    const x = place => 200 - place * 34;
    let body = '';
    if (highlight) body += rect(x({ ones: 0, tens: 1, hundreds: 2 }[highlight]) - 15, 26, 30, 78, '#ffeaa0', 'stroke="none"');
    [...String(top)].reverse().forEach((c, i) => { body += text(x(i), 54, c, 28); if (borrow) body += rect(x(i) - 9, 4, 18, 18); });
    [...String(bottom)].reverse().forEach((c, i) => { body += text(x(i), 92, c, 28); });
    body += text(x(width - 1), 92, op, 26) + line(x(width - 1) - 16, 104, 218, 104);
    [...String(result ?? '')].reverse().forEach((c, i) => { body += text(x(i), 134, c, 28); });
    return { height: 144, body };
  }
  const verticalAddition = d => written(d.top, d.bottom, '＋');
  const hissanLayout = d => written(d.top, d.bottom, d.op === '-' ? '−' : '＋', { highlight: d.highlightPlace, borrow: d.showBorrowGuide, result: d.result });

  // A whole ruler with centimetres only, and under it the part round the end with each millimetre.
  function rulerWithCloseUp(d) {
    const x = v => 14 + v / (d.maxCm * 10) * 292;
    const shape = lying[namedIn(lying, d.objectLabel)] ?? rect;
    const sparse = d.maxCm > 16;
    let body = text(x(d.endMm / 2), 14, d.objectLabel ?? '', 13) + shape(x(0), 20, x(d.endMm) - x(0), 14, YELLOW)
      + rect(8, 40, 304, 30, PAPER) + thin(x(d.endMm), 34, x(d.endMm), 40);
    for (let cm = 0; cm <= d.maxCm; cm++) {
      const major = sparse && cm % 5 === 0;
      body += thin(x(cm * 10), 40, x(cm * 10), major ? 52 : sparse ? 48 : 50);
      if (!sparse || major) body += text(x(cm * 10), 65, cm, sparse ? 10 : 9);
    }
    const from = Math.floor(d.endMm / 10) - 2, to = from + 4, z = v => 24 + (v - from * 10) / 40 * 272;
    // Dashed guide lines end at y=86, well above the close-up caption at y=100, so they never cross the text.
    body += `<path d="M${x(from * 10)} 71L12 86M${Math.min(x(to * 10), WIDTH - 6)} 71L308 86" fill="none" stroke="${INK}" stroke-width="1" stroke-dasharray="4 3"/>`
      + `<line x1="12" y1="86" x2="308" y2="86" stroke="${INK}" stroke-width="1" stroke-dasharray="4 3" opacity="0.5"/>`
      + text(160, 100, 'おおきく した ず', 11)
      + shape(12, 106, z(d.endMm) - 12, 20, YELLOW) + thin(z(d.endMm), 126, z(d.endMm), 136) + rect(12, 136, 296, 50, PAPER);
    for (let i = from * 10; i <= to * 10; i++) body += `<line x1="${z(i)}" y1="136" x2="${z(i)}" y2="${i % 10 === 0 ? 164 : i % 5 === 0 ? 157 : 150}" stroke="${INK}" stroke-width="1.2"/>`
      + (i % 10 === 0 ? text(z(i), 179, i / 10, 13) : '');
    return { height: 192, body };
  }
  // Bars one above another, drawn to the size of their numbers, so that the relation the hint
  // speaks of is in the picture. ★ marks a number met on the way; □ stays what is asked.
  function tapeRows(d) {
    const longest = Math.max(...d.rows.map(r => (r.offset ?? 0) + sum(r.parts.map(p => p.size))));
    const unit = 290 / longest;
    // Room above the first caption, so that its letters are not cut by the frame.
    let body = '', y = 11;
    for (const row of d.rows) {
      const from = 15 + (row.offset ?? 0) * unit, to = from + sum(row.parts.map(p => p.size)) * unit;
      if (row.over) { body += brace(from, to, y + 20, row.over, true); y += 24; }
      let x = from;
      row.parts.forEach(p => {
        const w = p.size * unit;
        // Number and name stand inside the bar, large enough to read.
        body += rect(x, y, w, 38, p.text === '★' ? PAPER : BLUE)
          + text(x + w / 2, y + (p.label ? 18 : 25), p.text, 17)
          + (p.label ? text(x + w / 2, y + 33, p.label, Math.max(9, Math.min(13, Math.floor((w - 4) / p.label.length)))) : '');
        x += w;
      });
      y += 40;
      if (row.under) { body += brace(from, to, y, row.under, false); y += 24; }
      y += 4;
    }
    return { height: y, body };
  }
  function tapeDiagram(d) {
    if (d.rows) return tapeRows(d);
    const parts = d.parts, total = d.whole ?? d.total;
    // A number still to be worked out is a question mark, not its expression.
    const halfWay = v => typeof v === 'string' && /[0-9□][+＋−×÷-]/.test(v);
    const given = sum(parts.filter(p => known(p.value)).map(p => p.value));
    const rest = known(total?.value) ? total.value - given : given / Math.max(1, parts.length);
    const missing = parts.filter(p => !known(p.value)).length || 1;
    // A □ whose whole is not given is drawn as long as it really is: a long part never looks short.
    const box = !known(total?.value) && missing === 1 && d.answerNumber > 0 ? d.answerNumber : undefined;
    const sizes = parts.map(p => known(p.value) ? p.value : p.value === '□' && box ? box : Math.max(rest / missing, 1));
    const all = sum(sizes);
    const widths = sizes.map(v => Math.max(46, v / all * 290));
    const scale = 290 / sum(widths);
    let x = 15, body = '';
    parts.forEach((p, i) => {
      const w = widths[i] * scale;
      body += rect(x, 44, w, 34, paintFor(p.label, [BLUE, YELLOW, GREEN, RED][i % 4])) + text(x + w / 2, 66, halfWay(p.value) ? '？' : q(p.value), 15) + text(x + w / 2, 96, p.label, 12);
      x += w;
    });
    if (total) body += brace(15, 305, 40, `${total.label} ${q(total.value)}`, true);
    return { height: 104, body };
  }

  function dots(x, y, rows, cols, gap, fill = BLUE) {
    let out = '';
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out += circle(x + c * gap, y + r * gap, gap * 0.34, fill);
    return out;
  }

  function multiplyVisual(d) {
    if (d.mode === 'timesTape') {
      const count = d.baseValue * d.multiple, extra = d.extra ?? 0;
      const cell = Math.min(24, 292 / Math.max(count + extra, d.ask === 'sum' ? d.baseValue + count : 0));
      // A length keeps its unit; blocks and things are counted as cells.
      const amount = n => ['cm', 'm', 'mm'].includes(d.unitName) ? `${n}${d.unitName}` : `${n}こ分`;
      const tape = (x, y, n, fill) => Array.from({ length: n }, (_, i) => rect(x + i * cell, y, cell, 24, fill)).join('');
      // When only the factor is given, the longer tape is split into that many parts.
      const parts = (x, y) => rect(x, y, count * cell, 24, BLUE)
        + Array.from({ length: d.multiple - 1 }, (_, i) => thin(x + (i + 1) * d.baseValue * cell, y, x + (i + 1) * d.baseValue * cell, y + 24)).join('');
      let long = d.unknown === 'target' ? parts(14, 82) : tape(14, 82, count, BLUE);
      let height = 116;
      if (d.ask === 'sum') {
        // The question asks for both tapes joined, so the unknown is their total.
        long += tape(14, 122, d.baseValue, RED) + parts(14 + d.baseValue * cell, 122)
          + brace(14, 14 + (d.baseValue + count) * cell, 150, 'あわせて ？', false);
        height = 182;
      } else if (extra) {
        long += rect(14 + count * cell, 82, extra * cell, 24, YELLOW) + text(14 + (count + extra / 2) * cell, 99, `＋${extra}こ`, 11)
          + brace(14, 14 + (count + extra) * cell, 110, '？', false);
        height = 140;
      } else if (d.unknown === 'target') {
        // The whole longer tape is asked, not one part of it.
        long += brace(14, 14 + count * cell, 110, amount('？'), false);
        height = 140;
      }
      return { height, body: text(60, 16, `${d.baseLabel} ${amount(d.baseValue)}`, 13) + tape(14, 22, d.baseValue, RED)
        + text(90, 74, d.unknown === 'multiple' ? `${d.targetLabel} ${amount(count)}` : d.targetLabel, 13) + long };
    }
    if (d.mode === 'tableStep') {
      const gap = Math.min(20, 150 / d.dan), column = 300 / d.maxFactor;
      return { height: d.dan * gap + 40, body: Array.from({ length: d.maxFactor }, (_, i) => {
        const x = 10 + i * column;
        return (i + 1 === d.highlightFactor ? rect(x, 2, column - 4, d.dan * gap + 8, '#ffeaa0') : '')
          + dots(x + column / 2 - 2, 6 + gap / 2, d.dan, 1, gap) + text(x + column / 2, d.dan * gap + 30, `${d.dan}×${i + 1}`, 12);
      }).join('') };
    }
    const gap = Math.min(30, 290 / d.cols, 180 / d.rows);
    const x = (WIDTH - d.cols * gap) / 2, y = 10;
    let body = dots(x + gap / 2, y + gap / 2, d.rows, d.cols, gap);
    if (d.grouping === 'rows' || d.grouping === 'both') for (let r = 0; r < d.rows; r++) body += rect(x - 2, y + r * gap + 2, d.cols * gap + 4, gap - 4);
    if (d.grouping === 'cols') for (let c = 0; c < d.cols; c++) body += rect(x + c * gap + 2, y - 2, gap - 4, d.rows * gap + 4,
      d.highlightLastCol && c === d.cols - 1 ? 'rgba(246,215,120,0.45)' : 'none');
    return { height: d.rows * gap + 20, body };
  }

  function multiplicationGrid(d) {
    if (d.mode === 'partialGrid') {
      return { height: d.rows.length * 44 + 12, body: d.rows.map((row, r) => row.map((value, c) => value === null ? '' :
        rect(160 - row.length * 32 + c * 64, 6 + r * 44, 64, 44, PAPER) + text(160 - row.length * 32 + c * 64 + 32, 6 + r * 44 + 29, q(value), 18)).join('')).join('') };
    }
    if (d.mode === 'tableRow') {
      const w = 260 / d.multipliers.length;
      return { height: 80, body: text(26, 30, 'かける', 13) + text(26, 62, 'こたえ', 13) + d.multipliers.map((m, i) =>
        rect(50 + i * w, 10, w, 30, '#cfe0f8') + text(50 + i * w + w / 2, 30, m, 13)
        + rect(50 + i * w, 42, w, 30, PAPER) + text(50 + i * w + w / 2, 62, q(d.values[i]), 13)).join('') };
    }
    // 「1ふくろ Nこの あめ/クッキーが 12ふくろ」split by rows: fixed bag & item icons in 3 compact columns (3x3 + 1x3), no box frame (e2.n25:006, 019).
    const plainStory = (d.story ?? '').replace(/《[^》]*》|｜/g, '');
    const itemIcon = /あめ/.test(plainStory) ? '🍬' : /クッキー/.test(plainStory) ? '🍪' : undefined;
    if (d.mode === 'splitArray' && itemIcon && /ふくろ/.test(plainStory) && d.splitRows?.length === 2 && !d.missingCells?.length) {
      const colsPerGroup = 3, colW = 98, colGap = 6, cardH = 34, rowH = 37;
      const perSubRow = Math.ceil(d.cols / 2), itemStep = 18, itemSize = 11;
      const x0 = (WIDTH - (colsPerGroup * colW + (colsPerGroup - 1) * colGap)) / 2;
      let y = 6, body = '';
      d.splitRows.forEach((bags, g) => {
        if (g > 0) {
          body += line(12, y + 2, WIDTH - 12, y + 2, 'stroke-dasharray="5 4" style="stroke-width:2"');
          y += 8;
        }
        body += text(130, y + 14, '🛍', 15) + text(168, y + 14, `${bags}ふくろ`, 13);
        y += 20;
        const bagRows = Math.ceil(bags / colsPerGroup);
        for (let b = 0; b < bags; b++) {
          const r = Math.floor(b / colsPerGroup), col = b % colsPerGroup;
          const left = x0 + col * (colW + colGap), top = y + r * rowH;
          body += `<rect x="${left}" y="${top}" width="${colW}" height="${cardH}" rx="8" fill="${PAPER}"/>`
            + text(left + 12, top + 22, '🛍', 14);
          for (let c = 0; c < d.cols; c++) {
            const sr = Math.floor(c / perSubRow), sc = c % perSubRow;
            body += text(left + 32 + sc * itemStep, top + 13 + sr * 16, itemIcon, itemSize);
          }
        }
        y += bagRows * rowH + 2;
      });
      return { height: y + 4, body };
    }
    const gap = Math.min(24, 290 / d.cols, 220 / d.rows);
    const x = (WIDTH - d.cols * gap) / 2;
    const gone = new Set((d.missingCells ?? []).map(([r, c]) => r + ',' + c));
    let body = '';
    for (let r = 0; r < d.rows; r++) for (let c = 0; c < d.cols; c++) if (!gone.has(r + ',' + c)) body += circle(x + gap / 2 + c * gap, 8 + gap / 2 + r * gap, gap * 0.34, BLUE);
    let at = 0;
    for (const part of (d.splitCols ?? []).slice(0, -1)) { at += part; body += line(x + at * gap, 4, x + at * gap, 12 + d.rows * gap); }
    at = 0;
    for (const part of (d.splitRows ?? []).slice(0, -1)) { at += part; body += line(x - 4, 8 + at * gap, x + d.cols * gap + 4, 8 + at * gap); }
    // A single split column means ten and the rest.
    if (d.splitCols?.length === 1 && d.splitCols[0] < d.cols) body += line(x + d.splitCols[0] * gap, 4, x + d.splitCols[0] * gap, 12 + d.rows * gap);
    return { height: d.rows * gap + 18, body };
  }

  function rulerMeasure(d) {
    const object = d.startMm !== undefined && d.endMm !== undefined;
    const beside = d.mode === 'emptyRulerWithMargin';
    const left = object ? 14 : beside ? 66 : 44, mm = d.maxCm * 10, x = v => left + v / mm * (306 - left);
    let body = object ? text(x((d.startMm + d.endMm) / 2), 18, d.objectLabel ?? '', 13)
      + (lying[namedIn(lying, d.objectLabel)] ?? rect)(x(d.startMm), 24, x(d.endMm) - x(d.startMm), 18, YELLOW)
      + rect(8, 48, 304, 44, PAPER) + thin(x(d.startMm), 42, x(d.startMm), 48) + thin(x(d.endMm), 42, x(d.endMm), 48)
      : rect(8, 48, 304, 44, PAPER);
    // Millimetres closer than this cannot be counted by a child: the end is shown large (owner's check).
    if (object && d.maxCm >= 10) return rulerWithCloseUp(d);
    const every = d.maxCm > 16 ? 5 : d.maxCm > 10 ? 1 : 1;
    for (let i = 0; i <= mm; i++) {
      body += thin(x(i), 48, x(i), i % 10 === 0 ? 70 : i % 5 === 0 ? 64 : 58, mm > 200 ? 'stroke-width="0.5"' : 'stroke-width="1"');
      if (i % 10 === 0 && (i / 10) % every === 0) body += text(x(i), 85, i / 10, d.maxCm > 20 ? 8 : 11);
    }
    // The crayon to be measured lies above the ruler, at neither of the places a choice names.
    // Held at a slant, so that it is not read as laid at any mark.
    if (beside) body = body.replaceAll('x="8" y="48" width="304"', 'x="46" y="48" width="266"') + `<g transform="rotate(-90 24 52)">${lying.クレヨン(-16, 43, 80, 18, RED)}</g>`;
    return { height: 98, body };
  }

  function lengthTapeDiagram(d) {
    if (d.mode === 'join' && d.overlapCount) {
      // Each tape is as long as its length says.
      const shared = 34, sizes = d.parts.map(p => p.mm ?? p.cm), widths = sizes.map(v => v / sum(sizes) * (290 + shared * (d.parts.length - 1)));
      const from = i => 15 + sum(widths.slice(0, i)) - i * shared;
      let body = '';
      d.parts.forEach((p, i) => { const x = from(i), w = widths[i]; body += rect(x, 44 + (i % 2) * 12, w, 26, paintFor(p.label, [BLUE, YELLOW][i % 2]), 'fill-opacity="0.85"') + text(x + w / 2, 102, p.label, 12); });
      for (let i = 1; i < d.parts.length; i++) body += rect(from(i), 40, shared, 46, 'none', 'stroke-dasharray="4 4"');
      return { height: 134, body: body + brace(15, 305, 36, d.totalLabel, true) + text(WIDTH / 2, 124, d.overlapLabel, 13) };
    }
    if (d.mode === 'join') {
      const sizes = d.parts.map(p => p.mm ?? p.cm);
      let x = 15, body = '';
      d.parts.forEach((p, i) => { const w = sizes[i] / sum(sizes) * 290; body += rect(x, 40, w, 30, paintFor(p.label, [BLUE, YELLOW][i % 2])) + text(x + w / 2, 90, p.label, 12); x += w; });
      return { height: 100, body: body + brace(15, 305, 36, d.totalLabel, true) };
    }
    if (d.mode === 'cut') {
      const cut = (d.removedMm ?? d.removedCm) / (d.totalMm ?? d.totalCm) * 290;
      return { height: 120, body: brace(15, 305, 36, d.totalLabel, true) + rect(15, 44, 290 - cut, 30, BLUE)
        + rect(305 - cut, 44, cut, 30, PAPER, 'stroke-dasharray="5 4"')
        + text(15 + (290 - cut) / 2, 92, d.remainingLabel, 13) + text(Math.min(250, 305 - cut / 2), 112, d.removedLabel, 13) };
    }
    const most = Math.max(...d.bars.map(b => b.cm ?? b.mm));
    const widths = d.bars.map(b => (b.cm ?? b.mm) / most * 280);
    const low = Math.min(...widths), high = Math.max(...widths);
    return { height: 130, body: d.bars.map((b, i) => text(60, 14 + i * 46, b.label, 12) + rect(15, 20 + i * 46, widths[i], 22, paintFor(b.label, [RED, BLUE][i % 2]))).join('')
      + thin(15 + low, 16, 15 + low, 100, 'stroke-dasharray="4 4"') + brace(15 + low, 15 + high, 100, d.diffLabel, false) };
  }

  function dayTimeline(d) {
    if (d.mode === 'fullDay24h') return { height: 100, body: rect(10, 30, 150, 34, '#cfe0f8') + rect(160, 30, 150, 34, '#fbd9a8')
      + text(85, 52, d.morningLabel, 11) + text(235, 52, d.afternoonLabel, 11) + line(160, 22, 160, 72) + text(160, 90, d.noonLabel, 11)
      + text(16, 22, '0じ', 11) + text(300, 22, '12じ', 11) };
    // Time runs to the right, so a question that goes back starts on the right.
    const forward = d.direction !== 'backward';
    const from = d.mode === 'aroundNoon' && !forward ? 260 : 60;
    const axis = thin(14, 46, 306, 46) + line(160, 34, 160, 58) + text(160, 76, d.noonLabel, 11) + circle(from, 46, 7, BLUE) + text(from, 24, d.startLabel, 12);
    if (d.mode === 'aroundNoon') {
      return { height: 90, body: axis + `<path d="M60 40Q160 0 260 40" fill="none" stroke="${INK}" stroke-width="2"/>`
        + poly(forward ? '260,40 248,36 255,28' : '60,40 72,36 65,28', INK) + text(160, 14, `${d.stepHours}じかん ${forward ? 'あと' : 'まえ'}`, 12) + text(320 - from, 24, '？', 16) };
    }
    return { height: 90, body: axis + circle(260, 46, 7, RED) + text(260, 24, d.endLabel, 12) };
  }

  // A one-litre measure is a square cup; a decilitre is a small one.
  // Each row of cups is centered inside WIDTH so the heading above it stays centered too.
  function measures(c, y, unit) {
    let body = '';
    const litres = c.fullLiters ?? (unit === 'L' ? c.value ?? 0 : 0);
    const small = c.partialDeciliters ?? c.fullDeciliters ?? (unit === 'dL' ? c.value ?? 0 : 0);
    const litreRows = Math.ceil(litres / 5);
    const litreCols = Math.min(litres, 5);
    const lx = litreCols ? (WIDTH - (litreCols * 30 - 4)) / 2 : 0;
    for (let i = 0; i < litres; i++) {
      const cx = lx + (i % 5) * 30, cy = y + Math.floor(i / 5) * 34;
      body += rect(cx, cy, 26, 30, namedColor(c.label) ?? '#9fd0f5') + text(cx + 13, cy + 20, '1L', 14);
    }
    const top = y + litreRows * 34;
    const smallRows = Math.ceil(small / 10);
    const smallCols = Math.min(small, 10);
    const dx = smallCols ? (WIDTH - (smallCols * 27 - 3)) / 2 : 0;
    for (let i = 0; i < small; i++) {
      const cx = dx + (i % 10) * 27, cy = top + Math.floor(i / 10) * 28;
      body += rect(cx, cy, 24, 24, namedColor(c.label) ?? '#cfe8fb') + text(cx + 12, cy + 16, '1dL', 11);
    }
    return { body, height: litreRows * 34 + smallRows * 28 };
  }
  function graduated(c, cx, max, step, unit, value) {
    const top = 24, h = 150, y = v => top + h - v / max * h;
    let body = rect(cx - 28, y(value), 56, top + h - y(value), namedColor(c.label) ?? '#9fd0f5') + rect(cx - 28, top, 56, h);
    const count = Math.round(max / step);
    // A full measure asks for the conversion itself, so its ticks carry no numbers.
    const full = value === max;
    for (let i = 1; i <= count; i++) body += thin(cx - 28, y(i * step), cx - (i * 2 === count ? 2 : 14), y(i * step))
      + (!full && (count <= 10 || i % 5 === 0) ? text(cx - 42, y(i * step) + 4, i * step, 12) : '');
    return body + text(cx, top + h + 16, c.label, 12) + text(cx + 42, top + 10, unit, 11);
  }

  // The thing to estimate is drawn about as many times the size of the 1L measure as it holds.
  function estimated(ratio, name, cx = 213, most = 100) {
    const h = Math.min(56, Math.round(44 * Math.sqrt(ratio))), w = Math.min(most, Math.round(1760 * ratio / h));
    const x = cx - w / 2, y = 84 - h;
    const can = /じょうろ/.test(name);
    return (can ? rect(x, y, w, h, '#a9d99a') + vesselShape('じょうろ', x, y, w, h) : kettle(x, y, w, h, '#e7eef8')) + text(cx, 84 - h / 2 + 8 + (can ? 0 : 4), '？', 22);
  }
  function capacityMeasure(d) {
    const list = d.containers, unit = d.unit;
    if (d.rules) {
      const most = Math.max(...list.map(c => c.capacity));
      const body = list.map((c, i) => {
        const h = c.capacity / most * 110, x = 90 + i * 140;
        return rect(x - 30, 126 - h, 60, h, PAPER) + Array.from({ length: c.capacity - 1 }, (_, n) => thin(x - 30, 126 - (n + 1) / c.capacity * h, x - 18, 126 - (n + 1) / c.capacity * h)).join('')
          + text(x, 144, c.label, 13);
      }).join('');
      const joined = `できること：${d.rules.join('・')}`;
      if (joined.length > 16 && d.rules.length >= 2) {
        return { height: 192, body: body + text(WIDTH / 2, 166, `できること：${d.rules[0]}`, 11) + text(WIDTH / 2, 182, d.rules.slice(1).join('・'), 11) };
      }
      return { height: 176, body: body + text(WIDTH / 2, 166, joined, 11) };
    }
    const scaled = list.find(c => c.maxScale);
    if (scaled) {
      const max = scaled.maxScale, step = list.find(c => c.tickStep)?.tickStep ?? max / 10;
      // Only a container given a scale is a marked measure; the others are drawn as small cups.
      const body = list.map((c, i) => {
        const cx = list.length === 1 ? 160 : 100 + i * 140;
        if (!c.maxScale && unit === 'dL' && c.fullDeciliters) {
          let cups = '';
          const cols = Math.min(c.fullDeciliters, 5);
          const x0 = cx - (cols * 27 - 3) / 2;
          for (let n = 0; n < c.fullDeciliters; n++) cups += rect(x0 + (n % 5) * 27, 90 + Math.floor(n / 5) * 28, 24, 24, namedColor(c.label) ?? '#cfe8fb')
            + text(x0 + (n % 5) * 27 + 12, 90 + Math.floor(n / 5) * 28 + 16, '1dL', 11);
          return cups + text(cx, 190, c.label, 12);
        }
        return graduated(c, cx, c.maxScale ?? max, step, unit, c.value ?? 0)
          + (c.used ? text(list.length === 1 ? 250 : 0, 60, `${c.used}${unit} つかう`, 13) : '');
      }).join('');
      return { height: 196, body };
    }
    // Millilitres without a scale: the amounts are written, and no size answers the question.
    if (unit === 'mL') return { height: 116, body: list.map((c, i) => {
      const x = 320 / list.length * (i + 0.5);
      return rect(x - 26, 22, 52, 62, PAPER) + rect(x - 10, 10, 20, 12, BLUE) + text(x, 57, c.value % 1000 ? `${c.value}${unit}` : `${c.value / 1000}L`, 12) + text(x, 104, c.label, 12);
    }).join('') };
    const bucket = /バケツ/.test((d.story ?? '').replace(/《[^》]*》|｜/g, ''));
    if (d.mode === 'estimateReference' && bucket) return { height: 110, body: rect(40, 50, 32, 34, '#9fd0f5') + text(56, 102, list[0].label, 12) + text(56, 72, '1L', 11)
      + estimated(list[1].referenceRatio ?? 2, list[1].label, 140, 56) + text(140, 102, list[1].label, 12)
      // The bucket the question compares with is there too, and is the largest.
      + `<path d="M222 12H306L294 84H234Z" fill="#c9ced8" stroke="#29345d" stroke-width="2"/>`
      + `<path d="M225 12Q264 -10 303 12" fill="none" stroke="#29345d" stroke-width="2.5"/>` + text(264, 102, 'バケツ', 12) };
    if (d.mode === 'estimateReference') return { height: 110, body: rect(60, 40, 40, 44, '#9fd0f5') + text(80, 102, list[0].label, 12) + text(80, 66, '1L', 11)
      + estimated(list[1].referenceRatio ?? 2, list[1].label) + text(213, 102, list[1].label, 12) };
    let y = 4, body = '';
    list.forEach((c, i) => {
      if (i && d.mode === 'addSubtractCapacity') {
        body += text(WIDTH / 2, y + 10, d.operation === 'subtract' ? '−' : '＋', 20);
        y += 16;
      }
      body += text(WIDTH / 2, y + 14, c.label, 13);
      const drawn = measures(c, y + 20, unit === 'dL' ? 'dL' : 'L');
      body += drawn.body; y += drawn.height + 24;
    });
    const used = list[0];
    if (used.usedLiters !== undefined || (d.operation === 'subtract' && used.used !== undefined)) {
      body += text(WIDTH / 2, y + 12, `つかう ${used.usedLiters !== undefined ? used.usedLiters + 'L ' : ''}${used.usedDeciliters ? used.usedDeciliters + 'dL' : used.used ? used.used + unit : ''}`, 13); y += 22;
    }
    return { height: y + 4, body };
  }

  // Things named in the figure are drawn as the thing itself, in the same outline
  // (owner, 2027-01-02: 「これも絵が必要な問題だね」). No real product's pattern.
  const many = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('');
  const OBJECTS = {
    // The three corners keep their places; ticks and the hole say it is a ruler.
    さんかくじょうぎ({ l, r, t, b }) {
      const w = r - l, h = b - t;
      return poly(`${l},${b} ${r},${b} ${l},${t}`, '#f7dc8c')
        + poly(`${l + w * 0.2},${b - h * 0.2} ${l + w * 0.52},${b - h * 0.2} ${l + w * 0.2},${b - h * 0.52}`, '#ffffff')
        + many(15, i => thin(l + (i + 1) * w / 18, b, l + (i + 1) * w / 18, b - ((i + 1) % 5 ? 5 : 9)))
        + many(10, i => thin(l, b - (i + 1) * h / 14, l + ((i + 1) % 5 ? 5 : 9), b - (i + 1) * h / 14));
    },
    // Stamp, red number boxes and address lines, upright or sideways as the outline is.
    はがき({ l, r, t, b }) {
      const w = r - l, h = b - t, upright = h > w;
      const stamp = (x, y) => rect(x, y, 17, 21, '#bfe3c0') + circle(x + 8.5, y + 10, 4.5, '#f39ab0') + circle(x + 8.5, y + 10, 1.8, '#ffd75e');
      const red = (x, y, size) => `<rect x="${x}" y="${y}" width="${size}" height="${size + 2}" fill="none" stroke="#c0392b" stroke-width="1.2"/>`;
      return rect(l, t, w, h, '#fffaf0') + (upright
        ? stamp(l + 5, t + 5) + many(5, i => red(r - 41 + i * 7.4, t + 6, 6))
          + thin(r - 13, t + 34, r - 13, b - 16) + thin(r - 25, t + 46, r - 25, b - 24) + thin(l + w / 2 - 6, t + 40, l + w / 2 - 6, b - 8)
        : stamp(r - 22, t + 5) + thin(l + w / 2, t + 7, l + w / 2, b - 7) + many(3, i => thin(l + 7, t + 13 + i * 11, l + w / 2 - 7, t + 13 + i * 11))
          + many(5, i => red(l + w / 2 + 5 + i * 7.4, b - 13, 6)) + thin(l + w / 2 + 7, t + h * 0.6, r - 8, t + h * 0.6));
    },
    おさら({ l, r, t, b }) {
      const x = (l + r) / 2, y = (t + b) / 2, rx = (r - l) / 2, ry = b - t > rx * 2.05 ? rx * 0.75 : rx;
      const ring = (k, fill, edge, width) => `<ellipse cx="${x}" cy="${y}" rx="${rx * k}" ry="${ry * k}" fill="${fill}" stroke="${edge}" stroke-width="${width}"/>`;
      return ring(1, '#f4f7fd', INK, 3) + ring(0.9, 'none', '#5b86d6', 3) + ring(0.64, '#ffffff', '#b9c6e2', 2)
        + many(12, i => circle(x + rx * 0.77 * Math.cos(i * Math.PI / 6), y + ry * 0.77 * Math.sin(i * Math.PI / 6), 2.4, '#5b86d6'));
    },
    // Hemmed cloth with a band, square as the outline is.
    ハンカチ({ l, r, t, b }) {
      const w = r - l, h = b - t;
      return rect(l, t, w, h, '#f9c9d4') + `<rect x="${l + w * 0.15}" y="${t + h * 0.15}" width="${w * 0.7}" height="${h * 0.7}" fill="none" stroke="#ffffff" stroke-width="7"/>`
        + `<rect x="${l + 5}" y="${t + 5}" width="${w - 10}" height="${h - 10}" fill="none" stroke="#a8546a" stroke-width="1.4" stroke-dasharray="4 3"/>`
        + many(9, i => circle(l + w * (0.34 + (i % 3) * 0.16), t + h * (0.34 + Math.floor(i / 3) * 0.16), 3, '#ffffff'));
    },
    // Coloured paper, creased once each way.
    おりがみ({ l, r, t, b }) {
      return rect(l, t, r - l, b - t, '#ffb65c') + thin(l, t, r, b, 'stroke-dasharray="5 4" opacity="0.45"') + thin(r, t, l, b, 'stroke-dasharray="5 4" opacity="0.45"');
    },
    はた({ l, r, t, b }) {
      return `<line x1="${l - 2}" y1="${t}" x2="${l - 2}" y2="${b + 18}" stroke="#8a5a2b" stroke-width="6" stroke-linecap="round"/>`
        + poly(`${l},${t} ${r},${(t + b) / 2} ${l},${b}`, '#f0776c') + circle(l + (r - l) * 0.3, (t + b) / 2, (r - l) * 0.12, '#fffaf0') + circle(l - 2, t - 1, 3.5, '#f2c230');
    },
  };

  // A rectangle written with its lengths is drawn in that proportion: 9cm by 4cm is not nearly a square.
  function inProportion(f) {
    const ends = (f.segments ?? []).flat(), labels = f.edgeLabels ?? [];
    const xs = [...new Set(ends.map(p => p[0]))].sort((a, b) => a - b), ys = [...new Set(ends.map(p => p[1]))].sort((a, b) => a - b);
    if (f.segments?.length !== 4 || xs.length !== 2 || ys.length !== 2 || !labels.length) return f;
    const length = pick => +(/^([0-9]+)cm$/.exec(labels.find(pick)?.text)?.[1] ?? NaN);
    const wide = length(l => l.pos[1] < ys[0] || l.pos[1] > ys[1]), tall = length(l => l.pos[0] < xs[0] || l.pos[0] > xs[1]);
    const ratio = wide / tall / ((xs[1] - xs[0]) / (ys[1] - ys[0]));
    if (!(Math.abs(ratio - 1) > 0.15)) return f;
    const move = ([x, y]) => [x <= xs[0] ? x : x >= xs[1] ? x + (xs[1] - xs[0]) * (ratio - 1) : xs[0] + (x - xs[0]) * ratio, y];
    return { ...f, segments: f.segments.map(s => s.map(move)), cutLine: f.cutLine?.map(move), edgeLabels: labels.map(l => ({ ...l, pos: move(l.pos) })) };
  }
  function planeShapeGrid(d) {
    const figures = d.figures.map(inProportion);
    const points = f => [...(f.segments ?? []).flat(), ...(f.curves ?? []).flatMap(c => [c.from, c.to, c.control]),
      ...(f.tiles ?? []).flatMap(t => t.points), ...(f.candidatePoints ?? []).map(p => p.coord), ...(f.edgeLabels ?? []).map(l => l.pos), ...(f.setSquare ? [f.setSquare.vertex, f.setSquare.leg1, f.setSquare.leg2] : []), ...(f.circles ?? []).flatMap(c => [[c.center[0] - c.r, c.center[1] - c.r], [c.center[0] + c.r, c.center[1] + c.r]])];
    // Many plain shapes sit three to a row, so the figure is not a tall column on a phone.
    const three = figures.length >= 5 && !figures.some(f => f.sideLabels || f.edgeLabels || f.candidatePoints || f.setSquare);
    const perRow = figures.length === 1 ? 1 : three ? 3 : 2;
    const margin = three ? 28 : 56;
    const cellW = 312 / perRow;
    let body = '', height = 0, rowTop = 4, rowHeight = 0;
    figures.forEach((f, i) => {
      const all = points(f);
      const gridded = d.grid?.showGrid;
      const minX = gridded ? 0 : Math.min(...all.map(p => p[0])), maxX = gridded ? d.grid.cols : Math.max(...all.map(p => p[0]));
      const minY = gridded ? 0 : Math.min(...all.map(p => p[1])), maxY = gridded ? d.grid.rows : Math.max(...all.map(p => p[1]));
      let u = Math.min((cellW - margin) / Math.max(1, maxX - minX), 130 / Math.max(1, maxY - minY), 44);
      // A length written beside an upright side needs room between the side and the frame.
      if ((f.sideLabels ?? []).some(s => s.from[0] === s.to[0]) && (cellW - (maxX - minX) * u) / 2 < 40) u = (cellW - 84) / Math.max(1, maxX - minX);
      const h = (maxY - minY) * u + 56;
      if (i % perRow === 0 && i) { rowTop += rowHeight; rowHeight = 0; }
      rowHeight = Math.max(rowHeight, h);
      const left = 4 + (i % perRow) * cellW + (cellW - (maxX - minX) * u) / 2;
      // y grows upwards, as on squared paper.
      const X = v => left + (v - minX) * u, Y = v => rowTop + 28 + (maxY - v) * u;
      const P = p => `${X(p[0])},${Y(p[1])}`;
      if (gridded) {
        for (let c = 0; c <= d.grid.cols; c++) body += thin(X(c), Y(0), X(c), Y(d.grid.rows), 'opacity="0.25"');
        for (let r = 0; r <= d.grid.rows; r++) body += thin(X(0), Y(r), X(d.grid.cols), Y(r), 'opacity="0.25"');
      }
      const picture = OBJECTS[f.id];
      if (picture) {
        body += picture({ l: X(minX), r: X(maxX), t: Y(maxY), b: Y(minY) })
          + text(4 + (i % perRow) * cellW + Math.max(40, f.id.length * 8 + 4), rowTop + 17, f.id, 16);
        return;
      }
      for (const t of f.tiles ?? []) body += poly(t.points.map(P).join(' '), FILL[t.color] ?? BLUE);
      for (const c of f.circles ?? []) body += circle(X(c.center[0]), Y(c.center[1]), (c.r ?? c.radius ?? 0.5) * u, FILL[c.color] ?? BLUE);
      for (const [a, b] of f.segments ?? []) body += line(X(a[0]), Y(a[1]), X(b[0]), Y(b[1]));
      for (const c of f.curves ?? []) body += `<path d="M${P(c.from)}Q${P(c.control)} ${P(c.to)}" fill="none" stroke="${INK}" stroke-width="3"/>`;
      if (f.cutLine) {
        const [a, b] = f.cutLine;
        body += `<line x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}" stroke="${INK}" stroke-width="2" stroke-dasharray="6 5"/>`;
      }
      // Text stays inside the picture.
      const inside = (x, value) => Math.max(String(value).length * 4 + 6, Math.min(WIDTH - String(value).length * 4 - 6, x));
      for (const l of f.edgeLabels ?? []) body += text(inside(X(l.pos[0]), l.text), Y(l.pos[1]) + 4, l.text, 13);
      if (f.showVertices) for (const p of (f.segments ?? []).map(s => s[0])) body += circle(X(p[0]), Y(p[1]), 4, INK);
      for (const p of f.rightAngleMarkers ?? []) {
        const near = (f.segments ?? []).flatMap(([a, b]) => a[0] === p[0] && a[1] === p[1] ? [b] : b[0] === p[0] && b[1] === p[1] ? [a] : []);
        if (near.length < 2) continue;
        const [a, b] = near.map(n => { const len = Math.hypot(n[0] - p[0], n[1] - p[1]); return [(n[0] - p[0]) / len * 11, -(n[1] - p[1]) / len * 11]; });
        body += `<path d="M${X(p[0]) + a[0]} ${Y(p[1]) + a[1]}l${b[0]} ${b[1]}l${-a[0]} ${-a[1]}" fill="none" stroke="#c0392b" stroke-width="2"/>`;
      }
      if (f.highlight?.type === 'vertex') body += circle(X(f.highlight.coords[0]), Y(f.highlight.coords[1]), 8, '#d9381e');
      else if (f.highlight?.type === 'face') body += poly((f.highlight.coords ?? (f.segments ?? []).map(side => side[0])).map(P).join(' '), FILL[f.highlight.color] ?? RED);
      else if (f.highlight?.coords) {
        const [a, b] = f.highlight.coords;
        body += `<line x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}" stroke="${f.highlight.type === 'cutLine' ? INK : '#d9381e'}" stroke-width="${f.highlight.type === 'cutLine' ? 2 : 6}" ${f.highlight.type === 'cutLine' ? 'stroke-dasharray="6 5"' : 'stroke-linecap="round"'}/>`;
      }
      if (f.highlight?.coord) body += circle(X(f.highlight.coord[0]), Y(f.highlight.coord[1]), 8, '#d9381e');
      if (f.setSquare) {
        const s = f.setSquare;
        body += `<polygon points="${P(s.vertex)} ${P(s.leg1)} ${P(s.leg2)}" fill="rgba(246,215,120,0.55)" stroke="#8a6d1d" stroke-width="2"/>`;
        // The corner's own sides are drawn over it, a little past it, so both are seen.
        for (const [a, b] of f.segments ?? []) {
          const far = a[0] === s.vertex[0] && a[1] === s.vertex[1] ? b : a, long = 1.15;
          body += `<line x1="${X(s.vertex[0])}" y1="${Y(s.vertex[1])}" x2="${X(s.vertex[0] + (far[0] - s.vertex[0]) * long)}" y2="${Y(s.vertex[1] + (far[1] - s.vertex[1]) * long)}" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`;
        }
      }
      const centreX = (minX + maxX) / 2, centreY = (minY + maxY) / 2;
      // Corner names sit just outside their corner.
      for (const l of f.angleLabels ?? []) {
        const dx = X(l.coord[0]) - X(centreX), dy = Y(l.coord[1]) - Y(centreY), length = Math.hypot(dx, dy) || 1;
        body += text(X(l.coord[0]) + dx / length * 15, Y(l.coord[1]) + dy / length * 15 + 5, l.label, 15);
      }
      // A line to be completed shows its two ends as dots.
      if (f.candidatePoints) for (const p of (f.segments ?? []).flat()) body += circle(X(p[0]), Y(p[1]), 4, INK);
      const onLine = c => (f.segments ?? []).some(([a, b]) => (b[0] - a[0]) * (c[1] - a[1]) === (b[1] - a[1]) * (c[0] - a[0])
        && ![a, b].some(end => end[0] === c[0] && end[1] === c[1]) && c[0] >= Math.min(a[0], b[0]) && c[0] <= Math.max(a[0], b[0]) && c[1] >= Math.min(a[1], b[1]) && c[1] <= Math.max(a[1], b[1]));
      for (const p of f.candidatePoints ?? []) body += circle(X(p.coord[0]), Y(p.coord[1]), 5, '#d9381e')
        + (onLine(p.coord) ? text(X(p.coord[0]) - 13, Y(p.coord[1]) - 6, p.label, 14)
          : text(X(p.coord[0]) + (p.coord[0] < centreX ? -11 : 11), Y(p.coord[1]) + (p.coord[1] < centreY ? 16 : -7), p.label, 14));
      for (const s of f.sideLabels ?? []) {
        const mx = (s.from[0] + s.to[0]) / 2, my = (s.from[1] + s.to[1]) / 2;
        const flat = s.from[1] === s.to[1];
        body += text(X(mx) + (flat ? 0 : mx < centreX ? -20 : 20), Y(my) + (flat ? (my < centreY ? 18 : -8) : 4), s.text, 13);
      }
      if (f.id) body += text(4 + (i % perRow) * cellW + (f.id.length > 1 ? Math.max(34, f.id.length * 7 + 4) : 14), rowTop + 16, f.id, 14);
    });
    height = rowTop + rowHeight + 4;
    return { height, body };
  }

  function boxSolidNet(d) {
    const unit = d.dims?.unit ?? 'cm';
    if (d.mode === 'unfoldedNet') {
      // row and col number the faces of the net; each column and row is as wide as
      // its own faces, so faces of different sizes meet edge to edge.
      const spans = (key, size) => Array.from({ length: Math.max(...d.netCells.map(c => c[key])) + 1 },
        (_, i) => Math.max(0, ...d.netCells.filter(c => c[key] === i).map(c => c[size])));
      const widths = spans('col', 'w'), heights = spans('row', 'h');
      const before = (list, i) => sum(list.slice(0, i));
      const size = Math.min(46, 280 / sum(widths), 220 / sum(heights));
      const x0 = (WIDTH - sum(widths) * size) / 2;
      return { height: sum(heights) * size + 12, body: d.netCells.map(c => {
        const x = x0 + before(widths, c.col) * size, y = 6 + before(heights, c.row) * size;
        return rect(x, y, c.w * size, c.h * size, FILL[c.color] ?? PAPER)
          + text(x + c.w * size / 2, y + c.h * size / 2 + 5, c.id, 15);
      }).join('') };
    }
    if (d.mode === 'faceCards') {
      const u = 14;
      const pitch = Math.max(...d.cards.map(c => c.h)) * u + 28;
      return { height: Math.ceil(d.cards.length / 3) * pitch + 4, body: d.cards.map((c, i) => {
        const x = 12 + (i % 3) * 104, y = 6 + Math.floor(i / 3) * pitch;
        return rect(x, y, c.w * u, c.h * u, '#cfe0f8') + text(x + c.w * u / 2, y + c.h * u + 16, c.label, 11);
      }).join('') };
    }
    const { width: w, depth, height: h } = d.dims;
    const u = Math.min(30, 200 / (w + depth * 0.5), 130 / (h + depth * 0.4));
    const x = 50, y = 26 + depth * 0.4 * u, dx = depth * 0.5 * u, dy = -depth * 0.4 * u;
    const F = [[x, y], [x + w * u, y], [x + w * u, y + h * u], [x, y + h * u]];
    const B = F.map(([a, b]) => [a + dx, b + dy]);
    const P = list => list.map(p => p.join(',')).join(' ');
    const frame = d.mode === 'frameBuild';
    const faces = { front: F, top: [F[0], B[0], B[1], F[1]], side: [F[1], B[1], B[2], F[2]], right: [F[1], B[1], B[2], F[2]] };
    let body = frame ? '' : poly(P(faces.top), '#dbe8fb') + poly(P(faces.side), '#9dbbe6') + poly(P(F), BLUE);
    if (!frame && d.highlight?.type === 'face' && faces[d.highlight.target]) body += poly(P(faces[d.highlight.target]), FILL[d.highlight.color] ?? RED);
    // The face under the box can only be shown with the edges that cannot be seen.
    const under = d.highlight?.type === 'oppositeFaces';
    if (frame || d.showHiddenEdges || under) {
      const hidden = [[B[3], B[0]], [B[3], B[2]], [B[3], F[3]]];
      for (const [a, b] of hidden) body += thin(a[0], a[1], b[0], b[1], frame ? 'stroke-width="3" stroke-dasharray="8 5"' : 'stroke-dasharray="4 4"');
    }
    if (frame) {
      // The edge to the far corner is the dashed one drawn above, not drawn over with a full line.
      for (let i = 0; i < 4; i++) body += line(...F[i], ...F[(i + 1) % 4]) + (i === 3 ? '' : line(...F[i], ...B[i]));
      body += line(...B[0], ...B[1]) + line(...B[1], ...B[2]);
      if (d.highlight?.type === 'vertices') for (const p of [...F, ...B]) body += circle(p[0], p[1], 6, '#d9381e');
    }
    if (d.highlight?.type === 'vertex') body += circle(F[1][0], F[1][1], 7, '#d9381e');
    // An edge that cannot be seen is dashed even when it is picked out in color (owner, 2027-01-01).
    const dashed = (a, b) => (a === B[3] || b === B[3]) && (frame || d.showHiddenEdges) ? ' stroke-dasharray="10 9"' : '';
    const paint = (a, b) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#d9381e" stroke-width="6" stroke-linecap="round"${dashed(a, b)}/>`;
    if (d.highlight?.type === 'edge' && d.highlight.target === 'topFront') body += paint(F[0], F[1]);
    if (d.highlight?.type === 'edgeGroup') {
      const pairs = d.highlight.axis === 'width' ? [[F[0], F[1]], [F[3], F[2]], [B[0], B[1]], [B[3], B[2]]]
        : d.highlight.axis === 'height' ? [[F[0], F[3]], [F[1], F[2]], [B[0], B[3]], [B[1], B[2]]] : F.map((p, i) => [p, B[i]]);
      for (const [a, b] of pairs) body += paint(a, b);
    }
    // The faces asked about are the top and the one under the box.
    if (under) {
      body += poly(P(faces.top), 'rgba(37,99,200,0.45)')
        + `<polygon points="${P([F[3], B[3], B[2], F[2]])}" fill="rgba(37,99,200,0.45)"/>` + line(...F[3], ...F[2]) + line(...F[2], ...B[2]);
    }
    if (d.highlight?.type === 'vertices' && !frame) for (const p of [...F, ...B]) body += circle(p[0], p[1], 6, '#d9381e');
    if (d.highlight?.type === 'edgeLength') {
      const long = (a, b, size) => size === d.highlight.length ? `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#1f6fd0" stroke-width="6" stroke-linecap="round"${dashed(a, b)}/>` : '';
      for (const [a, b] of [[F[0], F[1]], [F[3], F[2]], [B[0], B[1]], [B[3], B[2]]]) body += long(a, b, w);
      for (const [a, b] of [[F[0], F[3]], [F[1], F[2]], [B[0], B[3]], [B[1], B[2]]]) body += long(a, b, h);
      for (let i = 0; i < 4; i++) body += long(F[i], B[i], depth);
    }
    body += text(x + w * u / 2, y + h * u + 18, `${w}${unit}`, 12) + text(x - 20, y + h * u / 2 + 4, `${h}${unit}`, 12)
      + text(F[2][0] + dx / 2 + 22, F[2][1] + dy / 2 + 8, `${depth}${unit}`, 12);
    return { height: y + h * u + 28, body };
  }

  // One sheet of paper, cut as the question says: down, across or from corner to corner.
  function paper(item, shape, cx, y) {
    const ratios = item.partRatios ?? Array(item.parts).fill(1), total = sum(ratios);
    const fill = i => item.shadedIndices?.includes(i) ? FILL[item.color] ?? YELLOW : PAPER;
    if (shape === 'circle') {
      const r = 44, at = part => [cx + r * Math.sin(part * 2 * Math.PI), y + r - r * Math.cos(part * 2 * Math.PI)];
      let done = 0;
      return ratios.map((ratio, i) => {
        const [x1, y1] = at(done / total), [x2, y2] = at((done += ratio) / total);
        return `<path d="M${cx} ${y + r}L${x1} ${y1}A${r} ${r} 0 ${ratio * 2 > total ? 1 : 0} 1 ${x2} ${y2}Z" fill="${fill(i)}" stroke="${INK}" stroke-width="2"/>`;
      }).join('');
    }
    const w = shape === 'square' ? 88 : 118, h = shape === 'square' ? 88 : 68, left = cx - w / 2;
    const top = shape === 'rectangle' ? y + 10 : y;
    if (item.diagonalCut) return poly(`${left},${top} ${left + w},${top} ${left},${top + h}`, fill(0))
      + poly(`${left + w},${top} ${left + w},${top + h} ${left},${top + h}`, fill(1));
    let done = 0;
    return ratios.map((ratio, i) => {
      const at = done / total, size = ratio / total;
      done += ratio;
      return item.cut === 'horizontal' ? rect(left, top + at * h, w, size * h, fill(i)) : rect(left + at * w, top, size * w, h, fill(i));
    }).join('');
  }

  function fractionVisual(d) {
    const shapeOf = item => item.shape ?? d.shape;
    if (d.mode === 'comparePartitions' && d.items.every(item => ['square', 'circle', 'rectangle'].includes(shapeOf(item)))) {
      // The label sits clear of the rectangle's left edge (screen check item 30).
      return { height: Math.ceil(d.items.length / 2) * 104 + 8, body: d.items.map((item, i) => {
        const cellLeft = d.items.length === 1 ? 82 : 4 + (i % 2) * 158, y = 6 + Math.floor(i / 2) * 104;
        return paper(item, shapeOf(item), cellLeft + 91, y + 6)
          + text(cellLeft + 15, y + 57, item.id ?? item.label ?? '', 22);
      }).join('') };
    }
    const longest = Math.max(...d.items.map(i => i.totalLength ?? 1));
    let body = '', y = 8;
    // Names such as 「あか 12cm」 need a wider column at the left.
    const named = Math.max(0, ...d.items.map(i => String(i.label ?? '').length));
    const left = Math.max(46, named * 9 + 14), full = 296 - left;
    for (const item of d.items) {
      const height = d.shape === 'tape' ? 26 : d.foldSteps ? 90 : 34;
      const width = full * ((item.totalLength ?? longest) / longest);
      const ratios = item.partRatios ?? Array(item.parts).fill(1);
      // The length of the whole is bracketed across all of it, never under one part.
      const whole = item.totalLabel ?? item.lengthLabel;
      if (item.shadedLabel) y += 16;
      let x = left;
      ratios.forEach((r, k) => {
        const w = r / sum(ratios) * width;
        body += rect(x, y, w, height, item.shadedIndices?.includes(k) ? FILL[item.color] ?? YELLOW : PAPER);
        x += w;
      });
      if (item.id) body += text(left / 2, y + height / 2 + 5, item.id, 14);
      if (item.label) body += text(left / 2, y + height / 2 + 5, item.label, 12);
      if (item.shadedLabel) body += text(left + ratios[0] / sum(ratios) * width / 2, y - 5, item.shadedLabel, 13);
      y += height;
      if (whole && ratios.length > 1) { body += brace(left, left + width, y + 4, whole, false); y += 40; }
      else if (whole) { body += text(left + width / 2, y + 16, whole, 12); y += 34; }
      else y += 30;
    }
    return { height: y - 4, body };
  }

  function tableHeader(cx, y, headH, own, label) {
    const fracMatch = /^(.*?)(\d+)\/(\d+)(.*)$/.exec(label);
    if (!fracMatch) return text(cx, y + headH / 2 + 5, label, Math.min(14, Math.floor((own - 2) / label.length)));
    const [, pre, num, den, post] = fracMatch;
    const cy = y + headH / 2;
    if (!pre && !post) {
      return text(cx, cy - 5, num, 12) + thin(cx - 10, cy - 1, cx + 10, cy - 1) + text(cx, cy + 13, den, 12);
    }
    const widthOf = (s, fz) => [...s].reduce((acc, ch) => acc + (/[\x00-\x7f]/.test(ch) ? fz * 0.62 : fz), 0);
    let sz = 12, fracSz = 11;
    const barHalf = Math.max(7, Math.max(num.length, den.length) * 4 + 3);
    const fracW = barHalf * 2 + 4;
    const need = widthOf(pre, sz) + fracW + widthOf(post, sz);
    if (need > own - 6) {
      sz = Math.max(10, Math.floor(sz * (own - 6) / need));
      fracSz = Math.min(11, sz);
    }
    const preW = widthOf(pre, sz), postW = widthOf(post, sz);
    const startX = cx - (preW + fracW + postW) / 2;
    const fracCx = startX + preW + fracW / 2;
    const escTxt = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    return (pre ? `<text x="${fracCx - barHalf - 2}" y="${cy + 4}" font-size="${sz}" font-weight="700" text-anchor="end" fill="${INK}">${escTxt(pre)}</text>` : '')
      + text(fracCx, cy - 4, num, fracSz)
      + thin(fracCx - barHalf, cy - 1, fracCx + barHalf, cy - 1)
      + text(fracCx, cy + 12, den, fracSz)
      + (post ? `<text x="${fracCx + barHalf + 2}" y="${cy + 4}" font-size="${sz}" font-weight="700" text-anchor="start" fill="${INK}">${escTxt(post)}</text>` : '');
  }
  function table(categories, x, y, width, unit, total, stackedFractions = false) {
    const all = total === undefined ? categories : [...categories, { label: 'ごうけい', count: total }];
    const hasFrac = stackedFractions && all.some(c => /\d+\/\d+/.test(c.label));
    const headH = hasFrac ? 44 : 30;
    // A long name gets a wider column, so that it is not set smaller than the others can be read.
    const weights = all.map(c => Math.max(4, c.label.length) + 0.5), whole = sum(weights);
    let left = x;
    return all.map((c, i) => {
      const own = width * weights[i] / whole, at = left;
      left += own;
      return rect(at, y, own, headH, '#cfe0f8')
        + (hasFrac ? tableHeader(at + own / 2, y, headH, own, c.label) : text(at + own / 2, y + 19, c.label, Math.min(14, Math.floor((own - 2) / c.label.length))))
        + rect(at, y + headH, own, 30, PAPER) + text(at + own / 2, y + headH + 20, c.hidden ? '？' : c.count, 14);
    }).join('') + (unit ? text(x + width - 30, y + headH + 46, `（${unit}）`, 11) : '');
  }
  // Circles stacked from a common base line, with a guide line every few.
  function stacks(categories, x, width, guide, baseOffsets = true, step, nameSize = 11) {
    const most = Math.max(...categories.map(c => (c.drawnCount ?? c.count) + (c.startOffset ?? 0)), guide ?? 0);
    const gap = step ?? Math.min(13, 150 / most), column = width / categories.length, base = 8 + most * gap;
    let body = categories.map((c, i) => {
      const cx = x + i * column + column / 2, lift = baseOffsets ? (c.startOffset ?? 0) : 0;
      const size = gap * (c.dotScale ?? 1);
      return Array.from({ length: c.drawnCount ?? c.count }, (_, n) => circle(cx, base - size / 2 - n * size - lift * gap, size * 0.4, paintFor(c.label, BLUE))).join('')
        + text(cx, base + nameSize + 3, c.label, Math.min(nameSize, Math.floor((column - 6) / c.label.length)));
    }).join('') + thin(x, base, x + width, base);
    if (guide) for (let g = guide; g <= most; g += guide) body += thin(x, base - g * gap, x + width, base - g * gap, 'stroke-dasharray="3 3"') + textEnd(x - 4, base - g * gap + 4, g, nameSize > 11 ? 13 : 12);
    return { body, height: base + 20 };
  }

  // The same graph lying down: one row per kind, circles from a common left line.
  function rows(categories, guide) {
    const most = Math.max(...categories.map(c => c.count), guide ?? 0);
    const gap = Math.min(16, 220 / most), left = 84, row = 24;
    const end = categories.length * row + 4;
    let body = categories.map((c, i) => text(42, i * row + 18, c.label, 11)
      + Array.from({ length: c.count }, (_, n) => circle(left + gap / 2 + n * gap, i * row + 14, gap * 0.4, paintFor(c.label, BLUE))).join('')).join('')
      + thin(left, 0, left, end);
    if (guide) for (let g = guide; g <= most; g += guide) body += thin(left + g * gap, 0, left + g * gap, end, 'stroke-dasharray="3 3"') + text(left + g * gap, end + 14, g, 13);
    return { body, height: end + 20 };
  }

  // Paper folded in half again and again; how many parts it ends in is what is asked.
  function folding() {
    const step = (x, w, h, caption) => rect(x, 20 + (70 - h) / 2, w, h, PAPER) + text(x + w / 2, 110, caption, 12);
    return { height: 120, body: step(14, 70, 70, 'はじめ') + arrow(108, 55) + step(134, 35, 70, '1かい おる')
      + arrow(196, 55) + text(266, 66, '？', 34) + text(266, 110, 'あと 2かい おる', 12) };
  }
  const guideMost = d => d.guideStep ?? 0;
  function dataTableGraph(d) {
    if (d.mode === 'folding') return folding();
    const total = categories => d.totalHidden ? '？' : sum(categories.map(c => c.count));
    // The unit goes into the title, so the table is low and is shown large on a phone.
    if (d.mode === 'table') {
      const hasFrac = d.categories.some(c => /\d+\/\d+/.test(c.label));
      return { height: hasFrac ? 104 : 90, body: text(160, 18, `${d.title}（${d.unit}）`, 15)
        + table(d.categories, 2, 26, 316, '', d.showTotal ? total(d.categories) : undefined, true) };
    }
    // Number cards are drawn as cards (owner, 2027-01-02).
    const cards = d.mode === 'codeGuide' && /かずカード/.test(d.title) ? d.title.match(/[0-9]/g) : undefined;
    if (cards) return { height: 100, body: text(160, 22, 'かずカード', 14)
      + cards.map((n, i) => rect(160 - cards.length * 29 + i * 58 + 5, 34, 48, 58, PAPER) + text(160 - cards.length * 29 + i * 58 + 29, 73, n, 28)).join('') };
    if (d.mode === 'codeGuide') return { height: 40 + (d.examples.length + 1) * 30, body: text(160, 18, d.title, 14)
      + [...d.examples, d.target].map((e, i) => rect(30, 28 + i * 30, 260, 28, i === d.examples.length ? '#ffeaa0' : PAPER)
        + text(160, 47 + i * 30, `${e.group}の ${e.item} → ${e.code}`, 13)).join('') };
    if (d.mode === 'twoViewTables') {
      let body = '';
      // Put the unit in each heading (as in mode === 'table') so the figure stays compact and readable.
      d.views.forEach((v, i) => {
        const y = i * 92;
        body += text(160, y + 18, d.unit ? `${v.id} ${v.title}（${d.unit}）` : `${v.id} ${v.title}`, 14)
          + table(v.categories, 6, y + 26, 308, '', v.showTotal ? total(v.categories) : undefined);
      });
      return { height: d.views.length * 92 + 4, body };
    }
    if (d.mode === 'twoViewGraphs') {
      // The two stand side by side, so that the picture is low and is shown large; the names go on two
      // lines in turn, so that each has room.
      const most = Math.max(guideMost(d), ...d.views.flatMap(v => v.categories.map(c => c.count))), gap = Math.min(9, 112 / most), base = 30 + most * gap;
      let body = '';
      d.views.forEach((v, i) => {
        const left = 20 + i * 158, width = 136, column = width / v.categories.length;
        body += text(left + width / 2, 16, `${v.id} ${v.title}`, 13) + thin(left, base, left + width, base);
        v.categories.forEach((c, n) => {
          const cx = left + n * column + column / 2, sz = Math.min(11, Math.floor((column * 1.8) / c.label.length)), half = c.label.length * sz / 2;
          body += Array.from({ length: c.count }, (_, k) => circle(cx, base - gap / 2 - k * gap, gap * 0.4, paintFor(c.label, BLUE))).join('')
            + text(Math.max(i * 158 + 4 + half, Math.min(i * 158 + 157 - half, cx)), base + 14 + (n % 2) * 14, c.label, sz);
        });
        if (d.guideStep) for (let g = d.guideStep; g <= most; g += d.guideStep) body += thin(left, base - g * gap, left + width, base - g * gap, 'stroke-dasharray="3 3"') + textEnd(left - 4, base - g * gap + 4, g, 11);
      });
      return { height: base + 34, body };
    }
    if (d.mode === 'compareDotLayouts') {
      // Draw 1:1 true circles without vertical squashing and stagger labels onto 2 rows so names never touch (e2.n49:001, 011).
      const most = Math.max(...d.layouts.flatMap(l => l.categories.map(c => (c.drawnCount ?? c.count) * (c.dotScale ?? 1) + (c.startOffset ?? 0))));
      const gap = Math.min(11, 70 / most), topPad = 6, base = topPad + most * gap, rowH = Math.ceil(base + 38);
      let body = '';
      d.layouts.forEach((l, i) => {
        const px = (i % 2) * 160, py = Math.floor(i / 2) * rowH;
        const left = px + 24, w = 130, col = w / l.categories.length, b = py + base;
        body += text(px + 12, py + 18, l.id, 16) + thin(left, b, left + w, b);
        l.categories.forEach((c, n) => {
          const cx = left + n * col + col / 2, lift = c.startOffset ?? 0, size = gap * (c.dotScale ?? 1);
          const sz = 11, half = c.label.length * sz / 2;
          const lx = Math.max(px + 4 + half, Math.min(px + 156 - half, cx));
          body += Array.from({ length: c.drawnCount ?? c.count }, (_, k) =>
            circle(cx, b - size / 2 - k * size - lift * gap, size * 0.4, paintFor(c.label, BLUE))).join('')
            + text(lx, b + 14 + (n % 2) * 14, c.label, sz);
        });
      });
      return { height: Math.ceil(d.layouts.length / 2) * rowH + 4, body };
    }
    const graph = d.orientation === 'horizontal' ? rows(d.categories, d.guideStep)
      : d.mode === 'tableAndDotGraph' ? stacks(d.categories, 24, 290, d.guideStep, true, 7, 14) : stacks(d.categories, 24, 286, d.guideStep);
    if (d.mode === 'tableAndDotGraph') return { height: 86 + graph.height, body: text(160, 16, d.unit ? `${d.title}（${d.unit}）` : d.title, 15) + table(d.categories, 6, 22, 308, '') + `<g transform="translate(0 82)">${graph.body}</g>` };
    return { height: graph.height + 24, body: text(160, 16, d.title, 14) + `<g transform="translate(0 20)">${graph.body}</g>` };
  }

  return { placeValueBlocks, numberLineScale, verticalAddition, hissanLayout, tapeDiagram, multiplyVisual, multiplicationGrid,
    rulerMeasure, lengthTapeDiagram, dayTimeline, capacityMeasure, planeShapeGrid, boxSolidNet, fractionVisual, dataTableGraph };
}
