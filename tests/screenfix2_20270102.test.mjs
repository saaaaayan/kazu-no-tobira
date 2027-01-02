import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { convertDraft, mergeAdditions } from '../scripts/dev-draft-banks.mjs';
import { iconOf } from '../scripts/fixed-icon-font.mjs';
import { countingNumbers, countsEachRow } from '../src/domain/countingMarks.ts';
import { localDrafts } from '../scripts/drafts-dir.mjs';

// The drafts are private (C76). Without them (GitHub's builds), the tests that read them are skipped.
const drafts = localDrafts();
const skip = !drafts && 'no question drafts on this PC';

function loadStage(grade, road, num) {
  const name = `${grade}.${road}${String(num).padStart(2, '0')}.json`;
  const base = JSON.parse(readFileSync(join(drafts, 'toc.' + name), 'utf8'));
  let added;
  try { added = JSON.parse(readFileSync(join(drafts, 'add', 'toc.' + name), 'utf8')); } catch {}
  let patterns = {};
  try { patterns = JSON.parse(readFileSync(join(drafts, 'add', `patterns.${grade}.json`), 'utf8')); } catch {}
  return convertDraft(mergeAdditions(base, added, patterns), num, road, grade);
}

function loadQuestion(grade, road, num, id) {
  const q = loadStage(grade, road, num).questions.find(item => item.id === id);
  assert.ok(q, 'Question not found: ' + id);
  return q;
}

test('fixed-icon-font registers the 5 existing K50 icons needed by K40-05', () => {
  assert.equal(iconOf['🥛'], 144);
  assert.equal(iconOf['🧺'], 146);
  assert.equal(iconOf['📦'], 147);
  assert.equal(iconOf['🛍'], 148);
  assert.equal(iconOf['🥣'], 149);
});

test('QuestionSupport handles hidden cup, picture-graph icons, unframed 10-split, and box heading without box frame', () => {
  const src = readFileSync('src/components/QuestionSupport.tsx', 'utf8');
  // e1.n03:013 cup + ？
  assert.match(src, /const hiddenCup=diagram\.rows\.length===1 && !diagram\.rows\[0\]\.label && \/コップ\.\*かくれ\/\.test\(rubyBase\(story\)\);/);
  assert.match(src, /testID="counting-hidden-cup"[\s\S]*🥛[\s\S]*？/);
  // e1.n06:027 basket & plate fixed icons only for かご / おさら
  assert.match(src, /name === 'かご' \? '🧺' : name === 'おさら' \? '🥣' : undefined/);
  // e1.n18:021 exact 0-impact guard on tenFrame
  assert.match(src, /phase !== 'solution' && diagram\.first === 10 && !diagram\.second && !diagram\.third && \/ふたりで おなじ かずずつ わけます\/\.test\(plainStory\)/);
  // e1.n29:013 & 003 borrowTen box heading only (no border/frame added)
  assert.match(src, /testID="borrow-ten-box-heading"[\s\S]*📦[\s\S]*はこの なか/);
  assert.match(src, /boxHeadingWrap:\{alignItems:'center',gap:4\}/);
  // WorkedSolution uses solutionFigure when present
  assert.match(src, /const figure = question\.solutionFigure \?\? question\.diagram;/);
});

test('ordinalSolution produces countable 1..N explanation figures while keeping question band untouched (e1.t02:001 etc.)', { skip }, () => {
  const q1 = loadQuestion('e1', 't', 2, 'draft:toc.e1.t02:001');
  assert.match(q1.diagram.svg, /・・・/, 'question figure must keep uncountable band');
  assert.ok(q1.solutionFigure, 'e1.t02:001 must have countable solutionFigure');
  assert.doesNotMatch(q1.solutionFigure.svg, /・・・/);
  for (let n = 1; n <= 6; n++) assert.match(q1.solutionFigure.svg, new RegExp(`>${n}<`));
  assert.match(q1.solutionFigure.svg, /🧒/);
  assert.match(q1.solutionFigure.svg, /りこさん/);

  // Animal between problem (e1.t02:003) uses dog and cat icons, no invented animals
  const q3 = loadQuestion('e1', 't', 2, 'draft:toc.e1.t02:003');
  assert.ok(q3.solutionFigure);
  assert.match(q3.solutionFigure.svg, /🐶[\s\S]*🐱/);
  for (let n = 1; n <= 8; n++) assert.match(q3.solutionFigure.svg, new RegExp(`>${n}<`));

  // Larger 2-row lines (e2.n15:022, 16 people) and ordinalAdditionLine (e1.n24:021, 022)
  const q16 = loadQuestion('e2', 'n', 15, 'draft:toc.e2.n15:022');
  assert.ok(q16.solutionFigure);
  for (let n = 1; n <= 16; n++) assert.match(q16.solutionFigure.svg, new RegExp(`>${n}<`));
  const q21 = loadQuestion('e1', 'n', 24, 'draft:toc.e1.n24:021');
  assert.match(q21.diagram.svg, /まえから 4ばんめ/, 'question diagram of e1.n24:021 stays unchanged');
  assert.ok(q21.solutionFigure);
  for (let n = 1; n <= 7; n++) assert.match(q21.solutionFigure.svg, new RegExp(`>${n}<`));
});

