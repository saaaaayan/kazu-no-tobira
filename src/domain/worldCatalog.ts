import { devDraftsEnabled, devDraftTitle } from './devDrafts.ts';
import { preparing, roundSize } from './serverStages.ts';
import { gradeCurricula, type GradeCurriculum } from './curriculumStages.ts';
import { gradeIds, plannedIslandIds, type GradeId, type IslandId } from './curriculum.ts';
export type { IslandId } from './curriculum.ts';

export type StageKind = 'normal' | 'extra' | 'secret';
export function isPlannedIsland(id: IslandId): boolean {
  return plannedIslandIds.some(island => island === id);
}

export function hasGeneratedWorldQuestions(id: IslandId): id is GradeId {
  return gradeIds.some(grade => grade === id);
}
export type StageId780 = `${IslandId}.${string}`;

export interface StudyUnit {
  code: string;
  title: string;
  family: string;
}

export interface WorldGrade {
  id: IslandId;
  title: string;
  island: string;
  theme: string;
  units: readonly StudyUnit[];
  stages: readonly WorldStage[];
}

export interface WorldStage {
  id: StageId780;
  gradeId: IslandId;
  kind: StageKind;
  order: number;
  unitIndex: number;
  /** Set on stages that come from an approved curriculum. */
  curriculum?: boolean;
  goal?: string;
  /** The trial-play sample: never recorded as progress. */
  sampleOnly?: boolean;
  part: number;
  title: string;
  subtitle: string;
  family: string;
  questions: number;
}

const makeUnits = (raw: string): StudyUnit[] => raw.trim().split('\n')
  .map(line => {
    const [code, title, family] = line.split('|');
    if (!code || !title || !family) throw new Error('Invalid curriculum unit: ' + line);
    return { code, title, family };
  });

