/** Keeps together what must not be cut at the end of a line: an expression around its sign, a time
 * (5時 15分), a number and what counts it, and short tails such as 「だよ。」. Presentation only; the
 * parts between $ signs are typesetting source and are left as they are.
 * (Screen check item 30, all Grade 1 and 2 questions, 2027-01-02.)
 */
const NB = '\u00a0';   // a space that does not break
const WJ = '\u2060';   // joins its two neighbours, and is not seen

function gluePlain(text: string): string {
  return text
    .replace(/[ 　](?=[＝=×÷＋−－→])/g, NB)
    .replace(/([＝=×÷＋−－→])[ 　]/g, '$1' + NB)
    // 「あ ＜ い」: a comparison is not cut at its sign.
    .replace(/[ 　]([＜＞])[ 　]/g, NB + '$1' + NB)
    // 4＋4＝20 written without spaces may still be cut after a sign.
    .replace(/([＝×÷＋−])(?=[0-9０-９（(□])/g, '$1' + WJ)
    .replace(/([＝＋−×÷])(?=[ぁ-んァ-ヶ])/g, '$1' + WJ)
    // え＝8:30, 44−(15＋11＋6)＝12: an equation written without spaces is not cut before its sign either.
    .replace(/(?<=[^ 　\u00a0\u2060])(?=[＝＋−×÷→])/g, WJ)
    // Worded equations such as 「あるき 15 ＋ バス 11 ＋ じてんしゃ 6 ＝ 32人だよ。」 keep each label with its number.
    .replace(/(?<![ぁ-んァ-ヶ一-龯｜《》])((?:[ぁ-んァ-ヶ一-龯｜《》]+(?<![はがをのにでとも、。]))(?:[ 　][ぁ-んァ-ヶ一-龯｜《》]+(?<![はがをのにでとも、。]))?)[ 　](?=[0-9０-９]+[ 　\u00a0\u2060]*[＋−×÷＝=](?:(?:[ 　\u00a0\u2060]*[ぁ-んァ-ヶ一-龯｜《》]+){1,2}[ 　\u00a0\u2060]*[0-9０-９]+|[ 　\u00a0\u2060]*[0-9０-９]+))/g, (m, label) => {
      return /[はがをのにでとも、。]$/.test(label) ? m : label.replace(/[ 　]/g, NB) + NB;
    })
    .replace(/([0-9０-９])[ 　](?=｜(?:目|分|時|人|本|枚|円)《)/g, '$1' + NB)
    // 5時 15分, 5｜時《じ》 □｜分《ふん》
    .replace(/(時(?:《[^》]*》)?)[ 　](?=[0-9０-９□]+｜?分)/g, '$1' + NB)
    // 23 （cm）, 8 × 4 から
    .replace(/([0-9０-９])[ 　](?=[（(](?:cm|mm|mL|dL|m|L)[）)]|から[ 　])/g, '$1' + NB)
    .replace(/([0-9０-９])(?=[（(](?:cm|mm|mL|dL|m|L)[）)])/g, '$1' + WJ)
    .replace(/□[ 　](?=に)/g, '□' + NB)
    // 16 えん, 10まい: the number keeps what counts it.
    .replace(/([0-9０-９])[ 　](?=(?:えん|まい|こ[ にだ。、]|ひき|にん|ほん)(?![ぁ-ん]*ぴつ))/g, '$1' + NB)
    .replace(/([0-9０-９□])(?=(?:えん|まい|こ|ひき|ぴき|びき|にん|ほん|ぼん|ぽん|円|人|本|枚|個|分|秒))/g, '$1' + WJ)
    .replace(/(?<=[ぁ-んァ-ヶ])(?=[(（][0-9０-９]+[)）])/g, WJ)
    .replace(/(?<!》)[ 　](?=だよ[。！]?)/g, NB)
    .replace(/まに[ 　](?=｜?合|あ[いうえ])/g, 'まに' + NB)
    // 「6＋7＝13」だよ。: the ending is not left alone.
    .replace(/」(?=だよ)/g, '」' + WJ)
    // 「40→48→ア」 is read as one run.
    .replace(/[ 　]*→[ 　]*(?=[0-9０-９ア-ン□？])/g, WJ + '→' + WJ)
    // 13cm 10mm is one length; the line may go on before a ＝ that follows it.
    .replace(/(cm)[ 　](?=[0-9０-９]+mm)/g, '$1' + NB)
    .replace(/(mm\u2060?)\u00a0(?=[＝=])/g, '$1 ');
}

export const glue = (value: string): string =>
  value.split('$').map((part, index) => index % 2 ? part : gluePlain(part)).join('$');
