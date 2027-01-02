/** A letter used as a name (「あ」, ア, A) is shown in a white square, in sentences too (owner, 2027-01-02).
 * Found on the whole sentence, before it is cut at the readings: the い of ｜赤《あか》い is not a name.
 */
export const LABEL_OPEN = '\ue100', LABEL_CLOSE = '\ue101';

const EDGE = ' 　\\n\\u00a0\\u2060「」（）()、。・：？！＝＜＞＋−－×÷→/';
const GAP = ' 　\\u00a0、';
const LABEL = new RegExp(
  // Hiragana: only when it stands alone, or with its particle and then a gap (「うは、」「いは つくれない」).
  // 「はなの え」 is a picture, not a name.
  `(?<=^|[${EDGE}])(?!(?<=の[ 　\\u00a0])え)[あいうえ](?=$|[${EDGE}])`
  + `|(?<=^|[${EDGE}])[あいう](?=[はがを][${GAP}])`
  // Katakana: one name, or two side by side as in 「アイ」 of a number; not a part of a longer word (アメ).
  + '|(?<![ァ-ヶー])(?:[アイウ]{2}|[ア-カ](?<=[アイウエオカ]))(?![ァ-ヶー])'
  // Capitals, not a part of a unit or a word.
  + '|(?<![A-Za-z])[A-E](?![A-Za-z])', 'g');

const boxed = (name: string) => [...name].map(letter => LABEL_OPEN + letter + LABEL_CLOSE).join('');

export const markLabels = (text: string): string =>
  text.split('$').map((part, at) => at % 2 ? part : part.replace(LABEL, boxed)).join('$');