export const gradeDefinitions: readonly { id: GradeId; title: string; island: string; theme: string; units: readonly StudyUnit[] }[] = [
  {
    id: 'e1', title: '小学1年生', island: 'おもちゃの島', theme: 'おもちゃと いっしょに かずを たんけん',
    units: makeUnits(`
number-order|10までの かず|count
add-small|9までの たしざん|addition
sub-small|9までの ひきざん|subtraction
make-ten|10を つくろう|addition
count-twenty|20までの かず|count
cross-ten|くりあがりの たしざん|addition
borrow-ten|くりさがりの ひきざん|subtraction
count-hundred|100までの かず|place
shapes1|かたちと おおきさ|shape
clock1|とけいと おはなし|time`),
  },
  {
    id: 'e2', title: '小学2年生', island: 'どうぶつの島', theme: 'どうぶつたちと もりを たんけん',
    units: makeUnits(`
numbers1000|1000までの かず|place
addition2|2けたの たしざん|addition
subtraction2|2けたの ひきざん|subtraction
multiplication2|かけざん 九九|multiplication
mult-story|かけざんの おはなし|multiplication
clock2|時こくと 時間|time
length2|長さを はかろう|unit
capacity2|かさを はかろう|unit
shapes2|三角形と 四角形|shape
fraction2|分数と ひょう・グラフ|fraction`),
  },
  {
    id: 'e3', title: '小学3年生', island: 'おかしの島', theme: 'おかしの まちで 数の ひみつを さがそう',
    units: makeUnits(`
numbers10000|一万までの 数|place
addition3|3けたの たし算|addition
subtraction3|3けたの ひき算|subtraction
multiplication3|2けたの かけ算|multiplication
division3|わり算と あまり|division
decimal3|小数の はじめ|decimal
fraction3|分数の はじめ|fraction
measure3|重さ・長さ・時間|unit
circle3|円と 球|geometry
data3|表と 棒グラフ|data`),
  },
  {
    id: 'e4', title: '小学4年生', island: '恐竜の島', theme: 'きょうりゅうの あしあとを たどろう',
    units: makeUnits(`
large4|大きな数と しくみ|place
expressions4|計算の きまり|operation
division4|2けたで わる計算|division
decimal4|小数の たし算・ひき算|decimal
fraction4|同じ分母の 分数|fraction
area4|面積を もとめよう|area
angle4|角度と 分度器|angle
solid4|立方体と 直方体|geometry
chart4|折れ線グラフ|data
patterns4|変わり方を しらべよう|pattern`),
  },
  {
    id: 'e5', title: '小学5年生', island: '機械の島', theme: 'はぐるまと きかいの しくみを みつけよう',
    units: makeUnits(`
decimalmult5|小数の かけ算・わり算|decimal
fractionadd5|異なる分母の 分数|fraction
integers5|倍数・約数と 偶数奇数|divisor
percent5|割合と 百分率|percent
proportion5|比例の 考え|ratio
area5|三角形・平行四辺形の 面積|area
volume5|直方体と 体積|volume
average5|平均と 単位量|average
circle5|円周と 円周率|circle
congruence5|合同な図形と 多角形|geometry`),
  },
  {
    id: 'e6', title: '小学6年生', island: '古代の島', theme: 'いせきと しんでんの なぞを とこう',
    units: makeUnits(`
fractionmult6|分数の かけ算・わり算|fraction
letters6|文字を 使った 式|equation
ratio6|比と 比の値|ratio
functions6|比例と 反比例|function
scale6|拡大図と 縮図|geometry
symmetry6|線対称と 点対称|shape
circlearea6|円の 面積|circle
prism6|角柱と 円柱の 体積|volume
data6|データと 度数分布|data
speed6|速さと まとめ|speed`),
  },
  {
    id: 'j1', title: '中学1年生', island: '迷宮の島', theme: '迷宮を進んで 数学の謎を解く',
    units: makeUnits(`
signed1|正の数・負の数|signed
expressions1|文字式の 計算|expression
equation1|一次方程式|equation
ratiofunction1|比例・反比例|function
coordinates1|座標と グラフ|function
plane1|平面図形と 作図|geometry
space1|空間図形と 体積|volume
dataj1|資料の 整理と 代表値|data
primej1|素数・約数・倍数|divisor
wordj1|方程式の 利用|equation`),
  },
  {
    id: 'j2', title: '中学2年生', island: '鏡の島', theme: '鏡と対称の世界で 関係を見つける',
    units: makeUnits(`
polynomial2|式の 計算|expression
systems2|連立方程式|system
linearfunction2|一次関数|function
triangle2|三角形の 合同|proof
quadrilateral2|平行四辺形の 性質|geometry
probability2|確率|probability
boxplot2|箱ひげ図と 四分位数|data
angles2|多角形と 角|angle
proof2|図形の 証明|proof
wordj2|連立方程式の 利用|system`),
  },
  {
    id: 'j3', title: '中学3年生', island: '光と影の島', theme: '光と影がつくる 不思議な図形を探る',
    units: makeUnits(`
factor3|展開と 因数分解|factor
radical3|平方根|radical
quadratic3|二次方程式|quadratic
parabola3|二次関数|quadraticFunction
similar3|相似な図形|geometry
circleangle3|円周角の 定理|angle
pythagoras3|三平方の 定理|pythagoras
sampling3|標本調査|data
proof3|数と 図形の 論証|proof
reviewj3|中学数学の 総合|mixed`),
  },
  {
    id: 'h1', title: '高校1年生', island: '星座の島', theme: '星を結んで 数学の法則を見つける',
    units: makeUnits(`
algebra1|数と式・展開と因数分解|factor
logic1|集合と 命題|logic
quadraticfunction1|二次関数の グラフ|quadraticFunction
inequality1|二次不等式|inequality
trig1|三角比と 図形|trig
data1|データ分析|data
counting1|場合の数|combinatorics
probabilityh1|確率と 期待値|probability
integers1|整数の 性質|divisor
geometryh1|図形の 性質|geometry`),
  },
  {
    id: 'h2', title: '高校2年生', island: '大自然の島', theme: '山や川の変化を 数学で読み解く',
    units: makeUnits(`
polynomialh2|式と 証明|expression
complexEq2|複素数と 方程式|complex
circleline2|図形と 方程式|coordinateGeometry
trigfunction2|三角関数|trig
expLog2|指数関数・対数関数|exponential
derivative2|微分法|calculus
integral2|積分法|integral
sequence2|数列と 漸化式|sequence
stats2|統計的な 推測|probability
vector2|平面ベクトル|vector`),
  },
  {
    id: 'h3', title: '高校3年生', island: 'アカデミーの島', theme: '学問の殿堂で 数学を深める',
    units: makeUnits(`
limitseq3|数列の 極限|limit
limitfunction3|関数の 極限と 連続|limit
derivative3|いろいろな 微分|calculus
derivativeUse3|導関数と グラフ|calculus
integral3|いろいろな 積分|integral
integralUse3|面積・体積と 積分|integral
complexplane3|複素数平面|complex
curves3|平面上の 曲線|coordinateGeometry
spacevector3|空間ベクトル|vector
discovery3|発展問題と 数学の 探究|mixed`),
  },
] as const;

