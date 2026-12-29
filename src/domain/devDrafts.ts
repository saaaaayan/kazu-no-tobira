// Grade-one and grade-two questions from content/drafts (C37). Not reviewed yet; every web build
// shows them (owner's decision, 2026-12-30). The export sets the flag.
import type { BankQuestion } from './questionBank';

export const devDraftsEnabled = process.env.EXPO_PUBLIC_KAZU_DEV_DRAFTS === '1';
export const questionDatabaseEnabled = process.env.EXPO_PUBLIC_KAZU_QUESTION_DB === '1';
// Replaced by the development values when a development build is made.
const backend = 'https://jxitjcfgavemddlbygzx.supabase.co';
const publicKey = 'sb_publishable_RS7TMRvjDnDhUpxlKBJ3sA_-hmDryOT';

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

const gradeTwoTrialTitles = [
  'どうぶつ｜園《えん》の ｜人数《にんずう》と ひっ｜算《さん》',
  'えさの まとまりと ｜九九《くく》',
  '｜時《じ》こくと せわの しごと',
  '｜長《なが》さと ｜形《かたち》の かこいづくり',
  '｜水《みず》の かさと ｜入《い》れものの ｜数《かず》',
  '｜半分《はんぶん》ずつの おやつ',
  'ひょうと ｜九九《くく》で しらべる',
  'お｜金《かね》を つかう ｜買《か》いもの',
  'たす・ひく・かける',
  'どうぶつの ｜森《もり》の 1｜日《にち》',
  '｜数《かず》カードで ｜数《かず》づくり',
  '｜虫《むし》くい ひっ｜算《ざん》',
  '｜図《ず》と □で ぎゃくに ｜考《かんが》える',
  'ぬけた ｜丸《まる》の ならび',
  '｜九九《くく》の ひょうの はっけん',
  'テープの つなぎ｜目《め》',
  'のりものの のりつぎ',
  '｜水《みず》を はかる 2つの ます',
  '｜直角三角形《ちょっかくさんかくけい》と はこの ひみつ',
  '｜半分《はんぶん》と ひょうの きまり',
];

const gradeTwoSecretTitles = [
  '｜九九《くく》の ひょうの かくれた きまり',
  '｜少《すく》ない こうかで ｜同《おな》じ お｜金《かね》',
  '100｜時間《じかん》 たつと',
  'ひょうから きえた ｜数《かず》',
  'くりかえしの ならび',
];

export function devDraftUnit(order: number): string {
  return rowUnits[Math.floor(order / 5)];
}

export function hasDevDraftRound(gradeId: string, kind: string, order: number, enabled = devDraftsEnabled): boolean {
  if (enabled && gradeId === 'e2') return (kind === 'normal' && order < 50) ||
    (kind === 'extra' && order >= 50 && order < 70) || (kind === 'secret' && order >= 70 && order < 75);
  return enabled && gradeId === 'e1' && ((kind === 'normal' && order < 50) ||
    (kind === 'extra' && order >= 50 && order < 70) || (kind === 'secret' && order >= 70 && order < 75));
}

export function devDraftTitle(gradeId: string, kind: string, order: number, enabled = devDraftsEnabled): string | undefined {
  if (enabled && gradeId === 'e2') return kind === 'normal' ? gradeTwoTitles[order]
    : kind === 'extra' ? gradeTwoTrialTitles[order - 50] : gradeTwoSecretTitles[order - 70];
  if (!enabled || gradeId !== 'e1') return undefined;
  return kind === 'normal' ? titles[order] : kind === 'extra' ? trialTitles[order - 50] : undefined;
}

// The development site reads what is published in its question database (C47). The test
// and production builds still carry the drafts as files until their databases are set up.
export async function fetchDevBank(name: string): Promise<{ questions: BankQuestion[] }> {
  const response = questionDatabaseEnabled
    ? await fetch(backend + '/functions/v1/guest-activity?bank=toc.' + name, { headers: { apikey: publicKey }, cache: 'no-store' })
    : await fetch(new URL('dev-drafts/' + name + '.json', new URL('.', window.location.href)), { cache: 'no-cache' });
  if (!response.ok) throw new Error('問題を読み込めませんでした。');
  return response.json() as Promise<{ questions: BankQuestion[] }>;
}

export async function gradeOnServer(question: BankQuestion, answer: string) {
  const response = await fetch(backend + '/functions/v1/guest-activity?grade=1', { method: 'POST',
    headers: { apikey: publicKey, 'Content-Type': 'application/json' }, cache: 'no-store',
    body: JSON.stringify({ question_id: question.id, version: question.screenVersion, answer }) })
    .catch(() => undefined);
  const result = await response?.json().catch(() => undefined);
  if (!response?.ok || !result) throw new Error(result?.error ?? 'こたえを おくれなかったよ。もういちど おしてね。');
  return result as { correct: boolean } & Pick<BankQuestion, 'answer' | 'explanation' | 'steps' | 'mistakes' | 'solutionFigure' | 'clock'>;
}

export async function loadDevDraftRound(order: number, gradeId = 'e1'): Promise<BankQuestion[]> {
  const [road, number] = order < 50 ? ['n', order + 1] : order < 70 ? ['t', order - 49] : ['s', order - 69];
  const bank = await fetchDevBank(gradeId + '.' + road + String(number).padStart(2, '0'));
  // Legend pins play what they hold.
  return pickDevDraftRound(bank.questions, order < 50 ? 10 : order < 70 ? 5 : bank.questions.length);
}

// Order within one round (DD_QUIZ 4.3): easy to hard; inside one difficulty, worded or
// pictured questions before bare calculations, then choice before number input.
export function devDraftOrder(questions: readonly BankQuestion[]): BankQuestion[] {
  return [...questions].sort((a, b) => a.difficulty - b.difficulty ||
    Number(bareCalculation(a)) - Number(bareCalculation(b)) ||
    Number(a.type !== 'choice') - Number(b.type !== 'choice'));
}

function bareCalculation(item: BankQuestion): boolean {
  if (item.diagram) return false;
  const text = (item.question ?? '').replace(/｜([^｜《》]+)《[^《》]+》/g, '$1').replace(/\s/g, '');
  return !text.replace(/(の)?(答え|こたえ)は|を(計算|けいさん)しましょう|は(いくつ|どれ|なん)(ですか)?|いくつですか/g, '')
    .replace(/[0-9０-９\s＋－−×÷+\-*=＝□（）()？?。、]/g, '');
}

// Ten questions a round (five on the trial road), picked at random with at most three
// (two) of one shape; the cap gives way only when the bank cannot fill the round.
export function pickDevDraftRound(questions: readonly BankQuestion[], size: number,
  random: () => number = Math.random): BankQuestion[] {
  const cap = size >= 10 ? 3 : 2;
  const shuffled = [...questions];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const used = new Map<string, number>(), picked: BankQuestion[] = [], over: BankQuestion[] = [];
  for (const item of shuffled) {
    const shape = (item as BankQuestion & { pattern?: string }).pattern;
    const count = shape ? used.get(shape) ?? 0 : 0;
    if (picked.length >= size) break;
    if (shape && count >= cap) { over.push(item); continue; }
    if (shape) used.set(shape, count + 1);
    picked.push(item);
  }
  return devDraftOrder([...picked, ...over.slice(0, size - picked.length)]);
}
