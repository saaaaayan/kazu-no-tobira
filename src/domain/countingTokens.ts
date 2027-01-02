/**
 * 数える対象の絵と幼児向けの呼び名。
 * 文字でなく絵文字を使う場合も、問題文は読めるようにひらがなにする。
 * ここの公開試作版用図柄は教材としての承認済み問題とは別。
 */
// Emoji cannot be recolored, so a row named by a color (「あかい はな」) is drawn
// with a plain mark in that color. Other tokens keep their picture: a row such as
// 「あかの はこ」 full of apples names the box, not the apples.
const LABEL_COLORS: readonly (readonly [string, string])[] = [
  ['あか','#d6333f'], ['あお','#2563c9'], ['きいろ','#d19a00'], ['みどり','#2f8f4e'],
];
const TINTABLE: Readonly<Record<string,string>> = { flower:'✿', star:'★', square:'■', candy:'●', heart:'♥' };
// The web build has made icons for these in four colors (T20270102-K40-07: 161-176). They sit on private-use
// characters that scripts/fixed-icon-font.mjs maps to the pictures; the order is the same there.
const ICON_TOKENS: readonly string[] = ['candy', 'flower', 'star', 'heart'];
export function tintedCountingMark(label: string | undefined, token: string) {
  const glyph = TINTABLE[token];
  const at = LABEL_COLORS.findIndex(([word]) => label?.startsWith(word));
  if (!glyph || at < 0) return undefined;
  const kind = ICON_TOKENS.indexOf(token);
  // 161-168: candy and flower in four colors each; 169: red star; 170-172: the other stars; 173-176: hearts.
  const icon = kind < 0 ? undefined : String.fromCodePoint(0xe000 + kind * 4 + at);
  return { glyph, color: LABEL_COLORS[at]![1], icon };
}

export const countingTokenArt = {
  dot: ['●','まる'],
  triangle: ['▲','さんかく'],
  square: ['■','しかく'],
  bear: ['🧸','くま'],
  star: ['⭐','ほし'],
  heart: ['❤️','ハート'],
  cat: ['🐱','ねこ'],
  dog: ['🐶','いぬ'],
  rabbit: ['🐰','うさぎ'],
  chick: ['🐤','ひよこ'],
  frog: ['🐸','かえる'],
  fish: ['🐟','さかな'],
  turtle: ['🐢','かめ'],
  butterfly: ['🦋','ちょうちょ'],
  ladybug: ['🐞','てんとうむし'],
  bird: ['🐦','とり'],
  flower: ['🌸','はな'],
  clover: ['🍀','クローバー'],
  apple: ['🍎','りんご'],
  strawberry: ['🍓','いちご'],
  banana: ['🍌','バナナ'],
  grape: ['🍇','ぶどう'],
  cherry: ['🍒','さくらんぼ'],
  orange: ['🍊','みかん'],
  cookie: ['🍪','クッキー'],
  donut: ['🍩','ドーナツ'],
  candy: ['🍬','あめ'],
  car: ['🚗','くるま'],
  train: ['🚂','きしゃ'],
  plane: ['✈️','ひこうき'],
  rocket: ['🚀','ロケット'],
  balloon: ['🎈','ふうせん'],
  gift: ['🎁','おくりもの'],
  moon: ['🌙','つき'],
  marked: ['✓','しるしのついた まる'],
  empty: ['🍽️','なにも のっていない おさら'],
} as const;

export type CountingToken = keyof typeof countingTokenArt;

/** 第1ステージで使う34種類の具体物・記号。 */
export const preschoolCountingTokens = [
  'bear','dot','triangle','square','star','heart',
  'cat','dog','rabbit','chick','frog','fish','turtle','butterfly','ladybug','bird',
  'flower','clover','apple','strawberry','banana','grape','cherry','orange',
  'cookie','donut','candy','car','train','plane','rocket','balloon','gift','moon',
] as const satisfies readonly CountingToken[];