const trailNames = ['はじめの一歩', 'れんしゅうの道', 'ひらめきの門', 'チャレンジの丘', 'マスターの宝箱'];
const secretNames = [
  '数のひみつを発見', '不思議な規則の旅', '数学の魔法を解こう',
  'ひらめきの天文台', '無限のトビラ',
];
// Grade-one legend titles approved for the DEV drafts (C27, 2026-12-27).
const devGradeOneSecretNames: Record<number, string> = {
  1: '□に はいる かず', 2: '●と▲の ひみつ', 4: 'ぼう1ぽんの なぞ',
};

/** Stage counts of an island: the three roads can differ between grades. */
export function stageCounts(grade: Pick<WorldGrade, 'stages'>) {
  const count = (kind: StageKind) => grade.stages.filter(stage => stage.kind === kind).length;
  const normal = count('normal'), extra = count('extra'), secret = count('secret');
  return { normal, extra, secret, main: normal + extra };
}

// Grades with an approved curriculum. Stage IDs keep the n/x/s form; the units
// keep the original codes for the first ten so lesson IDs do not change.
function curriculumStages(def: Omit<WorldGrade, 'stages'>, plan: GradeCurriculum): WorldStage[] {
  const stages: WorldStage[] = [];
  const roads = [['normal', 'n', '', plan.normal], ['extra', 'x', 'EX・', plan.trial], ['secret', 's', 'ひみつ・', plan.legend]] as const;
  for (const [kind, letter, prefix, rows] of roads) rows.forEach(([unit, title, goal], index) => {
    const found = plan.units.indexOf(unit);
    const unitIndex = found >= 0 ? found : Math.floor(index * plan.units.length / rows.length);
    const label = found >= 0 ? unit : stageRoadNames[kind];
    stages.push({
      id: `${def.id}.${letter}${String(index + 1).padStart(2, '0')}`, gradeId: def.id,
      kind, order: stages.length, unitIndex, part: kind === 'normal' ? index % 5 : kind === 'extra' ? 5 : 6,
      title: prefix + title, subtitle: label, goal, curriculum: true,
      family: def.units[unitIndex % def.units.length].family, questions: 10,
    });
  });
  return stages;
}
const stageRoadNames = { normal: '冒険の道', extra: '試練の道', secret: '伝説' } as const;