test('placeValueBlocks draws fixed candy/bag icons ONLY for e2.n05:012 (not expanded to other questions)', { skip }, () => {
  const q = loadQuestion('e2', 'n', 5, 'draft:toc.e2.n05:012');
  assert.match(q.diagram.svg, /🍬/);
  assert.match(q.diagram.svg, /1ふくろ 10こ/);
  const bags = q.diagram.svg.match(/🛍/g) ?? [];
  assert.equal(bags.length, 19);
  assert.doesNotMatch(q.diagram.svg, />190</, 'must not write answer 190');

  // Unapproved scope expansions must NOT use bag icons
  const n01 = loadQuestion('e2', 'n', 1, 'draft:toc.e2.n01:013');
  assert.doesNotMatch(n01.diagram.svg, /🛍/);
  const n02 = loadQuestion('e2', 'n', 2, 'draft:toc.e2.n02:013');
  assert.doesNotMatch(n02.diagram.svg, /🛍/);
});

test('multiplicationGrid draws fixed bag & item icons ONLY for splitRows bag problems (e2.n25:006, 019)', { skip }, () => {
  const q6 = loadQuestion('e2', 'n', 25, 'draft:toc.e2.n25:006');
  assert.equal((q6.diagram.svg.match(/🍬/g) ?? []).length, 84);
  assert.match(q6.diagram.svg, /9ふくろ/);
  assert.match(q6.diagram.svg, /3ふくろ/);
  assert.doesNotMatch(q6.diagram.svg, />(63|21|84)</);
  assert.doesNotMatch(q6.diagram.svg, /<circle/);

  const q19 = loadQuestion('e2', 'n', 25, 'draft:toc.e2.n25:019');
  assert.equal((q19.diagram.svg.match(/🍪/g) ?? []).length, 96);
  assert.match(q19.diagram.svg, /9ふくろ/);
  assert.match(q19.diagram.svg, /3ふくろ/);
  assert.doesNotMatch(q19.diagram.svg, />(72|24|96)</);

  // Unapproved scope expansions must stay unchanged (e2.n25:005 uses splitCols + box, abstract dots stay circles)
  const q5 = loadQuestion('e2', 'n', 25, 'draft:toc.e2.n25:005');
  assert.match(q5.diagram.svg, /<circle/);
  assert.doesNotMatch(q5.diagram.svg, /🛍|📦/);
});

test('rulerWithCloseUp separates dashed lines from caption and uses 5cm labels when maxCm > 16', { skip }, () => {
  for (const [num, id, sparse] of [
    [28, 'draft:toc.e2.n28:005', true],
    [28, 'draft:toc.e2.n28:010', false],
    [28, 'draft:toc.e2.n28:017', false],
    [28, 'draft:toc.e2.n28:020', true],
  ]) {
    const q = loadQuestion('e2', 'n', num, id);
    const svg = q.diagram.svg;
    const cap = /<text[^>]*y="([^"]+)"[^>]*>おおきく した ず<\/text>/.exec(svg);
    assert.ok(cap, `${id} missing caption`);
    const capY = Number(cap[1]);
    const path = /<path d="M[^"]* 71L12 (\d+)M[^"]* 71L308 (\d+)"/.exec(svg);
    assert.ok(path, `${id} missing dashed magnification path`);
    assert.ok(Number(path[1]) <= capY - 12, `${id} dashed line y=${path[1]} too close to caption y=${capY}`);
    // No duplicate stroke-width or text-anchor attributes
    assert.doesNotMatch(svg, /stroke-width="[^"]+"[^>]*stroke-width=/);
    assert.doesNotMatch(svg, /text-anchor="[^"]+"[^>]*text-anchor=/);
    if (sparse) {
      assert.doesNotMatch(svg, /<text[^>]*y="65"[^>]*>11<\/text>/, `${id} should skip non-5cm labels on top ruler`);
      assert.match(svg, /<text[^>]*y="65"[^>]*>15<\/text>/);
    } else {
      assert.match(svg, /<text[^>]*y="65"[^>]*>10<\/text>/);
    }
  }
});

