/** The thing a story counts, so that its picture shows that thing and not a mere dot (owner, 2027-01-02). */
const THINGS: readonly (readonly [RegExp, string])[] = [
  [/いちご/, '🍓'], [/りんご/, '🍎'], [/みかん/, '🍊'], [/ぶどう/, '🍇'], [/バナナ/, '🍌'], [/さくらんぼ/, '🍒'],
  [/クッキー/, '🍪'], [/ドーナツ/, '🍩'], [/あめ(?![がのに]ふ)/, '🍬'], [/ケーキ/, '🍰'], [/たまご/, '🥚'], [/おにぎり/, '🍙'],
  [/くま/, '🐻'], [/うさぎ/, '🐰'], [/あひる/, '🦆'], [/ねこ/, '🐱'], [/いぬ/, '🐶'], [/ひよこ/, '🐤'], [/かえる/, '🐸'],
  [/さかな/, '🐟'], [/きんぎょ/, '🐠'], [/(?<!たし)かめ(?=[がをはのも]|が)/, '🐢'], [/ちょうちょ/, '🦋'], [/ことり|(?<![ひや一])とり(?=[がはの])/, '🐦'], [/すずめ/, '🐦'], [/はと(?![ん])/, '🕊️'],
  [/えんぴつ/, '✏️'], [/クレヨン/, '🖍️'], [/シール/, '🌟'], [/ふうせん/, '🎈'], [/ボール/, '⚽'], [/えほん/, '📘'],
  [/はな(?=[がをはの])/, '🌸'], [/どんぐり/, '🌰'], [/かいがら/, '🐚'], [/ほし(?!い)/, '⭐'], [/くるま|じどうしゃ|ミニカー/, '🚗'],
  [/でんしゃ/, '🚃'], [/こども|[0-9０-９]にん/, '🧒'], [/おかし/, '🍪'], [/ひこうき/, '✈️'], [/ロケット/, '🚀'],
];

/** The picture of the first such thing the words name, or undefined. */
export function storyThing(words: string): string | undefined {
  let found: { at: number; picture: string } | undefined;
  for (const [name, picture] of THINGS) {
    const at = words.search(name);
    if (at >= 0 && (!found || at < found.at)) found = { at, picture };
  }
  return found?.picture;
}
