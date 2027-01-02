import { rubyBase } from './ruby.ts';

// Line breaks of question text on narrow screens (owner, 2026-12-31): a formula stays on one line,
// the formula and the question go on separate lines, and 「□は？」 is never cut.

const FORMULA_ONLY = /^[□○●△▲■0-9０-９＋−×÷＝=+\-（）()？? 　]+$/u;
const OPERATOR = /[＋−×÷＝=+]/u;
// A formula, a space, then a sentence of its own. 「2＋6＝8 の しきに…」 goes on as one sentence.
const FORMULA_THEN_SENTENCE = /^([□○●△▲■0-9（）()]+(?:[ 　]*[＋−×÷＝=+\-][ 　]*[□○●△▲■0-9（）()？?]+)+)[ 　]+(?![にのはでとをがや=＝＋−×÷+\-]|から|だよ|(?:えん(?!ぴつ)|ひき|ぴき|びき|まい|ほん|ぽん|ぼん|にん|円|人|本|枚|個|cm|mm|mL|dL|(?:こ|わ)(?=[ 　。、だに])))(.*[ぁ-んァ-ヶ一-龯].*)$/u;

// Two numbers to compare, such as 「6320 □ 5980」, are a formula too.
const COMPARISON = /^[0-9０-９]+[ 　]*[□＜＞<>][ 　]*[0-9０-９]+$/u;
export const isFormulaLine = (line: string) => COMPARISON.test(line) || FORMULA_ONLY.test(line) && OPERATOR.test(line);

// An expression anywhere in a text: 「7 × 6」「2 × □ ＝ 14」「3cm＋4cm」「□ ＞ 5」, or LaTeX between $.
// 「あ＋い」「7ア − 28 ＝ イ5」: a kana standing for a number, on its own.
const OPERAND = String.raw`(?:[（(]*(?:(?<![ぁ-ゖァ-ヺ])(?:[0-9０-９]*[あいうアイウ])+[0-9０-９]*(?![ぁ-ゖァ-ヺ])|(?<=[＋−×÷＝=+\\-][ 　]*)(?:[0-9０-９]*[あいうアイウ])+[0-9０-９]*(?=[はのをとにがでも])|[0-9０-９]+(?:[.．/][0-9０-９]+)?(?:cm|mm|km|mL|dL|kg|m|L|g|円|こ|本|人|まい|時|分|秒)?|[□○△●▲■？])[）)]*)`;
const EXPRESSION = String.raw`(?:\$[^$]+\$|${OPERAND}(?:[ 　]*[＋−×÷＝=+\-＜＞<>□△](?:[ 　]*${OPERAND})?)+|[0-9０-９]+/[0-9０-９]+)`;
const WHOLE = new RegExp(`^[ 　]*${EXPRESSION}[ 　]*$`, 'u');
// 「2 × □ ＝ 14。□に…」: the formula ends its own sentence, so it goes on a line of its own.
const FORMULA_STOP = new RegExp(`^(${EXPRESSION})。[ 　]*(.*[ぁ-んァ-ヶ一-龯].*)$`, 'u');

// A line that is nothing but an expression.
export const isLeadLine = (line: string) => isFormulaLine(line) || WHOLE.test(line);

export function formulaSegments(value: string): { text: string; formula: boolean }[] {
  return value.split(new RegExp(`(${EXPRESSION})`, 'u'))
    .map((text, index) => ({ text, formula: index % 2 === 1 })).filter(part => part.text);
}
export const hasFormula = (value: string) => formulaSegments(value).some(part => part.formula);

// 「●＋▲＝10　●−▲＝4　● は？」: equations set side by side are each a line, of one size, and what follows
// them is a line of its own (owner, 2027-01-01).
function equationLines(line: string): string[] | undefined {
  // 「（4×11、5×11）」 is one bracket: it is not taken apart.
  const parts = line.split(/(?:[、。]|　+)(?![^（(）)]*[）)])/).filter(part => part.trim()).map(part => part.trim());
  let count = 0;
  while (count < parts.length && isLeadLine(parts[count]) && /[＝=]/.test(parts[count])) count++;
  if (count < 2) return undefined;
  return [...parts.slice(0, count), ...(count < parts.length ? [parts.slice(count).join('　')] : [])];
}

export function questionLines(value: string): string[] {
  return value.split('\n').flatMap(line => {
    const equations = equationLines(line);
    if (equations) return equations;
    const found = FORMULA_STOP.exec(line) ?? FORMULA_THEN_SENTENCE.exec(line);
    return found ? [found[1], found[2]] : [line];
  });
}

// Rough width in font sizes: enough to know when a formula has to be set smaller.
export function textEm(text: string): number {
  return [...rubyBase(text)].reduce((sum, letter) => sum + (letter === '\u2060' ? 0 : letter === ' ' || letter === '\u00a0' ? 0.3 : letter.charCodeAt(0) < 128 ? 0.65 : 1), 0);
}