test('countsEachRow counts table-sorting rows from 1 without breaking e1.n49 targetToken rows', { skip }, () => {
  assert.equal(countsEachRow('｜絵《え》の おかしを ｜分《わ》けて ひょうに します。ドーナツは ｜何《なん》こと ｜書《か》きますか？'), true);
  assert.equal(countsEachRow('したの くだものの えを、しゅるいごとに ならべます。みかんは なんこ ならびますか？'), false);
  const q13 = loadQuestion('e2', 'n', 48, 'draft:toc.e2.n48:013');
  const nums = countingNumbers(q13.diagram.rows, countsEachRow(q13.question, q13.diagram.arrangement), q13.diagram.targetToken);
  assert.deepEqual(nums[1], [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const q11 = loadQuestion('e1', 'n', 49, 'draft:toc.e1.n49:011');
  const nums11 = countingNumbers(q11.diagram.rows, countsEachRow(q11.question, q11.diagram.arrangement), q11.diagram.targetToken);
  assert.deepEqual(nums11.flat().filter(n => n > 0), [1, 2, 3, 4, 5]);
});

test('compareDotLayouts removes vertical squashing scale(1 0.75) and staggers labels onto 2 rows (e2.n49:001, 011)', { skip }, () => {
  for (const id of ['draft:toc.e2.n49:001', 'draft:toc.e2.n49:011']) {
    const q = loadQuestion('e2', 'n', 49, id);
    assert.doesNotMatch(q.diagram.svg, /scale\(1 0\.75\)/);
    const labelYs = [...q.diagram.svg.matchAll(/<text[^>]*y="([^"]+)" font-size="11"[^>]*>(あか|あお|きいろ|みどり|いぬ|ねこ|うさぎ|とり)<\/text>/g)]
      .map(m => Number(m[1]));
    assert.equal(labelYs.length, 12);
    // Adjacent categories inside each layout sit on distinct Y lines (staggered by 14px)
    for (let i = 0; i < labelYs.length; i += 4) {
      assert.equal(Math.abs(labelYs[i + 2] - labelYs[i + 3]), 14);
    }
  }
});

test('capacityMeasure splits long rules text onto 2 lines (e2.t18:004, 005)', { skip }, () => {
  for (const id of ['draft:toc.e2.t18:004', 'draft:toc.e2.t18:005']) {
    const q = loadQuestion('e2', 't', 18, id);
    assert.match(q.diagram.svg, />できること：いっぱいに する</);
    assert.match(q.diagram.svg, />からに する・うつす</);
    assert.doesNotMatch(q.diagram.svg, />できること：いっぱいに する・からに する・うつす</);
  }
});

test('table header fractions render vertically ONLY in the 5 dataTableGraph table questions (not fractionVisual)', { skip }, () => {
  for (const id of ['draft:toc.e2.t20:002', 'draft:toc.e2.t20:005', 'draft:toc.e2.t20:006', 'draft:toc.e2.t20:007', 'draft:toc.e2.t20:010']) {
    const q = loadQuestion('e2', 't', 20, id);
    assert.doesNotMatch(q.diagram.svg, />[^<]*\d+\/\d+[^<]*</, `${id} should not keep slanted fraction in table header`);
    assert.doesNotMatch(q.diagram.svg, /text-anchor="[^"]+"[^>]*text-anchor=/);
    assert.equal(q.diagram.height, 104);
  }
  // Unapproved scope expansion: fractionVisual keeps existing notation untouched
  const fv = loadQuestion('e2', 'n', 46, 'draft:toc.e2.n46:002');
  assert.match(fv.diagram.svg, /1\/2/);
});
