// Drives the check-screen frame (/admin?kazuFrame=1) for scripts/measure-full.mjs. Draws only; records nothing.
// From the harness of the C27 screen check (2027-01-02), with the figure's letter size and overlaps added.
(() => {
const H = window.H = {};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const JOBS = window.JOBS;
let overlay = document.getElementById('hv');
if (!overlay) { overlay = document.createElement('div'); overlay.id = 'hv'; document.body.append(overlay); }
overlay.style.cssText = 'position:fixed;inset:0;overflow:hidden';
let runNo = 10;

function mk(w, h, parent) {
  return new Promise(res => {
    const f = document.createElement('iframe');
    f.style.cssText = `border:0;width:${w}px;height:${h}px;background:#fff;position:absolute;left:0;top:0;transform-origin:0 0`;
    f.W = w; f.H_ = h;
    const rec = e => { if (e.source === f.contentWindow && e.data?.kazuFrameReady) { removeEventListener('message', rec); res(f); } };
    addEventListener('message', rec);
    f.src = '/admin?kazuFrame=1';
    (parent || overlay).append(f);
  });
}
function put(f, job) {
  const run = ++runNo;
  return new Promise(res => {
    const t = setTimeout(() => { removeEventListener('message', rec); res('timeout'); }, 8000);
    const rec = e => {
      if (e.source !== f.contentWindow) return;
      if (e.data?.kazuFrameShown === job.data.question.id || e.data?.kazuFrameError) {
        clearTimeout(t); removeEventListener('message', rec); res(e.data.kazuFrameError || 'ok');
      }
    };
    addEventListener('message', rec);
    f.contentWindow.postMessage({ kazuFrame: { ...job.data, run } }, location.origin);
  });
}
const D = f => f.contentDocument;
const buttons = f => [...D(f).querySelectorAll('[role=button],button')];
const label = b => (b.getAttribute('aria-label') || b.innerText || '').trim();
const button = (f, re) => buttons(f).find(b => re.test(label(b)));
const plain = s => String(s).replace(/｜/g, '').replace(/《[^》]*》/g, '').replace(/\s+/g, '');

async function open(f, job) {
  const r = await put(f, job);
  await sleep(120);
  return r;
}
const hintButton = f => button(f, /(ヒント$)|(ヒント.{0,6}みる)/);
async function hints(f) {
  for (let i = 0; i < 3; i++) { const b = hintButton(f); if (!b) break; b.click(); await sleep(80); }
  await sleep(80);
}
const hintsOpen = (f, job) => !hintButton(f);
async function answer(f, job, correct) {
  const q = job.data.question;
  if (q.type === 'choice') {
    const option = correct ? q.answer : q.choices.find(c => c !== q.answer);
    let b = D(f).querySelector(`[data-testid="kazu-inline-choice-${CSS.escape(String(option))}"]`);
    if (!b) b = buttons(f).find(x => plain(label(x)) === plain(option) || plain(x.innerText) === plain(option));
    if (!b) return '選択肢が押せない';
    b.click();
  } else {
    if (!/^\d+$/.test(q.answer)) return '特殊な答え方';
    const value = correct ? q.answer : (q.answer === '1' ? '2' : '1');
    for (const ch of value) {
      const b = buttons(f).find(x => label(x) === ch);
      if (!b) return '数字が押せない';
      b.click(); await sleep(30);
    }
  }
  await sleep(60);
  const check = button(f, /こたえあわせ|答え合わせ/);
  if (check) check.click();
  await sleep(200);
  const text = D(f).body.innerText;
  if (!/せいかい|ちがう|正解|ただしい/.test(text)) return '判定が出ない';
  if (correct === /ちがうよ|ざんねん|不正解/.test(text)) return '正誤が逆';
  const more = button(f, /くわしい/);
  if (more) { more.click(); await sleep(150); }
  return 'ok';
}

function visible(el, win) {
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const s = win.getComputedStyle(el);
  if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return null;
  return r;
}
const scroller = f => [...D(f).querySelectorAll('div')].filter(e => /auto|scroll/.test(f.contentWindow.getComputedStyle(e).overflowY) && e.clientHeight > f.H_ / 2).pop();

function measure(f, job, scene) {
  const doc = D(f), win = f.contentWindow, W = f.W, out = [];
  const body = doc.body.innerText;
  if (/[｜《》]/.test(body)) out.push('ルビ記号が出ている');
  if (/undefined|NaN|\[object/.test(body)) out.push('undefinedなどの文字');
  const all = [...doc.body.querySelectorAll('*')];
  let sideways = null;
  for (const el of all) {
    if (el.closest('style,script')) continue;
    const r = visible(el, win);
    if (!r) continue;
    if (!sideways && (r.right > W + 1.5 || r.left < -1.5) && r.width < W * 3) sideways = el;
    const s = win.getComputedStyle(el);
    if ((s.overflowX === 'hidden' && el.scrollWidth > el.clientWidth + 3 || s.overflowY === 'hidden' && el.scrollHeight > el.clientHeight + 3) && el.innerText?.trim() && el.clientHeight > 8)
      out.push('欠け:' + el.innerText.trim().replace(/\n/g, ' ').slice(0, 20) + ` ${el.scrollWidth - el.clientWidth}x${el.scrollHeight - el.clientHeight}px`);
  }
  if (sideways) { const r = sideways.getBoundingClientRect(); out.push(`横はみ出し ${Math.round(Math.max(r.right - W, -r.left))}px ${(sideways.innerText || sideways.tagName).slice(0, 20)}`); }
  // words cut by a line break
  const walker = doc.createTreeWalker(doc.body, 4);
  const range = doc.createRange();
  let node;
  while ((node = walker.nextNode())) {
    const t = node.data;
    if (t.length < 2 || node.parentElement.closest('style,script')) continue;
    range.selectNodeContents(node);
    if (range.getClientRects().length < 2) continue;
    let prev = null;
    for (let i = 0; i < t.length; i++) {
      range.setStart(node, i); range.setEnd(node, i + 1);
      const r = range.getClientRects()[0];
      if (!r || !r.width) continue;
      if (prev && r.top > prev.top + prev.height * 0.6) {
        const a = t[prev.i], b = t[i];
        if (!/[\s　、。！？!?）」』：:・…,.]/.test(a) && !/[\s　（「『]/.test(b) && i - prev.i === 1)
          out.push('語の途中で改行:' + t.slice(Math.max(0, i - 6), i) + '／' + t.slice(i, i + 6));
      }
      if (prev && r.top > prev.top + prev.height * 0.6 && !/\n/.test(t.slice(prev.i, i + 1))) {
        let p = i - 1; while (p >= 0 && /\s/.test(t[p])) p--;
        let n = i; while (n < t.length && /\s/.test(t[n])) n++;
        const before = t[p] || '', rest = t.slice(n);
        if (/[＝=＋+－−×÷]/.test(before) || (/[＋+－−×÷＝=]/.test(rest[0] || '') && /[0-9０-９]/.test(before))
          || (/[0-9０-９]/.test(before) && /^(こ|まい|えん|円|にん|人|ほん|ぽん|ぼん|本|ひき|ぴき|びき|匹|だい|台|さつ|冊|とう|わ|cm|mm|じ|時|ふん|ぷん|分|かい|回|ばん|番|つ|ｍ|m|L|dL|mL)/.test(rest)))
          out.push('式や単位で改行:' + t.slice(Math.max(0, p - 7), p + 1) + '／' + rest.slice(0, 7));
      }
      prev = { i, top: r.top, height: r.height };
    }
  }
  for (const b of buttons(f)) {
    const r = visible(b, win);
    if (r && (r.width < 43.5 || r.height < 43.5)) out.push(`44px未満:${label(b).slice(0, 12)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  const figure = doc.querySelector('[data-testid="question-figure"]');
  if (job.data.question.diagram) {
    if (!figure) out.push('図の枠が無い');
    else {
      const box = figure.getBoundingClientRect();
      let l = Infinity, r = -Infinity;
      for (const el of figure.querySelectorAll('*')) {
        const tag = el.tagName.toLowerCase();
        if (el.closest('svg') && tag !== 'svg' && el.closest('svg') !== el) {
          if (!/^(rect|circle|ellipse|line|path|polygon|polyline|text|image|use)$/.test(tag)) continue;
          if (tag === 'rect' && el.getBoundingClientRect().width > box.width * 0.93) continue;
        } else if (tag === 'svg' || el.children.length) continue;
        else if (!el.textContent.trim() && tag !== 'img') {
          const s = win.getComputedStyle(el);
          if (s.borderTopWidth === '0px' && s.borderLeftWidth === '0px' && /rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor) && s.backgroundImage === 'none') continue;
        }
        const e = visible(el, win);
        if (!e || e.width > box.width * 0.97) continue;
        l = Math.min(l, e.left); r = Math.max(r, e.right);
      }
      if (r > l) {
        const diff = Math.round((l - box.left) - (box.right - r));
        if (Math.abs(diff) > 14) out.push(`図の左右の差 ${diff}px`);
        if (l < box.left - 2 || r > box.right + 2) out.push('図が枠からはみ出す');
      }
    }
  }
  // Letters of the figure as they are seen (after the figure was shrunk), figures' letters on each other,
  // and pictures of one question touching each other.
  if (figure) {
    let smallest = Infinity, word = '';
    for (const svg of figure.querySelectorAll('svg')) {
      const view = svg.viewBox?.baseVal;
      if (!view?.width) continue;
      const scale = svg.getBoundingClientRect().width / view.width;
      const texts = [...svg.querySelectorAll('text')].filter(t => t.textContent.trim());
      const boxes = texts.map(t => t.getBoundingClientRect());
      texts.forEach((t, i) => {
        const px = parseFloat(win.getComputedStyle(t).fontSize) * scale;
        if (px < smallest) { smallest = px; word = t.textContent.trim(); }
        for (let j = i + 1; j < texts.length; j++) {
          const a = boxes[i], b = boxes[j];
          const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (x > 2 && y > a.height * 0.35) out.push(`図の字が重なる:${t.textContent.trim()}／${texts[j].textContent.trim()}`);
        }
      });
    }
    const zoom = +(figure.style.zoom || 1);
    for (const el of figure.querySelectorAll('div,span')) {
      if (el.children.length || !/[぀-ヿ一-鿿0-9]/.test(el.textContent)) continue;
      const px = parseFloat(win.getComputedStyle(el).fontSize) * zoom;
      if (px < smallest) { smallest = px; word = el.textContent.trim(); }
    }
    if (smallest < 9) out.push(`図の字が小さい ${smallest.toFixed(1)}px:${word.slice(0, 10)}`);
    const parts = [...figure.children].map(e => visible(e, win)).filter(Boolean);
    parts.slice(1).forEach((b, i) => {
      const gap = b.top - parts[i].bottom;
      if (gap < 4 && b.left < parts[i].right && parts[i].left < b.right) out.push(`図どうしが近い ${Math.round(gap)}px`);
    });
  }
  if (scene === 'open') {
    const sc = scroller(f);
    if (sc) {
      const memo = sc.querySelector('[data-testid="question-optional-tool"]');
      const over = memo && W < 600 ? memo.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - sc.clientHeight
        : sc.scrollHeight - (memo ? memo.offsetHeight : 0) - sc.clientHeight;
      if (over > 2) out.push(`1画面に収まらない ${Math.round(over)}px`);
    } else out.push('本体が読めない');
  }
  return [...new Set(out)];
}

// One worker keeps its own frame of each size.
async function one(job, frames) {
  const got = {};
  for (const [w, h] of window.SIZES) {
    const key = w + 'x' + h;
    const f = frames[key] || (frames[key] = await mk(w, h));
    const res = got[key] = {};
    const o = await open(f, job);
    if (o !== 'ok') { res.open = ['表示できない:' + o]; continue; }
    await sleep(window.SETTLE);
    res.open = measure(f, job, 'open');
    if (!window.ALL_SCENES) continue;
    await hints(f); res.hint = measure(f, job, 'hint');
    for (const [scene, ok] of [['wrong', false], ['right', true]]) {
      await open(f, job);
      const a = await answer(f, job, ok);
      res[scene] = a === 'ok' ? measure(f, job, scene) : ['操作できない:' + a];
    }
  }
  return got;
}
H.run = async (report, workers) => {
  let next = 0;
  await Promise.all(Array.from({ length: workers }, async () => {
    const frames = {};
    while (next < JOBS.length) {
      const job = JOBS[next++];
      let got;
      try { got = await one(job, frames); } catch (e) { got = { error: String(e) }; }
      await report(job.data.question.id, got);
    }
  }));
};
})();
