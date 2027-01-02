import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { convertDraft } from '../scripts/dev-draft-banks.mjs';
import { glue } from '../src/domain/glue.ts';
import { textEm } from '../src/domain/questionLines.ts';
import { localDrafts } from '../scripts/drafts-dir.mjs';

// The drafts are private (C76). Without them (GitHub's builds), the tests that read them are skipped.
const drafts = localDrafts();
const skip = !drafts && 'no question drafts on this PC';

function loadDraftQuestion(file, number, road, grade, id) {
  const draft = JSON.parse(readFileSync(file, 'utf8'));
  const bank = convertDraft(draft, number, road, grade);
  const question = bank.questions.find(q => q.id === id);
  assert.ok(question, 'Question not found: ' + id);
  return question;
}

test('capacityMeasure centers 1dL/1L cup rows and operator so headings stay centered (e2.n37:013, e2.n40:013)', { skip }, () => {
  for (const [file, num, id] of [
    [drafts + '/add/toc.e2.n37.json', 37, 'draft:toc.e2.n37:013'],
    [drafts + '/add/toc.e2.n40.json', 40, 'draft:toc.e2.n40:013'],
  ]) {
    const { diagram } = loadDraftQuestion(file, num, 'n', 'e2', id);
    const rects = [...diagram.svg.matchAll(/<rect x="([^"]+)" y="([^"]+)" width="([^"]+)"/g)]
      .map(m => ({ x: Number(m[1]), y: Number(m[2]), w: Number(m[3]) }))
      .filter(r => r.w < 100);
    assert.ok(rects.length > 0);
    const byY = new Map();
    for (const r of rects) (byY.get(r.y) ?? byY.set(r.y, []).get(r.y)).push(r);
    for (const row of byY.values()) {
      const left = Math.min(...row.map(r => r.x));
      const right = Math.max(...row.map(r => r.x + r.w));
      assert.ok(Math.abs((left + right) / 2 - 160) < 0.5, `${id} cup row not centered: [${left}, ${right}]`);
    }
    if (id === 'draft:toc.e2.n40:013') {
      assert.match(diagram.svg, /<text x="160"[^>]*>−<\/text>/);
    }
  }
});

test('fractionVisual comparePartitions leaves clear gap between labels and rectangles (e2.n46:001, 003, e2.n47:002)', { skip }, () => {
  for (const [file, num, id] of [
    [drafts + '/toc.e2.n46.json', 46, 'draft:toc.e2.n46:001'],
    [drafts + '/toc.e2.n46.json', 46, 'draft:toc.e2.n46:003'],
    [drafts + '/toc.e2.n47.json', 47, 'draft:toc.e2.n47:002'],
  ]) {
    const { diagram } = loadDraftQuestion(file, num, 'n', 'e2', id);
    const labels = [...diagram.svg.matchAll(/<text x="([^"]+)" y="([^"]+)" font-size="([^"]+)"[^>]*>([アイウエ])<\/text>/g)]
      .map(m => ({ x: Number(m[1]), y: Number(m[2]), size: Number(m[3]), label: m[4], index: m.index }));
    const rects = [...diagram.svg.matchAll(/<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/g)]
      .map(m => ({ x: Number(m[1]), y: Number(m[2]), w: Number(m[3]), h: Number(m[4]), index: m.index }))
      .filter(r => r.w < 300);
    assert.equal(labels.length, 4);
    for (const lbl of labels) {
      const lblRight = lbl.x + lbl.size / 2;
      for (const r of rects) {
        const sameRow = lbl.y >= r.y && lbl.y <= r.y + r.h + 10;
        const sameHalf = (lbl.x < 160) === (r.x < 160);
        if (sameRow && sameHalf) {
          assert.ok(lblRight <= r.x - 4, `${id} label ${lbl.label} right=${lblRight} overlaps rect x=${r.x}`);
          assert.ok(lbl.index > r.index, `${id} label ${lbl.label} should be drawn after shape`);
        }
      }
    }
  }
});

test('dataTableGraph guide tick 10 stays inside SVG without duplicate text-anchor (e2.n49:018, 004)', { skip }, () => {
  for (const [file, num, id] of [
    [drafts + '/add/toc.e2.n49.json', 49, 'draft:toc.e2.n49:018'],
    [drafts + '/toc.e2.n49.json', 49, 'draft:toc.e2.n49:004'],
  ]) {
    const { diagram } = loadDraftQuestion(file, num, 'n', 'e2', id);
    assert.doesNotMatch(diagram.svg, /text-anchor="[^"]+"[^>]*text-anchor=/);
    const tick10 = /<text x="([^"]+)"[^>]*text-anchor="end"[^>]*>10<\/text>/.exec(diagram.svg);
    assert.ok(tick10, `${id} missing right-aligned tick 10`);
    assert.ok(Number(tick10[1]) >= 20, `${id} tick 10 x=${tick10[1]} too close to left edge`);
  }
});

test('glue keeps worded equations and unspaced minus/div together without gluing particles (e2.n50:010)', () => {
  const step = glue('あるき 15 ＋ バス 11 ＋ じてんしゃ 6 ＝ 32｜人《にん》だよ。');
  const stepRuns = step.split(/[ 　、。・：]/).filter(r => /[＋−×÷＝=]/.test(r));
  assert.equal(stepRuns.length, 1);
  assert.match(stepRuns[0], /あるき\u00a015\u00a0＋\u00a0バス\u00a011\u00a0＋\u00a0じてんしゃ\u00a06\u00a0＝\u00a032/);

  const expl = glue('アの ｜合計《ごうけい》は 13＋9＋14＋8＝44｜人《にん》。イも ｜合計《ごうけい》が 44｜人《にん》なので、44−（15＋11＋6）＝12｜人《にん》だよ。');
  assert.ok(expl.includes('は 13'), 'particle は must remain breakable before equation');
  assert.ok(expl.includes('44\u2060−\u2060（'), 'unspaced minus must stay glued to 44');
  assert.ok(textEm(stepRuns[0]) > 20 && textEm(stepRuns[0]) < 26);
});
