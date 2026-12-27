// DEV only (C37): review unapproved grade-one drafts on the real map and screen.
// The flag is set only by a --local-dev export that is given a drafts folder.
import type { BankQuestion } from './questionBank';

export const devDraftsEnabled = process.env.EXPO_PUBLIC_KAZU_DEV_DRAFTS === '1';

// Titles of n1–n50 in the approved grade-one curriculum. Only n1–n40 have drafts so far.
const titles = [
  '1〜5の かず', '6〜10の かず', 'いくつと いくつ', '0と なんばんめ', 'かずくらべと じゅんばん',
  'あわせて いくつ', 'ふえると いくつ', '10までの たしざん', '0の たしざんと しき', 'たしざんの おはなし',
  'のこりは いくつ', 'ちがいは いくつ', '10までの ひきざん', '0の ひきざんと しき', 'ひきざんの おはなし',
  '10と いくつ', '20までの かず', 'おなじ かずずつ わけよう', '20までの くらべかた', '3つの かずの たしひき',
  '10を つくろう', 'たす かずを わける', 'くりあがりの たしざん', 'しきと ずで せつめい', 'たしざんの もんだいづくり',
  '10から ひく', 'ひく かずを わける', 'くりさがりの ひきざん', 'たしざんと ひきざん', 'ひきざんの もんだいづくり',
  '2ずつ・5ずつ・10ずつ かぞえよう', '100までの かず', '100を こえる かず', 'かずの せんと じゅんばん', 'かんたんな 2けたの たしひき',
  'はこ・つつ・たまの かたち', 'かたちの なかまわけ', 'かたちを うつす', 'かたちを つくる・わける', 'うえ・した・まえ・うしろ・みぎ・ひだり',
  'ながさを くらべる', 'かさを くらべる', 'ひろさを くらべる', 'おなじ ものを つかって はかる', 'はかりかたを えらぶ',
  'なんじ', 'なんじはん', 'なんじ なんぷん', 'えや ずで かずを あらわす', 'えや ずから くらべて よみとる'];
// Themes of the twenty trial-road stages (t01–t20), shown on the extra pins (order 50–69).
// The legend pins follow them (order 70–74).
const trialTitles = [
  'おもちゃの おかいもの', 'かずと たしざんの たからさがし', 'たしひきで おつかい', '10の まとまりと おかね', 'とけいの よみかたと いちにち',
  'かたちと かずの まち', 'ながさと かずの くらべっこ', 'えの ずと たしひき', 'ずで かんがえる おはなし', 'おもちゃのしまの そうごうもんだい',
  // t11–t20: short forms of the draft unit names, so they fit under a pin.
  '10の パズル', '3つの かず', 'ちがいの カード', 'わけて くらべる', 'まちがい さがし', 'ひきかた くらべ', 'かずの ひょう', 'いろいたと ぼう', '3つの くらべ', 'とけいと えグラフ'];
// Unit names of each row of five pins, from the approved contents table.
const rowUnits = [
  '10までの数', 'たし算', 'ひき算', '20までの数', 'くりあがり',
  'くりさがり', '大きな数', '形', '量の比較', '時刻とデータ'];

// Grade two, n1–n50. The draft unit names carry their furigana.
const gradeTwoTitles = [
  '100を こえる 数',
  '1000までの 数',
  '10000までの 数',
  '数の線と 大きさくらべ',
  '10や100の まとまり',
  '2けたの たし算',
  'くり上がりの ある ひっ算',
  '3けたの かんたんな たし算',
  'たし算の きまり',
  '図で せつめいする たし算',
  '2けたの ひき｜算《ざん》',
  'くり｜下《さ》がりの ある ひっ｜算《ざん》',
  '3けたの かんたんな ひき｜算《ざん》',
  'たし｜算《ざん》と ひき｜算《ざん》の かんけい',
  '□を つかう ｜図《ず》の もんだい',
  'おなじ ｜数《かず》ずつの まとまり',
  'かけ｜算《ざん》の しき',
  '2の だんと 5の だん',
  '3の だんと 4の だん',
  'かけ｜算《ざん》の ｜図《ず》と きまり',
  '6の だん',
  '7の だん',
  '8の だん',
  '9の だんと 1の だん',
  '九九の きまりと 大きな かけ算',
  'cm と mm',
  'm と 長さの 見当',
  '長さを はかる',
  '長さの たんいを 直す',
  '長さの たし算と ひき算',
  '｜時《じ》こくを ｜読《よ》む',
  '｜分《ふん》と ｜時間《じかん》',
  '｜午前《ごぜん》・｜午後《ごご》と 1｜日《にち》',
  '｜時《じ》こくと ｜時間《じかん》',
  '｜生活《せいかつ》の ｜中《なか》の ｜時間《じかん》',
  'かさの たんい L',
  'かさの たんい dL',
  'かさの たんい mL',
  'かさの たんいを ｜直《なお》す',
  'かさを はかって ｜計算《けいさん》する',
  '｜三角形《さんかくけい》と ｜四角形《しかくけい》',
  '｜直角《ちょっかく》',
  '｜長方形《ちょうほうけい》と ｜正方形《せいほうけい》',
  '｜直角三角形《ちょっかくさんかくけい》',
  'はこの ｜形《かたち》',
  '｜半分《はんぶん》と 1/2',
  '1/3や 1/4',
  '｜分《わ》けて ひょうに する',
  'かんたんな グラフを ｜読《よ》む',
  'ひょうと グラフで くらべる',
];

export function devDraftUnit(order: number): string {
  return rowUnits[Math.floor(order / 5)];
}

export function hasDevDraftRound(gradeId: string, kind: string, order: number, enabled = devDraftsEnabled): boolean {
  if (enabled && gradeId === 'e2') return kind === 'normal' && order < 50;
  return enabled && gradeId === 'e1' && ((kind === 'normal' && order < 50) ||
    (kind === 'extra' && order >= 50 && order < 70) || (kind === 'secret' && order >= 70 && order < 75));
}

export function devDraftTitle(gradeId: string, kind: string, order: number, enabled = devDraftsEnabled): string | undefined {
  if (enabled && gradeId === 'e2') return kind === 'normal' ? gradeTwoTitles[order] : undefined;
  if (!enabled || gradeId !== 'e1') return undefined;
  return kind === 'normal' ? titles[order] : kind === 'extra' ? trialTitles[order - 50] : undefined;
}

export async function loadDevDraftRound(order: number, gradeId = 'e1'): Promise<BankQuestion[]> {
  const [road, number] = order < 50 ? ['n', order + 1] : order < 70 ? ['t', order - 49] : ['s', order - 69];
  const response = await fetch(new URL('dev-drafts/' + gradeId + '.' + road + String(number).padStart(2, '0') + '.json', new URL('.', window.location.href)), { cache: 'no-cache' });
  if (!response.ok) throw new Error('下書きの問題を読み込めませんでした。');
  const bank = await response.json() as { questions: BankQuestion[] };
  return devDraftOrder(bank.questions);
}

// Choice questions come first, then number input; each group from easy to hard (stable).
export function devDraftOrder(questions: readonly BankQuestion[]): BankQuestion[] {
  return [...questions].sort((a, b) =>
    Number(a.type !== 'choice') - Number(b.type !== 'choice') || a.difficulty - b.difficulty);
}