function createStages(def: Omit<WorldGrade, 'stages'>): WorldStage[] {
  const stages: WorldStage[] = [];
  const sage = def.id === 'sage';
  // Preschool rounds are five questions and one for a legend (SR-G02).
  const questions = (kind: StageKind) => def.id === 'preschool' ? roundSize('preschool', kind === 'secret' ? 's' : 'n') : 10;
  for (let unitIndex = 0; unitIndex < 10; unitIndex++) {
    const unit = def.units[unitIndex];
    for (let part = 0; part < 5; part++) {
      const order = unitIndex * 5 + part;
      const legacy = def.id === 'e1' && order < 3
        ? (['e1.forest', 'e1.bridge', 'e1.tower'] as const)[order]
        : undefined;
      const legacyInfo = def.id === 'e1' && order < 3
        ? [{ title: 'はじまりの森', family: 'addition', subtitle: '9までの たしざん' },
           { title: '月あかりの橋', family: 'addition', subtitle: '10を つくる たしざん' },
           { title: '星の塔', family: 'addition', subtitle: '10を こえる たしざん' }][order]
        : undefined;
      stages.push({
        id: legacy ?? `${def.id}.n${String(order + 1).padStart(2, '0')}`,
        gradeId: def.id, kind: 'normal', order,
        unitIndex: legacyInfo ? [1, 3, 5][order] : unitIndex, part,
        title: legacyInfo?.title ?? (sage
          ? order === 49 ? '総合最終試験' : part === 4 ? '確認テスト ' + (unitIndex + 1) : '総合演習 ' + (order + 1)
          : `${unit.title}・${trailNames[part]}`),
        subtitle: legacyInfo?.subtitle ?? unit.title,
        family: legacyInfo?.family ?? unit.family, questions: questions('normal'),
      });
    }
  }
  // DEV drafts (C37): the grade-one trial road has twenty stages there.
  // Preschool has the twenty trial doors of the requirements (SR-G01, C64).
  const trialCount = def.id === 'preschool' || ((def.id === 'e1' || def.id === 'e2') && devDraftsEnabled) ? 20 : 10;
  for (let i = 0; i < trialCount; i++) {
    const unit = def.units[i % 10];
    stages.push({
      id: `${def.id}.x${String(i + 1).padStart(2, '0')}`, gradeId: def.id,
      kind: 'extra', order: 50 + i, unitIndex: i % 10, part: 5,
      title: sage ? `EX・分野融合 ${i + 1}` : preparing(def.id, 't', i + 1) ? 'EX・じゅんびちゅう' : `EX・${unit.title}`,
      subtitle: 'おうよう もんだい', family: unit.family, questions: questions('extra'),
    });
  }
  for (let i = 0; i < 5; i++) {
    stages.push({
      id: `${def.id}.s${String(i + 1).padStart(2, '0')}`, gradeId: def.id,
      kind: 'secret', order: 50 + trialCount + i, unitIndex: i, part: 6,
      title: `ひみつ・${(def.id === 'e1' && devDraftsEnabled && devGradeOneSecretNames[i]) || secretNames[i]}`, subtitle: '数の ふしぎを たんけん',
      family: sage ? 'sageMixed' : 'discovery', questions: questions('secret'),
    });
  }
  // DEV drafts (C37): grade two shows the draft stage names.
  if (def.id === 'e2' && devDraftsEnabled) return stages.map(stage => {
    const title = devDraftTitle(stage.gradeId, stage.kind, stage.order);
    return title ? { ...stage, title: stage.kind === 'secret' ? `ひみつ・${title}` : title, subtitle: title } : stage;
  });
  if (def.id !== 'e1') return stages;
  // These are the original positions, not new stage IDs. Keep the original banks and saves.
  const countStages = [
    { ...stages[3], title: '10までの かず・かずの みち' },
    { ...stages[4], title: '10までの かず・ならびの たんけん' },
  ];
  const route = [...countStages, stages[0], ...stages.slice(5, 15),
    stages[1], ...stages.slice(15, 25), stages[2], ...stages.slice(25)];
  return route.map((stage, order) => ({ ...stage, order }));
}

export const worldGrades: readonly WorldGrade[] = gradeDefinitions.map(def => {
  const plan = gradeCurricula[def.id];
  if (!plan) return { ...def, stages: createStages(def) };
  const units = plan.units.map((title, index) => ({
    code: def.units[index]?.code ?? `${def.id}-unit${index + 1}`,
    title, family: def.units[index % def.units.length].family,
  }));
  return { ...def, units, stages: curriculumStages(def, plan) };
});

