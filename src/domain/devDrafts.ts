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

export function devDraftUnit(order: number): string {
  return rowUnits[Math.floor(order / 5)];
}

export function hasDevDraftRound(gradeId: string, kind: string, order: number, enabled = devDraftsEnabled): boolean {
  return enabled && gradeId === 'e1' && ((kind === 'normal' && order < 50) ||
    (kind === 'extra' && order >= 50 && order < 70) || (kind === 'secret' && order >= 70 && order < 75));
}

export function devDraftTitle(gradeId: string, kind: string, order: number, enabled = devDraftsEnabled): string | undefined {
  if (!enabled || gradeId !== 'e1') return undefined;
  return kind === 'normal' ? titles[order] : kind === 'extra' ? trialTitles[order - 50] : undefined;
}

export async function loadDevDraftRound(order: number): Promise<BankQuestion[]> {
  const [road, number] = order < 50 ? ['n', order + 1] : order < 70 ? ['t', order - 49] : ['s', order - 69];
  const response = await fetch(new URL('dev-drafts/e1.' + road + String(number).padStart(2, '0') + '.json', new URL('.', window.location.href)), { cache: 'no-cache' });
  if (!response.ok) throw new Error('下書きの問題を読み込めませんでした。');
  const bank = await response.json() as { questions: BankQuestion[] };
  return devDraftOrder(bank.questions);
}

// Choice questions come first, then number input; each group from easy to hard (stable).
export function devDraftOrder(questions: readonly BankQuestion[]): BankQuestion[] {
  return [...questions].sort((a, b) =>
    Number(a.type !== 'choice') - Number(b.type !== 'choice') || a.difficulty - b.difficulty);
}
