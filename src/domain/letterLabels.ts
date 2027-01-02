/** A letter used as a name (「あ」, ア, A) is shown in a white square, in sentences too (owner, 2027-01-02).
 * Found on the whole sentence, before it is cut at the readings: the い of ｜赤《あか》い is not a name.
 */
export const LABEL_OPEN = '\ue100', LABEL_CLOSE = '\ue101';

const EDGE = ' 　\\n\\u00a0\\u2060「」（）()、。・：？！＝＜＞→/';
const LABEL = new RegExp(
  // Hiragana: only when it stands alone, or 「あは 4」「あが 4」 of the two questions written so.
  `(?<=^|[${EDGE}])(?:[あいうえ](?=$|[${EDGE}])|[あいう](?=[はが][ 　\\u00a0](?:[0-9]|くろ)))`
  // Katakana and capitals: not a part of a longer word (アメ, cm).
  + '|(?<![ァ-ヶー])[ア-カ](?<=[アイウエオカ])(?![ァ-ヶー])'
  + '|(?<![A-Za-z])[A-E](?![A-Za-z])', 'g');

export const markLabels = (text: string): string =>
  text.split('$').map((part, at) => at % 2 ? part : part.replace(LABEL, LABEL_OPEN + '$&' + LABEL_CLOSE)).join('$');
