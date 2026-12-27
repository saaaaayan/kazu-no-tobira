// First graders cannot read most kanji yet (owner, 2026-12-28). Screen labels
// that other grades share are rewritten only when a grade-one screen shows them.
const WORDS: readonly (readonly [string, string])[] = [
  ['カリキュラム確認用10問', 'かくにんの 10もん'],
  ['数のひみつを発見', 'かずの ひみつを はっけん'],
  ['ひらめきの天文台', 'ひらめきの てんもんだい'],
  ['小学1年生', 'しょうがく 1ねんせい'],
  ['冒険の道', 'ぼうけんの みち'],
  ['試練の道', 'しれんの みち'],
  ['伝説のトビラ', 'でんせつの トビラ'],
  ['確認テスト', 'かくにんテスト'],
  ['単元・カテゴリ', 'たんげん'],
  ['探究テーマ', 'しらべる テーマ'],
  ['単元', 'たんげん'],
  ['10までの数', '10までの かず'],
  ['20までの数', '20までの かず'],
  ['数と計算', 'かずと けいさん'],
  ['大きな数', 'おおきな かず'],
  ['たし算', 'たしざん'],
  ['ひき算', 'ひきざん'],
  ['下書き', 'したがき'],
  ['冒険', 'ぼうけん'],
  ['試練', 'しれん'],
  ['伝説', 'でんせつ'],
  ['の島', 'の しま'],
  ['準備中', 'じゅんびちゅう'],
  ['未解放', 'まだ とじている'],
  ['まず学ぶ', 'まず まなぶ'],
];

export function gradeOneKana(text: string): string {
  return WORDS.reduce((result, [from, to]) => result.replaceAll(from, to), text);
}