const sageDefinition: Omit<WorldGrade, 'stages'> = {
  id: 'sage',
  title: '理系大学入試',
  island: '魔法使いの島',
  theme: '魔導書と魔法の塔で 分野横断の難問に挑む',
  units: Array.from({length:10}, (_, i) => ({ code: 'sage-mixed-' + (i+1), title: '総合演習', family: 'sageMixed' })),
};

export const sageIsland: WorldGrade = { ...sageDefinition, stages: createStages(sageDefinition) };
const preschool: Omit<WorldGrade, 'stages'> = {
  id: 'preschool', title: '就学前', island: 'ぬいぐるみの島',
  theme: 'みて、さわって、かずと かたちを みつけよう',
  units: makeUnits(`
objects|ものを かぞえる|count
matching|かずと すうじ|count
tracing|すうじの なぞりがき|tracing
number-order|かずの ならび|count
comparison|おおい・すくない|comparison
sorting|なかまわけ|sorting
shapes|かたちと おおきさ|shape
patterns|つぎは なにかな|pattern
position|うえ・した・となり|position
play|あわせる・わける・くらべる|mixed`),
};

const champion: Omit<WorldGrade, 'stages'> = {
  id: 'champion', title: '最難関入試・数学競技', island: '王国',
  theme: '城と王冠が示す 最難関への挑戦',
  units: makeUnits(`
integer|整数と合同式|numberTheory
diophantine|整数方程式|numberTheory
inequality|不等式と等号条件|inequality
extremal|極値原理|proof
invariant|不変量と単調量|proof
counting|数え上げと二重計数|combinatorics
pigeonhole|鳩の巣原理|combinatorics
geometry|平面幾何と補助線|geometry
sequences|数列と帰納法|sequences
counterexample|反例と構成|proof`),
};

const cosmos: Omit<WorldGrade, 'stages'> = {
  id: 'cosmos', title: '大学数学・探究', island: '宇宙の島',
  theme: '惑星と軌道をたどり 未知の数学を探究する',
  units: makeUnits(`
logic|集合・写像・論理|proof
number-theory|整数論|numberTheory
linear-algebra|線形空間と行列|linearAlgebra
eigenvalues|固有値と対角化|linearAlgebra
analysis|極限と連続性|analysis
series|級数と収束|sequences
probability|確率とランダムウォーク|probability
differential-equations|微分方程式|calculus
geometry|距離と幾何|geometry
exploration|数学的探究|proof`),
};

const addStages = (definition: Omit<WorldGrade, 'stages'>): WorldGrade => ({
  ...definition, stages: createStages(definition),
});
export const worldIslands: readonly WorldGrade[] = [
  addStages(preschool), ...worldGrades, sageIsland, addStages(champion), addStages(cosmos),
];
export const allWorldStages: readonly WorldStage[] = worldIslands.flatMap(island => island.stages);

export const worldStages: readonly WorldStage[] = worldGrades.flatMap(grade => grade.stages);
/** The original 65-stage layout of every island. The trial-play samples and the
 * practice question generator were written against it. */
export const templateIslands: readonly WorldGrade[] = worldIslands.map(island => gradeCurricula[island.id]
  ? { ...island, ...gradeDefinitions.find(def => def.id === island.id)!,
      stages: createStages(gradeDefinitions.find(def => def.id === island.id)!) }
  : island);
export const templateGrades: readonly WorldGrade[] = templateIslands.filter(island => worldGrades.some(grade => grade.id === island.id));
export const templateStages: readonly WorldStage[] = templateIslands.flatMap(island => island.stages);
export const templateStageById: ReadonlyMap<string, WorldStage> = new Map(templateStages.map(stage => [stage.id, stage]));
export const worldStageById: ReadonlyMap<string, WorldStage> = new Map(worldStages.map(stage => [stage.id, stage]));
export const allWorldStagesById: ReadonlyMap<string, WorldStage> = new Map(allWorldStages.map(stage => [stage.id, stage]));

export function stageClearThreshold(stage: WorldStage): number {
  return Math.ceil(stage.questions * 0.8);
}
