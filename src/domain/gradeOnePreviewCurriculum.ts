import type {WorldStage} from './worldCatalog.ts';

/** Public grade-one prototype sequence, ordered from concrete counting to
 * the four domains of the elementary mathematics curriculum.
 * This is a preview only. It does not approve or rewrite existing bank data.
 */
import { devDraftTitle, devDraftUnit } from './devDrafts.ts';
const units=[
  {title:'かずと すうじ',domain:'数と計算',stages:[
    ['1〜5を かぞえよう','ものを ひとつずつ かぞえる'],
    ['6〜10の かず','10こまでの ものを かぞえる'],
    ['いくつと いくつ','かずを ふたつに わける'],
    ['かずの じゅんばん','まえ・あと・あいだの かずを さがす'],
    ['10までの かず まとめ','10までの かずを みくらべる']]},
  {title:'たしざん',domain:'数と計算',stages:[
    ['あわせて いくつ','ふたつの かずを あわせる'],
    ['ふえると いくつ','ふえた あとの かずを しらべる'],
    ['9までの たしざん','9までの しきを とく'],
    ['たしざんの くふう','じゅんばんを かえても ためす'],
    ['たしざん まとめ','え・しき・おはなしを つなげる']]},
  {title:'ひきざん',domain:'数と計算',stages:[
    ['のこりは いくつ','へった あとの かずを しらべる'],
    ['9までの ひきざん','9までの ひきざんを とく'],
    ['0に なる ひきざん','ぜんぶ とると 0に なる'],
    ['たしざんと ひきざん','たしたり ひいたり して たしかめる'],
    ['ひきざん まとめ','え・しき・おはなしを つなげる']]},
  {title:'10の まとまり',domain:'数と計算',stages:[
    ['10は いくつと いくつ','10を ふたつに わける'],
    ['あと いくつで 10','10に たりない かずを さがす'],
    ['10から ひこう','10から すこし ひく'],
    ['□に はいる かず','しきの □に いれる かずを みつける'],
    ['10の まとめ','10の くみあわせを つかう']]},
  {title:'20までの かず',domain:'数と計算',stages:[
    ['11〜20を かぞえよう','20までの かずを かぞえる'],
    ['10と いくつ','10の まとまりと ばらの かず'],
    ['20までの じゅんばん','まえ・あと・あいだを しらべる'],
    ['20までの かずくらべ','おおきい・ちいさいを くらべる'],
    ['20までの まとめ','20までの かずを つかう']]},
  {title:'くりあがりの たしざん',domain:'数と計算',stages:[
    ['10を つくって たす','10を つくって こたえを だす'],
    ['くりあがりの たしざん','10を こえる たしざん'],
    ['9と 8の たしざん','10に しやすい かずから たす'],
    ['たしざんを くふう','かずを わけて たす'],
    ['くりあがり まとめ','くりあがる しきを とく']]},
  {title:'くりさがりの ひきざん',domain:'数と計算',stages:[
    ['10を くずして ひく','10の まとまりを つかう'],
    ['くりさがりの ひきざん','10を こえる かずから ひく'],
    ['11〜15から ひこう','10を つかって ひきざん'],
    ['16〜18から ひこう','10を くずして ひく'],
    ['くりさがり まとめ','ひきざんの こたえを たしかめる']]},
  {title:'100までの かず',domain:'数と計算',stages:[
    ['10の まとまり','10が いくつ あるか しらべる'],
    ['100までの かず','10と 1を つかって かずを よむ'],
    ['100までの じゅんばん','まえ・あと・10おきの かず'],
    ['100までの かずくらべ','十の くらいから くらべる'],
    ['100までの まとめ','100までの かずを つかう']]},
  {title:'かたちあそび',domain:'図形',stages:[
    ['まるい かたち','まるい ものを みつける'],
    ['さんかく・しかく','しかくや さんかくを みつける'],
    ['かたちを くみあわせる','ふたつの かたちを みて つくる'],
    ['かたちの ならび','かたちの ならびを みつける'],
    ['かたちあそび まとめ','かたちを くらべて みつける']]},
  {title:'くらしの さんすう',domain:'測定・データ',stages:[
    ['ながさを くらべよう','おなじ はじまりの ひもの ながさを くらべる'],
    ['かさを くらべよう','おなじ いれものの みずの りょうを くらべる'],
    ['とけいを よもう','とけいの はりで なんじ・なんじはんを よむ'],
    ['えグラフを よもう','えの こすうを みて くらべる'],
    ['1ねんせいの まとめ','かず・かたち・ながさ・とけいを たしかめる']]}
] as const;

export const gradeOnePreviewUnits=units.map(unit=>({title:unit.title,domain:unit.domain}));

export function gradeOnePreviewStageInfo(stage:Pick<WorldStage,'gradeId'|'kind'|'order'>):
  {title:string;goal:string;unit:string;domain:string}|undefined {
  const trial=stage.kind==='extra' ? devDraftTitle(stage.gradeId,stage.kind,stage.order) : undefined;
  if(trial)return {title:trial,goal:'しれんの みちに ちょうせんしよう',unit:'試練の道',domain:'試作版'};
  if(stage.gradeId!=='e1'||stage.kind!=='normal'||stage.order<0||stage.order>=50)return undefined;
  const unit=units[Math.floor(stage.order/5)];
  const [title,goal]=unit.stages[stage.order%5];
  const draft=devDraftTitle(stage.gradeId,stage.kind,stage.order);
  if(draft)return {title:draft,goal:'この ちてんに ちょうせんしよう',unit:devDraftUnit(stage.order),domain:'試作版'};
  // The final five stages combine two official subject areas, so the
  // individual stage—not the shared map row—owns its precise domain.
  const domain=stage.order===49?'総合':stage.order===48?'データの活用':
    stage.order>=45?'測定':unit.domain;
  return {title,goal,unit:unit.title,domain};
}
