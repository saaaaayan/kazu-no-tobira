/** The thing a story counts, so that its picture shows that thing and not a mere dot (owner, 2027-01-02). */
const THINGS: readonly (readonly [RegExp, string])[] = [
  [/いちご/, '🍓'], [/りんご/, '🍎'], [/みかん/, '🍊'], [/ぶどう/, '🍇'], [/バナナ/, '🍌'], [/さくらんぼ/, '🍒'],
  [/クッキー/, '🍪'], [/ドーナツ/, '🍩'], [/あめ(?![がのに]ふ)/, '🍬'], [/ケーキ/, '🍰'], [/たまご/, '🥚'], [/おにぎり/, '🍙'],
  [/くま/, '🐻'], [/うさぎ/, '🐰'], [/あひる/, '🦆'], [/ねこ/, '🐱'], [/いぬ/, '🐶'], [/ひよこ/, '🐤'], [/かえる/, '🐸'],
  [/さかな/, '🐟'], [/きんぎょ/, '🐠'], [/かめ/, '🐢'], [/ちょう/, '🦋'], [/とり(?![だまにくかいの])/, '🐦'], [/すずめ/, '🐦'], [/はと(?![ん])/, '🕊️'],
  [/えんぴつ/, '✏️'], [/クレヨン/, '🖍️'], [/シール/, '🌟'], [/ふうせん/, '🎈'], [/ボール/, '⚽'], [/ほん(?=[がをは])/, '📘'],
  [/はな(?=[がをはの])/, '🌸'], [/どんぐり/, '🌰'], [/かいがら|かい(?=が|を|は)/, '🐚'], [/ほし/, '⭐'], [/くるま|じどうしゃ|ミニカー/, '🚗'],
  [/でんしゃ/, '🚃'], [/バス/, '🚌'], [/ひこうき/, '✈️'], [/ロケット/, '🚀'],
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
