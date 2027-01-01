import { rubyBase } from './ruby.ts';

// Line breaks of question text on narrow screens (owner, 2026-12-31): a formula stays on one line,
// the formula and the question go on separate lines, and 「□は？」 is never cut.

const FORMULA_ONLY = /^[□○●△▲■0-9０-９＋−×÷＝=+\-（）()？? 　]+$/u;
const OPERATOR = /[＋−×÷＝=+]/u;
// A formula, a space, then a sentence of its own. 「2＋6＝8 の しきに…」 goes on as one sentence.
const FORMULA_THEN_SENTENCE = /^([□○●△▲■0-9（）()]+(?:[ 　]*[＋−×÷＝=+\-][ 　]*[□○●△▲■0-9（）()？?]+)+)[ 　]+(?![にのはでとをがや=＝＋−×÷+\-])(.*[ぁ-んァ-ヶ一-龯].*)$/u;

// Two numbers to compare, such as 「6320 □ 5980」, are a formula too.
const COMPARISON = /^[0-9０-９]+[ 　]*[□＜＞<>][ 　]*[0-9０-９]+$/u;
export const isFormulaLine = (line: string) => COMPARISON.test(line) || FORMULA_ONLY.test(line) && OPERATOR.test(line);

export function questionLines(value: string): string[] {
  return value.split('\n').flatMap(line => {
    const found = FORMULA_THEN_SENTENCE.exec(line);
    return found ? [found[1], found[2]] : [line];
  });
}

// Rough width in font sizes: enough to know when a formula has to be set smaller.
export function textEm(text: string): number {
  return [...rubyBase(text)].reduce((sum, letter) => sum + (letter === ' ' ? 0.3 : letter.charCodeAt(0) < 128 ? 0.65 : 1), 0);
}
