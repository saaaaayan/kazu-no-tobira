// Runs in the capture page (C75): shows one figure as the app draws it and copies what is painted into SVG.
(() => {
  const round = n => Math.round(n * 10) / 10;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const painted = color => color && color !== 'transparent' && !/rgba\([^)]*, 0\)$/.test(color);
  const graphemes = new Intl.Segmenter('ja', { granularity: 'grapheme' });

  function toSvg(root, win) {
    const base = root.getBoundingClientRect(), warn = [], out = [], taps = [];
    const box = r => ({ x: round(r.left - base.left), y: round(r.top - base.top), w: round(r.width), h: round(r.height) });
    const sides = root.querySelector('[data-testid="counting-left-right-layout"]');
    const walk = el => {
      const s = win.getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return;
      const r = el.getBoundingClientRect(), { x, y, w, h } = box(r);
      const faded = Number(s.opacity) < 1;
      if (faded) out.push(`<g opacity="${s.opacity}">`);
      if (s.transform !== 'none') warn.push('transform');
      if (s.backgroundImage !== 'none') warn.push('background-image');
      if (el.tagName.toLowerCase() === 'svg') {
        const copy = el.cloneNode(true);
        copy.removeAttribute('class'); copy.removeAttribute('style');
        for (const [k, v] of [['x', x], ['y', y], ['width', w], ['height', h], ['fill', copy.getAttribute('fill') ?? s.fill]]) copy.setAttribute(k, v);
        out.push(new win.XMLSerializer().serializeToString(copy));
      } else {
        if (el.tagName === 'IMG') warn.push('img');
        const radius = corner => { const v = s[corner]; return v.endsWith('%') ? Math.min(w, h) * parseFloat(v) / 100 : parseFloat(v) || 0; };
        const rx = round(Math.min(radius('borderTopLeftRadius'), w / 2, h / 2));
        const edge = ['Top', 'Right', 'Bottom', 'Left'].map(side => ({ side, w: parseFloat(s[`border${side}Width`]) || 0,
          c: s[`border${side}Color`], style: s[`border${side}Style`] }));
        const same = edge.every(e => e.w === edge[0].w && e.c === edge[0].c && e.style === edge[0].style);
        const dash = e => e.style === 'dashed' ? ` stroke-dasharray="${e.w * 3} ${e.w * 2}"` : e.style === 'dotted' ? ` stroke-dasharray="${e.w} ${e.w}"` : '';
        const fill = painted(s.backgroundColor) ? s.backgroundColor : 'none';
        const stroked = same && edge[0].w > 0 && edge[0].style !== 'none' && painted(edge[0].c);
        if (w > 0 && h > 0 && (fill !== 'none' || stroked)) {
          const i = stroked ? edge[0].w / 2 : 0;
          out.push(`<rect x="${round(x + i)}" y="${round(y + i)}" width="${round(w - 2 * i)}" height="${round(h - 2 * i)}"`
            + (rx ? ` rx="${round(Math.max(0, rx - i))}"` : '') + ` fill="${fill}"`
            + (stroked ? ` stroke="${edge[0].c}" stroke-width="${edge[0].w}"${dash(edge[0])}` : '') + '/>');
        }
        if (!same) for (const e of edge) if (e.w > 0 && e.style !== 'none' && painted(e.c)) {
          const i = e.w / 2, inset = rx;
          const p = e.side === 'Top' ? [x + inset, y + i, x + w - inset, y + i] : e.side === 'Bottom' ? [x + inset, y + h - i, x + w - inset, y + h - i]
            : e.side === 'Left' ? [x + i, y + inset, x + i, y + h - inset] : [x + w - i, y + inset, x + w - i, y + h - inset];
          out.push(`<line x1="${round(p[0])}" y1="${round(p[1])}" x2="${round(p[2])}" y2="${round(p[3])}" stroke="${e.c}" stroke-width="${e.w}"${dash(e)}/>`);
        }
      }
      if (el.getAttribute('role') === 'button' || el.tagName === 'BUTTON') {
        const label = el.getAttribute('aria-label') ?? '';
        const group = sides ? [...sides.children].findIndex(side => side.contains(el)) : -1;
        taps.push({ x: round(x + w / 2), y: round(y + h / 2), size: w, name: label.split('、')[0],
          ...(el.getAttribute('aria-disabled') === 'true' || el.disabled ? { skip: true } : {}), ...(group >= 0 ? { group } : {}) });
      }
      if (el.tagName.toLowerCase() !== 'svg') for (const child of el.childNodes) {
        if (child.nodeType === 1) walk(child);
        else if (child.nodeType === 3 && child.data.trim()) text(child, s);
      }
      if (faded) out.push('</g>');
    };
    // One <text> for each line a text node stands on.
    const text = (node, s) => {
      const lines = [];
      for (const { segment, index } of graphemes.segment(node.data)) {
        const range = win.document.createRange();
        range.setStart(node, index); range.setEnd(node, index + segment.length);
        const r = range.getBoundingClientRect();
        if (!r.width) continue;
        const line = lines.at(-1);
        if (line && Math.abs(line.top - r.top) < 2) { line.s += segment; line.right = r.right; line.n += 1; }
        else lines.push({ s: segment, left: r.left, right: r.right, top: r.top, height: r.height, n: 1 });
      }
      for (const line of lines) {
        if (!line.s.trim()) continue;
        const width = round(line.right - line.left), left = round(line.left - base.left), middle = round(line.top + line.height / 2 - base.top);
        const place = line.n === 1 ? `x="${round(left + width / 2)}" text-anchor="middle"` : `x="${left}" textLength="${width}" lengthAdjust="spacingAndGlyphs"`;
        out.push(`<text ${place} y="${middle}" dominant-baseline="central" font-family="${esc(s.fontFamily)}" font-size="${parseFloat(s.fontSize)}"`
          + (s.fontWeight !== '400' ? ` font-weight="${s.fontWeight}"` : '') + ` fill="${s.color}"`
          + (/^\s|\s$|\s\s/.test(line.s) ? ' xml:space="preserve"' : '') + `>${esc(line.s)}</text>`);
      }
    };
    walk(root);
    // The font most letters use is named once, on the picture itself.
    const named = out.join('').match(/ font-family="[^"]*"/g) ?? [];
    const common = named.sort((a, b) => named.filter(n => n === b).length - named.filter(n => n === a).length)[0] ?? '';
    const body = common ? out.join('').replaceAll(common, '') : out.join('');
    const width = round(base.width), height = round(base.height);
    return { warn: [...new Set(warn)], picture: { width, height, ...(taps.length ? { taps } : {}),
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"${common}>${body}</svg>` } };
  }

  // Draws the picture at the same width and says how far any letter or thing has moved (px).
  function drift(root, picture, win) {
    const marks = (el, base) => {
      const walker = el.ownerDocument.createTreeWalker(el, win.NodeFilter.SHOW_TEXT), found = [];
      for (let node; (node = walker.nextNode());) for (const { segment, index } of graphemes.segment(node.data)) {
        if (!segment.trim()) continue;
        const range = el.ownerDocument.createRange();
        range.setStart(node, index); range.setEnd(node, index + segment.length);
        const r = range.getBoundingClientRect();
        if (r.width) found.push({ c: segment, x: r.left + r.width / 2 - base.left, y: r.top + r.height / 2 - base.top });
      }
      return found;
    };
    const holder = win.document.createElement('div');
    holder.style.cssText = `position:absolute;left:0;top:0;width:${picture.width}px;height:${picture.height}px`;
    holder.innerHTML = picture.svg;
    root.ownerDocument.body.appendChild(holder);
    const svg = holder.querySelector('svg');
    svg.setAttribute('width', picture.width); svg.setAttribute('height', picture.height);
    const before = marks(root, root.getBoundingClientRect()), after = marks(svg, svg.getBoundingClientRect());
    holder.remove();
    // Letters drawn inside an inline SVG are counted on both sides alike.
    if (before.map(m => m.c).join('') !== after.map(m => m.c).join('')) return { letters: 'differ', before: before.length, after: after.length };
    return { px: Math.round(Math.max(0, ...before.map((m, i) => Math.hypot(m.x - after[i].x, m.y - after[i].y)))) };
  }

  window.capture = async (jobs, report) => {
    const frames = {};
    for (const size of [[375, 700], [360, 620]]) {
      const frame = document.createElement('iframe');
      frame.style.cssText = `width:${size[0]}px;height:${size[1]}px;border:0`;
      const ready = new Promise(done => addEventListener('message', function on(e) {
        if (e.source === frame.contentWindow && e.data.kazuFrameReady) { removeEventListener('message', on); done(); }
      }));
      frame.src = '/admin?kazuFrame=1';
      document.body.appendChild(frame);
      await ready;
      frames[size[1]] = frame;
    }
    let run = 0;
    const show = async (height, job, phase) => {
      const frame = frames[height], win = frame.contentWindow, mine = ++run;
      win.postMessage({ kazuFrame: { run: mine, figure: { diagram: job.diagram, phase, story: job.story, compact: job.compact, width: height === 700 ? 359 : 344 },
        question: { id: job.id }, stage: {} } }, location.origin);
      // The board measures itself and lays out again: wait until it stands still.
      let last = '', still = 0;
      for (let i = 0; i < 100 && still < 3; i++) {
        await new Promise(next => setTimeout(next, 30));
        const root = frame.contentDocument.querySelector(`[data-testid="figure-root-${mine}"]`);
        const now = root ? root.innerHTML.length + ':' + root.getBoundingClientRect().height + ':' + root.innerHTML : '';
        still = now && now === last ? still + 1 : 0;
        last = now;
      }
      await frame.contentDocument.fonts.ready;
      const root = frame.contentDocument.querySelector(`[data-testid="figure-root-${mine}"]`);
      return root && { root: root.firstElementChild ?? root, win };
    };
    for (const job of jobs) {
      const result = { pictures: {}, warn: [], drift: 0 };
      for (const [name, height, phase] of [['question', 700, 'question'], ['hint', 700, 'hint'], ['solution', 700, 'solution'], ['low', 620, 'question']]) {
        const shown = await show(height, job, phase);
        if (!shown) { result.warn.push(name + ' missing'); continue; }
        const got = toSvg(shown.root, shown.win);
        result.pictures[name] = got.picture;
        result.warn.push(...got.warn.map(w => name + ' ' + w));
        const moved = drift(shown.root, got.picture, shown.win);
        if (moved.letters) result.warn.push(`${name} letters ${moved.before}/${moved.after}`);
        else result.drift = Math.max(result.drift, moved.px);
      }
      await report(job.id, result);
    }
  };
})();
