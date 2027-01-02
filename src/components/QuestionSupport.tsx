import { storyThing } from '../domain/storyThing';
import { wholeWords } from './FitBox';
import { ruby } from './Ruby';
import { rubyBase, rubyReading } from '../domain/ruby';
import { FillableFigure } from './FillableFigure';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useGameViewport } from './ScreenSizeFrame';
import { type BankDiagram, type BankQuestion, mistakenReason } from '../domain/questionBank';
import type { SolutionStep } from '../domain/writtenSolution';
import { SvgXml } from 'react-native-svg';
import { MathDisplay, MathText } from './MathText';
import { fitCountingBoardSizes, countingTileAppearance } from '../domain/countingBoardSizes';
import { countingTapNumber, countingTapNumberInRow, toggleCountingTap } from '../domain/countingTapOrder';

import { countingTokenArt as tokenArt, tintedCountingMark } from '../domain/countingTokens';
import { canDraw } from '../domain/formatLevel';
import type { FigurePicture, FigurePictures } from '../domain/questionBank';
import { countingNumbers, countsEachRow, firstMarkIsRed, rowOnPlate, takenMustShow } from '../domain/countingMarks';

// A thing's name in a picture is never broken in the middle (owner, 2027-01-01).
const oneLine={whiteSpace:'nowrap'} as object;

const colorRim=(label?:string)=>{
  const found=[['あか','#d9534f'],['あお','#3f7fd4'],['きいろ','#d9a800']].find(([name])=>rubyBase(label??'').startsWith(name));
  return found ? {borderColor:found[1],borderWidth:4} : undefined;
};

// Things said to be in a bag, a box or a basket are drawn inside one (screen check item 28).
const holder=(label?:string)=>{
  const name=rubyBase(label??'');
  const shape=/ふくろ|袋/.test(name) ? {borderTopLeftRadius:5,borderTopRightRadius:5,borderBottomLeftRadius:20,borderBottomRightRadius:20,borderTopWidth:6,borderStyle:'solid' as const}
    : /はこ|箱/.test(name) ? {borderRadius:3,borderBottomWidth:6}
    : /かご/.test(name) ? {borderBottomLeftRadius:18,borderBottomRightRadius:18,borderTopWidth:0} : undefined;
  // Only a rim is added: the width and the size of the things stay as they are.
  return shape ? [{paddingVertical:2,
    backgroundColor:'#fff4de',borderColor:'#a8763a',borderWidth:2,marginTop:5},shape,colorRim(label)] : undefined;
};

function Plate({ on, children }: { on: boolean; children: ReactNode }) {
  return on ? <View style={styles.plate}><View style={styles.plateWell}>{children}</View></View> : <>{children}</>;
}

// What the story says carries the things of one row, shown beside the row's name.
const carrierOf=(words:string)=>/かびん|花びん|花瓶/.test(words) ? '🏺' : /ボート/.test(words) ? '🛶' : /じてんしゃ|じてん車|自転車/.test(words) ? '🚲'
  : /タイヤ/.test(words) && /くるま|車/.test(words) ? '🚗' : undefined;

const stacksPlates=(diagram:Extract<BankDiagram,{kind:'countingBoard'}>,plated:boolean[])=>!diagram.guide && !diagram.arrangement
  && diagram.rows.every(row=>Boolean(row.label)) && plated.includes(true);

function CountingBoard({ diagram, phase, story }: {
  diagram: Extract<BankDiagram,{ kind:'countingBoard' }>; phase: 'question' | 'hint' | 'solution'; story: string;
}) {
  const { width: viewportWidth, height: viewportHeight } = useGameViewport();
  // 解説は画面そのものより狭いカード内に表示される。ウィンドウ幅ではなく
  // 図の実際の表示幅でサイズを決め、横並びのオブジェクトをはみ出させない。
  const [boardWidth,setBoardWidth] = useState<number>();
  const sideBySide=diagram.arrangement==='side-by-side' && diagram.rows.length===2;
  const positionRow=diagram.arrangement==='position-row';
  const verticalPosition=diagram.arrangement==='vertical-position' && diagram.rows.length===2;
  const maxColumns=Math.max(1,...diagram.rows.map(row=>row.tokens.length),
    ...(diagram.layoutComparison?.beforeRows ?? []));
  // A left/right question must stay left/right even on narrow phones. Each
  // half wraps its own toys internally rather than stacking the two groups.
  const availableWidth=Math.min(viewportWidth,boardWidth??320);
  // A board of many rows is read in two columns, top to bottom, then on the right (owner,
  // 2027-01-01), so the question and its answers stay on one screen without shrinking to half width.
  const allHeld=diagram.rows.every(row=>holder(row.label));
  const manyHeld=maxColumns>=6 && diagram.rows.length>=4 && diagram.rows.length<=6 && allHeld;
  const split=(diagram.rows.length>=6 || (diagram.rows.length>=4 && allHeld)) && !(manyHeld && phase==='solution') && !sideBySide && !verticalPosition && !positionRow && !diagram.guide && !diagram.layoutComparison;
  const firstColumn=Math.ceil(diagram.rows.length/2);
  // On a low phone screen, a board of many rows or things is set small, each label beside its row.
  const compact=viewportWidth<600 && viewportHeight<640 && phase==='question' && !diagram.guide && !sideBySide
    && !verticalPosition && !positionRow && (diagram.rows.length>2 || diagram.rows.reduce((sum,row)=>sum+row.tokens.length,0)>=12);
  const groupWidth=sideBySide ? Math.max(110,(availableWidth-34)/2) : split ? (availableWidth-(compact?16:40))/2 : availableWidth;
  const labelled=diagram.rows.some(row=>row.label);
  const boxedPlaces=diagram.rows.length>2 && diagram.rows.some(row=>row.tokens.includes('empty'));
  const stackedRows=!sideBySide && !verticalPosition && !positionRow && diagram.rows.length>1 && diagram.rows.every(row=>!row.label);
  // Large groups wrap in tens (fives on a phone) so none is left alone on a line.
  // What one bag or box holds stands in two short lines (9 in three), so that it reads as one group:
  // not as 8 and 1, and not as small dots in one long line (screen check items 30 and 110).
  const held=!diagram.guide && !sideBySide && !positionRow && !verticalPosition && viewportWidth<600
    && maxColumns>=6 && maxColumns<=10 && diagram.rows.length<=2 && allHeld;
  const perRow=held ? (maxColumns===9?3:Math.ceil(maxColumns/2))
    : !diagram.guide && !sideBySide && !positionRow && !verticalPosition && maxColumns>10
    ? (availableWidth>=600?10:5) : undefined;
  const filled=diagram.rows.map(row=>!positionRow && !verticalPosition && rowOnPlate(story,row.label,row.tokens));
  // Among boxed places the empty one is drawn like the others: a plate with nothing on it.
  const plated=diagram.rows.map((row,i)=>filled[i] || (boxedPlaces && filled.includes(true) && row.tokens.every(token=>token==='empty')));
  // Boxes of many things in two columns: each name stands above its box, so the things are larger.
  const splitHeld=split && maxColumns>=6 && allHeld;
  const namedPlates=!splitHeld && stacksPlates(diagram,plated);
  const fitted=fitCountingBoardSizes((plated.includes(true)?groupWidth-36:groupWidth)-(split&&compact&&labelled&&!splitHeld?52:0),Boolean(diagram.guide)||verticalPosition,
    sideBySide?2:perRow??maxColumns);
  // A few short rows keep larger things: only a crowded or 3+-holder board is set compact so FitBox stays near 100%.
  const crowded=diagram.rows.length>3 || diagram.rows.reduce((sum,row)=>sum+row.tokens.length,0)>=16;
  const heldRows=diagram.rows.length>=3 && allHeld;
  const sizes=compact?{...fitted,tile:Math.min(fitted.tile,splitHeld?24:crowded?26:heldRows?28:36),symbol:Math.min(fitted.symbol,splitHeld?18:crowded?18:heldRows?21:26),gap:splitHeld?1:2}:fitted;
  const looseGap=compact?(splitHeld?1:2):diagram.spacing==='wide'?20:8;
  // One group on its own stands in the middle, also when it goes on to a second line.
  const ends=(label?:string)=>{
    const parts=positionRow ? label?.split(/　{2,}/) : undefined;
    return parts?.length===2 ? parts : undefined;
  };
  const lineWidth=(count:number)=>count*sizes.tile+(count-1)*looseGap;
  const alone=diagram.rows.length===1 && !diagram.guide && !diagram.arrangement && !diagram.layoutComparison;
  const longestLabel=Math.max(0,...diagram.rows.map(row=>rubyBase(row.label??'').length));
  // Named plates stand in the middle, their names beside them; all are as wide as the fullest one.
  const widestPlate=Math.min(maxColumns,perRow??maxColumns)*(sizes.tile+looseGap)+36;
  // Counting by touch stays available while a hint is open.
  const interactive=!positionRow && !verticalPosition && phase!=='solution';
  // Every explanation picture is counted out, except where the place matters, not the number.
  const numbered=phase==='solution' && !positionRow && !verticalPosition;
  const carrier=carrierOf(rubyBase(story));
  const tyres=/タイヤ/.test(rubyBase(story)), dumplings=/だんご/.test(rubyBase(story)) && /くし/.test(rubyBase(story));
  // 「2つの おさらに わけて のせます」: the empty plates are there to be seen, without what goes on each.
  const plates=diagram.rows.length===1 && !diagram.rows[0].label && /わけ/.test(rubyBase(story))
    ? Number(/([2-5])(?:つ|まい)の おさら/.exec(rubyBase(story))?.[1]??0) : 0;
  // 「コップの なかに かくれて います」: show the fixed cup icon with ？ beside the visible things (e1.n03:013).
  const hiddenCup=diagram.rows.length===1 && !diagram.rows[0].label && /コップ.*かくれ/.test(rubyBase(story));
  // 「16この 1/2」: rows without names are one group gone on to more lines, and are counted through.
  const oneGroup=/1\/[0-9]/.test(rubyBase(story)) && diagram.rows.every(row=>!row.label);
  const numbers=countingNumbers(diagram.rows,!oneGroup && countsEachRow(story,diagram.arrangement),diagram.targetToken);
  const [taps,setTaps] = useState<{ forDiagram:BankDiagram; ids:Set<string> }>();
  const selected = taps?.forDiagram===diagram ? taps.ids : new Set<string>();
  const toggle = (id: string) => setTaps(previous => ({
    forDiagram:diagram,
    ids:toggleCountingTap(previous?.forDiagram===diagram ? previous.ids : new Set<string>(),id),
  }));
  const comparison=diagram.layoutComparison;
  const beforeTokens=diagram.rows.flatMap(row=>row.tokens);
  const beforeRowSizes=comparison?.beforeRows ?? [beforeTokens.length];
  return <View
    onLayout={event=>{
      const measured=Math.round(event.nativeEvent.layout.width);
      if(measured>0 && measured!==boardWidth) setBoardWidth(measured);
    }}
    style={{ width:'100%', maxWidth:'100%', minWidth:0, padding:compact?4:10, backgroundColor:'#edf4ff', borderRadius:12, gap:compact?2:8 }}>
    {comparison && <View style={{gap:7,marginBottom:7}}>
      <Text style={{color:'#263f6a',fontWeight:'900',fontSize:20}}>① さいしょ</Text>
      <View accessibilityLabel="ばしょを かえる まえの え。ここは さわらなくて いいよ"
        style={{padding:10,minHeight:70,borderRadius:13,backgroundColor:'#fff9e9',gap:4}}>
        {beforeRowSizes.map((count,row)=>{
          const start=beforeRowSizes.slice(0,row).reduce((sum,n)=>sum+n,0);
          return <View key={row} style={{flexDirection:'row',justifyContent:'center',gap:sizes.gap}}>
            {beforeTokens.slice(start,start+count).map((token,index)=>
              <View key={index} style={{width:sizes.tile,height:sizes.tile,
                alignItems:'center',justifyContent:'center'}}>
                {token==='dot'
                  ? <View style={{width:sizes.symbol,height:sizes.symbol,
                      borderRadius:sizes.symbol/2,backgroundColor:'#253e70'}}/>
                  : <Text style={{fontSize:sizes.symbol,color:'#253e70'}}>{tokenArt[token][0]}</Text>}
              </View>)}
          </View>;
        })}
      </View>
      <Text style={{color:'#5361a1',fontSize:18,fontWeight:'900',textAlign:'center'}}>
        ↓ ばしょを かえたよ ↓
      </Text>
      <Text style={{color:'#263f6a',fontWeight:'900',fontSize:20}}>② あと（こっちを さわってね）</Text>
    </View>}
    <View testID={sideBySide?'counting-left-right-layout':verticalPosition?'counting-up-down-layout':undefined}
      style={sideBySide ? styles.sideBySideCountingGroups :
        verticalPosition ? styles.verticalPositionCountingGroups : [styles.stackedCountingGroups,
          stackedRows && diagram.guide && {alignSelf:'center',width:maxColumns*sizes.tile+(maxColumns-1)*sizes.gap},
          // The rows keep their common left edge, and the block of them sits in the middle.
          !diagram.guide && !plated.includes(true) && {alignSelf:'center',maxWidth:'100%'},
          split && {flexDirection:'row',justifyContent:'center',alignItems:'flex-start',alignSelf:'stretch',gap:compact?8:32}]}>
    {(split?[[0,firstColumn],[firstColumn,diagram.rows.length]]:[[0,diagram.rows.length]]).map(([from,to])=>{
    const rows=diagram.rows.slice(from,to).map(({label,tokens},i) => { const row=from+i; return <View key={row}
      testID={verticalPosition ? (row===0?'counting-up-scene':'counting-down-scene') : undefined}
      style={sideBySide ? styles.sideBySideCountingGroup :
        verticalPosition ? styles.verticalPositionCountingGroup : [styles.stackedCountingGroup, boxedPlaces && styles.placeBox,
          compact && !splitHeld && longestLabel<=8 && styles.compactRow, namedPlates && styles.namedPlateRow, alone && styles.aloneGroup]}>
      {/* The two ends of a row are named above the things at those ends (owner, 2027-01-02). */}
      {ends(label) ? <View style={{alignSelf:'center',width:lineWidth(tokens.length),maxWidth:'100%',flexDirection:'row',justifyContent:'space-between'}}>
        {ends(label)!.map(end=><Text key={end} style={[{color:'#293f61',fontSize:18,fontWeight:'700'},oneLine]}>{ruby(end)}</Text>)}
      </View> : label && <Text style={[{ color:'#293f61', fontSize:compact?(splitHeld?14:heldRows?15:13):splitHeld?15:18, fontWeight:'700' }, rubyBase(label).length<=8 && oneLine,
        compact && !splitHeld && (longestLabel<=8 ? {minWidth:longestLabel*16+4,flexShrink:0} : {width:split?48:undefined})]}>{ruby(label)}{carrier ? <Text style={{fontSize:22}}>{' '+carrier}</Text> : ''}</Text>}
      <View testID={plated[row]?'counting-plate':undefined} style={[plated[row] ? [styles.countingPlate,
        {maxWidth:Math.min(tokens.length,perRow??tokens.length)*(sizes.tile+looseGap)+36}] : [styles.countingNoPlate,holder(label)],
        compact && plated[row] && styles.compactPlate,
        // A box or plate called by a color has a rim of that color.
        plated[row] && colorRim(label), compact && styles.compactCell,
        compact && holder(label) && {marginTop:3},
        namedPlates && {flexGrow:0,flexBasis:'auto',width:widestPlate,maxWidth:'100%',flexShrink:1,alignSelf:'center'}]}>
      {/* Dumplings stand on a skewer. */}
      {dumplings && <View pointerEvents="none" style={styles.skewer}/>}
      <View style={{ flexDirection:'row', flexWrap:(diagram.guide||positionRow||verticalPosition)?'nowrap':'wrap',
        ...(!perRow&&maxColumns<=10&&holder(label) ? {flexWrap:'nowrap' as const} : undefined),
        width:'100%', minWidth:0, alignSelf:'center',
        maxWidth:perRow ? perRow*sizes.tile+(perRow-1)*looseGap : ends(label) ? lineWidth(tokens.length) : '100%',
        justifyContent:verticalPosition?'center':alone||(namedPlates&&plated[row])?'center':comparison?.after==='left-packed'||stackedRows?'flex-start':diagram.guide?'center':'flex-start',
        gap:comparison?.after==='wide-gaps'?Math.max(10,sizes.gap+7):comparison?.after==='small'?2:diagram.guide ? sizes.gap : looseGap }}>
        {tokens.map((token,column) => {
          const id = row+':'+column;
          // 'empty' means an empty plate, not a mathematical circle or a
          // countable object. Show an actual plate with its empty surface.
          if(token==='empty' && boxedPlaces)return <View key={id} accessible accessibilityLabel="なにも ない"
            style={{height:sizes.tile}}/>;
          if(token==='empty')return <View key={id}
            testID="counting-empty-plate"
            accessible accessibilityLabel="なにも のっていない おさら"
            style={styles.emptyPlateScene}>
            <View pointerEvents="none" style={styles.emptyPlateOuter}>
              <View style={styles.emptyPlateInner}/>
            </View>
            <Text style={styles.emptyPlateCaption}>なにも のっていない おさら</Text>
          </View>;
          const tapNumber = sideBySide ? countingTapNumberInRow(selected,id) : countingTapNumber(selected,id);
          const lit = tapNumber!==undefined;
          const shape = tokenArt[token];
          const tint = tintedCountingMark(label, token);
          // くま・丸・図形のすべてで、見た目の白い枠を使わない。
          // タップ用の透明な幅と高さは残す（小さくても48px、幼児向けは62〜112px）。
          // A row that may not wrap shrinks instead of being cut off if the
          // card narrows before the new width has been measured.
          const card = { width:sizes.tile, height:sizes.tile, flexShrink:1, minWidth:0, alignItems:'center', justifyContent:'center',
            position:'relative', ...countingTileAppearance() } as const;
          // 「●」の文字サイズはブラウザーやフォントによって小さく見える。
          // どの数え上げ図でも、丸はフォントに依存しない円形Viewを使う。
          const icon = token==='dot' && tyres
            ? <View style={{ width:sizes.symbol+4, height:sizes.symbol+4, borderRadius:sizes.symbol,
                borderWidth:Math.max(3,sizes.symbol*0.28), borderColor:lit?'#28735b':'#222831', backgroundColor:'#c9ced8' }} />
            : token==='dot'
            ? <View style={{ width:sizes.symbol, height:sizes.symbol, borderRadius:sizes.symbol/2,
                backgroundColor:lit?'#28735b':dumplings?'#c97d4a':'#253e70' }} />
            // A candy is shown with the made icon (the 🍬 character, drawn by the fixed-icon font).
            : tint?.icon && Platform.OS==='web' ? <Text style={{ fontSize:sizes.symbol }}>{tint.icon}</Text>
            : tint && token==='candy' ? <CandyMark size={sizes.symbol} color={tint.color}/>
            : tint && token==='star' ? <StarMark size={sizes.symbol} color={tint.color}/>
            : <Text style={{ fontSize:sizes.symbol, color:tint?.color ?? (token==='marked' ? '#3f765b' : '#253e70') }}>{tint?.glyph ?? shape[0]}</Text>;
          const ignored=Boolean(diagram.targetToken && token!==diagram.targetToken);
          return interactive ? <Pressable key={id} style={card} disabled={ignored}
            onPress={() => toggle(id)}
            accessibilityRole="button"
            accessibilityLabel={lit ? shape[1]+'、'+tapNumber+'ばんめ' : ignored ? shape[1]+'、かぞえない え' : shape[1]+'、まだ かぞえていない'}
            accessibilityHint="もういちど さわると かぞえなおせるよ"
            accessibilityState={{ selected:lit }}>
              {icon}
              {tapNumber!==undefined && <View pointerEvents="none" style={{
                position:'absolute',right:0,bottom:0,width:30,height:30,borderRadius:15,
                backgroundColor:'#28735b',alignItems:'center',justifyContent:'center',
              }}><Text style={{color:'#fff',fontSize:20,fontWeight:'900'}}>{tapNumber}</Text></View>}
            </Pressable>
            : <View key={id} style={{alignItems:'center',flexShrink:1,minWidth:0}}>
              <View accessible accessibilityLabel={shape[1]} style={card}>{icon}</View>
              {numbered && numbers[row][column]>0 &&
                <Text style={styles.countingNumber}>{numbers[row][column]}</Text>}
            </View>;
        })}
      </View>
      </View>
    </View>; });
    // Each column keeps its rows' common left edge.
    return split ? <View key={from} style={{flexShrink:1,minWidth:0,gap:compact&&!/かご/.test(rubyBase(diagram.rows[0].label??''))?2:8}}>{rows}</View> : rows;
    })}
    </View>
    {hiddenCup && <View testID="counting-hidden-cup" accessible accessibilityLabel="コップの なかに かくれて いる" style={styles.hiddenCupRow}>
      <Text style={styles.hiddenCupIcon}>🥛</Text>
      <Text style={styles.hiddenCupUnknown}>？</Text>
    </View>}
    {plates>0 && <View style={styles.sharePlates} accessible accessibilityLabel={'おさら '+plates+'まい'}>
      {Array.from({length:plates},(_,i)=><View key={i} style={styles.sharePlate}/>)}
    </View>}
  </View>;
}

export function QuestionDiagram({ diagram, phase, story = '', compact = false }: {
  diagram: BankDiagram; phase: 'question' | 'hint' | 'solution';
  /** The question's text; it decides the plates and how the things are numbered. */
  story?: string;
  /** Another picture stands above it, so it takes as little height as it can. */
  compact?: boolean;
}) {
  // A part this build does not have is left out rather than breaking the screen (C75).
  if (diagram.picture) return <PictureFigure picture={diagram.picture} phase={phase}/>;
  if (!canDraw(diagram)) return null;
  if (diagram.kind === 'gradeOneNumberLine') {
    const values=Array.from({length:(diagram.end-diagram.start)/diagram.step+1},
      (_,i)=>diagram.start+i*diagram.step);
    // Long numbers (9990, 9991, …) do not fit on one line: six to a line.
    const wrapped=values.length*String(diagram.end).length>24;
    return <View testID="grade-one-number-line" style={styles.gradeOneVisual}>
      <Text style={styles.gradeOneVisualTitle}>かずの ならび</Text>
      <View style={[styles.gradeOneNumberLine,wrapped&&styles.numberLineWrapped]}>
        {values.map(value=><View key={value} style={[styles.gradeOneNumberCell,wrapped&&styles.numberCellWrapped]}
          accessible accessibilityLabel={value===diagram.hidden&&phase!=='solution'?'はてなの ばしょ':value+'の ところ'}>
          <Text style={[styles.gradeOneNumberText,wrapped&&styles.numberTextWrapped,value===diagram.hidden&&styles.gradeOneUnknown]}>
            {value===diagram.hidden&&phase!=='solution'?'？':value}
          </Text>
        </View>)}
      </View>
    </View>;
  }
  if (diagram.kind === 'gradeOneShapes') {
    const house=diagram.arrangement==='house';
    return <View testID="grade-one-shapes" style={styles.gradeOneVisual}>
      <Text style={styles.gradeOneVisualTitle}>かたちを みてね</Text>
      <View style={[styles.gradeOneShapesRow,house&&styles.gradeOneShapesTower]}>
        {diagram.symbols.map((shape,index)=><Text key={index}
          style={styles.gradeOneShape} accessibilityLabel={shape==='●'?'まる':shape==='▲'?'さんかく':'しかく'}>
          {shape}
        </Text>)}
      </View>
    </View>;
  }
  // A figure judged by its lines is filled in the answer area.
  if (diagram.kind === 'devFigure') return diagram.judge && phase==='question' ? null : <DevFigure diagram={diagram}/>;
  if (diagram.kind === 'gradeOneCapacity') return <GradeOneCapacity diagram={diagram} phase={phase} story={story}/>;
  if (diagram.kind === 'gradeOnePictureGraph') return <PictureGraph diagram={diagram} numbered={phase==='solution'} compact={compact}/>;
  if (diagram.kind === 'preschoolSplit') {
    const toy=tokenArt[diagram.token][0];
    const remaining=diagram.total-diagram.placedLeft;
    const solved=phase==='solution';
    const shown=diagram.token==='square' ? '🟦' : toy;
    const toys=(count:number)=>Array.from({length:count},(_,i)=>(
      <Text key={i} style={styles.splitToy}>{shown}</Text>
    ));
    return <View testID="preschool-missing-part-scene"
      style={styles.splitScene}>
      <View style={styles.splitWhole} testID="preschool-split-whole"
        accessibilityLabel={'さいしょは '+diagram.total+'こ'}>
        <Text style={styles.splitHeading}>① さいしょ　ぜんぶで {diagram.total}こ</Text>
        <View style={styles.splitTokens}>{toys(diagram.total)}</View>
      </View>
      <Text style={styles.splitArrow}>↓ はこに わける ↓</Text>
      <Text style={styles.splitHeading}>② わけた あと</Text>
      <View style={styles.splitBoxes}>
        <View testID="preschool-split-left-box" style={styles.splitBox}
          accessible accessibilityLabel={'ひだりの はこに '+diagram.placedLeft+'こ'}>
          <Text style={styles.splitBoxLabel}>ひだりの はこ</Text>
          <View style={styles.splitTokens}>{toys(diagram.placedLeft)}</View>
        </View>
        <View testID="preschool-split-hidden-right-box" style={styles.splitBox}
          accessible accessibilityLabel={solved?'みぎの はこに '+remaining+'こ':'みぎの はこは いくつかな'}>
          <Text style={styles.splitBoxLabel}>みぎの はこ</Text>
          {solved
            ? <View style={styles.splitTokens}>{toys(remaining)}</View>
            : <Text style={styles.splitUnknown}>？</Text>}
        </View>
      </View>
    </View>;
  }
  if (diagram.kind === 'magnitudeCompare') {
    const length=diagram.metric==='length';
    return <View testID="preschool-magnitude-compare"
      accessibilityLabel={length?'あかと あおの ひもの ながさを くらべる え':'あかと あおの まるの おおきさを くらべる え'}
      style={styles.magnitudeScene}>
      {([
        {label:'あか',color:'#cc5149',amount:diagram.first},
        {label:'あお',color:'#3577bd',amount:diagram.second},
      ] as const).map(item=>{
        const extent=length?42+item.amount*38:24+item.amount*22;
        return <View key={item.label} testID={'preschool-magnitude-'+item.label}
          style={styles.magnitudeRow}>
          <Text style={styles.magnitudeLabel}>{item.label}</Text>
          {/* As wide as the longer one: both start at one edge, and the pair is in the middle. */}
          <View style={[styles.magnitudeTrack,{flexGrow:0,flexShrink:1,
            flexBasis:length?42+Math.max(diagram.first,diagram.second)*38:24+Math.max(diagram.first,diagram.second)*22}]}>
            <View style={[styles.magnitudeShape,{
              width:length?`${extent/(42+Math.max(diagram.first,diagram.second)*38)*100}%`:extent,
              maxWidth:extent,height:length?18:extent,
              borderRadius:length?9:extent/2,
              backgroundColor:item.color,
            }]}/>
          </View>
        </View>;
      })}
    </View>;
  }
  if (diagram.kind === 'plateCount') {
    const toy=tokenArt[diagram.token];
    const label=diagram.count===0 ? 'なにも のっていない おさら'
      : 'おさらに '+toy[1]+' が '+diagram.count+' こ';
    return <View testID="preschool-plate-count-scene"
      style={styles.plateCountScene} accessible accessibilityLabel={label}>
      <View style={styles.plateCountOuter}>
        <View style={styles.plateCountInner}>
          {Array.from({length:diagram.count},(_,i)=>(
            <View key={i} style={{alignItems:'center'}}>
              <Text style={styles.plateCountToy}>{toy[0]}</Text>
              {phase==='solution' && <Text style={styles.countingNumber}>{i+1}</Text>}
            </View>
          ))}
        </View>
      </View>
    </View>;
  }
  // 「おさらに いちごが 5こ」: they are on a plate.
  const onPlate = /おさら|お皿/.test(rubyBase(story));
  if (diagram.kind === 'countingBoard') return <CountingBoard diagram={diagram} phase={phase} story={story}/>;
  if (diagram.kind === 'tenFrame') {
    // Sharing 10 equally into two parts must not show a 2x5 frame before the solution (e1.n18:021).
    const plainStory = rubyBase(story);
    // Two plates in the story: never draw all ten on one plate or frame (e1.n18:023).
    if (/おさらが 2まい あります。どちらにも おなじ かずずつ/.test(plainStory)) return <View style={{ alignItems:'center', gap:6 }}><UnframedRow count={diagram.first} thing={storyThing(plainStory)} />
      <View style={{ flexDirection:'row', gap:40 }} accessibilityLabel="おさら 2まい">{[0, 1].map(i => <Text key={i} style={{ fontSize:56, lineHeight:68 }}>🥣</Text>)}</View></View>;
    if (phase !== 'solution' && diagram.first === 10 && !diagram.second && !diagram.third && /ふたりで おなじ かずずつ わけます/.test(plainStory)) {
      return <UnframedRow count={diagram.first} thing={storyThing(plainStory)} />;
    }
    return <Plate on={onPlate}><TenFrame bare={onPlate} thing={storyThing(plainStory)} blocks={/ブロック/.test(plainStory)} first={diagram.first} second={diagram.second ?? 0} third={diagram.third} red={diagram.firstColor==='red' || firstMarkIsRed(story)} numbered={phase==='solution'}/></Plate>;
  }

  const solved = phase === 'solution';
  // The counted thing is drawn as itself, not as a dot.
  const thing = storyThing(rubyBase(story)), blocks = /ブロック/.test(rubyBase(story));
  const taken = solved || ((diagram.kind === 'takeAway' || diagram.kind === 'borrowTen') && takenMustShow(story, diagram.used));
  if (diagram.kind === 'bundlesAndOnes') {
    return (
      <View style={styles.transfer}>
        <View style={styles.group} accessible accessibilityLabel={'10の まとまりが ' + diagram.tens + 'こ'}>
          <Text style={styles.groupLabel}>10の まとまり</Text>
          <View style={styles.bundles}>
            {Array.from({ length: diagram.tens }, (_, i) => (
              <View key={i} style={styles.bundle}>{thing && <Text style={styles.bundleThing}>{thing}</Text>}<Text style={styles.bundleLabel}>10</Text></View>
            ))}
          </View>
        </View>
        <View style={styles.group}>
          <Text style={styles.groupLabel}>ばら</Text>
          <TenFrame thing={thing} blocks={blocks} first={diagram.ones} second={0}/>
        </View>
      </View>
    );
  }
  if (diagram.kind === 'borrowTen') {
    const inBox = /はこ|箱/.test(rubyBase(story));
    const groups = (
      <View style={styles.transfer}>
        <View style={styles.group}>
          <Text style={styles.groupLabel}>{taken ? (thing ? '10から とりだす（✕）' : '10から とりだす（きいろ）') : '10の まとまり'}</Text>
          <TenFrame thing={thing} blocks={blocks} first={taken ? 10-diagram.used : 10} second={taken ? diagram.used : 0} crossed={taken}/>
        </View>
        <View style={styles.group}>
          <Text style={styles.groupLabel}>はじめの ばら</Text>
          <TenFrame thing={thing} blocks={blocks} first={diagram.total-10} second={0}/>
        </View>
      </View>
    );
    // Box icon and heading only; do not add a box-shaped frame around the groups (e1.n29:013, 003).
    return inBox ? (
      <View testID="borrow-ten-box-heading" style={styles.boxHeadingWrap}>
        <View style={styles.boxHeadingRow}>
          <Text style={styles.boxHeadingIcon} accessibilityLabel="はこ">📦</Text>
          <Text style={styles.groupLabel}>はこの なか</Text>
        </View>
        {groups}
      </View>
    ) : groups;
  }
  if (diagram.kind === 'takeAway' && /(?:き|木)に (?:とま|のぼ)/.test(rubyBase(story))) {
    return <View style={{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6}}>
      <Text style={{fontSize:56}} accessibilityLabel="き">🌳</Text>
      <QuestionDiagram diagram={diagram} phase={phase} story="とりが"/>
    </View>;
  }
  if (diagram.kind === 'takeAway') {
    // Before answering, only what left is shown; which are left is what the child works out.
    if (taken && !solved && diagram.used) return <Plate on={onPlate}><TenFrame bare={onPlate} thing={thing} blocks={blocks} first={diagram.total - diagram.used} second={diagram.used} crossed oneColor/></Plate>;
    return taken ? (
      <View style={[styles.group,{alignSelf:'center'}]}>
        <Text style={styles.groupLabel}>{diagram.used ? (thing ? '✕は ひいた ぶん' : 'あおは のこり、きいろは ひいた ぶん') : 'ひくのは 0こ。ぜんぶ のこるよ'}</Text>
        <Plate on={onPlate}><TenFrame bare={onPlate} thing={thing} blocks={blocks} first={diagram.total - diagram.used} second={diagram.used} crossed/></Plate>
      </View>
    ) : <Plate on={onPlate}><TenFrame bare={onPlate} thing={thing} blocks={blocks} first={diagram.total} second={0}/></Plate>;
  }
  if (diagram.kind !== 'transferToTen') return null; // matchstick is drawn in the answer area
  const moved = solved ? 10 - diagram.inside : 0;
  const outside = diagram.outside - moved;
  // 「おさらに 9こ、かごに 4こ」: the two places are called what the story calls them.
  const [inner,outer] = /おさら/.test(rubyBase(story)) && /かご/.test(rubyBase(story)) ? ['おさら','かご'] : ['はこの なか','はこの そと'];
  const move = (
    <View style={styles.transfer}>
      <View style={styles.group}>
        <Text style={styles.groupLabel}>{solved ? 'うつした あとの '+(inner==='おさら'?inner:'はこ') : inner}</Text>
        <TenFrame thing={thing} blocks={blocks} first={diagram.inside} second={moved} />
        {phase === 'hint' && <Text style={styles.groupLabel}>あいて いる ところに いれよう</Text>}
      </View>
      <View style={styles.group} accessible accessibilityLabel={outer + 'に ' + outside + 'こ'}>
        <Text style={styles.groupLabel}>{outer}</Text>
        <View style={styles.looseBalls}>
          {Array.from({ length: outside }, (_, i) => thing
            ? <View key={i} style={[styles.thing,styles.thingGold,styles.looseThing]}><Text style={styles.looseThingText}>{thing}</Text></View>
            : <View key={i} style={[styles.cell, styles.gold, blocks && styles.looseBlock]} />)}
        </View>
      </View>
    </View>
  );
  // The explanation counts what was there at first, so that stays, and what was moved is shown under it.
  return solved ? <View style={{alignSelf:'stretch',gap:6,padding:4,borderRadius:12,backgroundColor:'#fffdf5'}}>
    <QuestionDiagram diagram={diagram} phase="question" story={story}/>
    <Text style={[styles.groupLabel,{alignSelf:'center'}]}>↓ うつすと ↓</Text>
    {move}
  </View> : move;
}

// Figures drawn at build time for DEV review of drafts (C37).
// A drawing whose content sits to one side of its sheet is moved to the middle of the card; the
// parts keep their places among themselves (screen check item 98, 2027-01-02). Web only.
function useCentred(sheet:number){
  const box=useRef<ComponentRef<typeof View>>(null);
  useEffect(()=>{
    const root=(box.current as unknown as Element|null)?.querySelector?.('svg') as SVGSVGElement|null|undefined;
    if(!root) return;
    // Put back what an earlier run moved, then measure again.
    for(const part of Array.from(root.querySelectorAll('[data-was]'))){
      part.setAttribute('transform',part.getAttribute('data-was')!);
      part.removeAttribute('data-was');
    }
    const outer=root.getBoundingClientRect();
    const view=root.viewBox.baseVal;
    if(!outer.width || !view?.width) return;
    // The sheet keeps its shape inside the box, so the scale is the tighter of the two sides.
    const unit=Math.max(view.width/outer.width,view.height/outer.height);
    const middle=outer.left+outer.width/2;
    // A frame, sheet or rule as wide as the drawing stays where it is; what is inside it is moved.
    const content:Element[]=[];
    const collect=(parent:Element)=>{
      for(const part of Array.from(parent.children)){
        const at=part.getBoundingClientRect();
        if(!at.width && !at.height) continue;
        if(at.width*unit<sheet*0.9) content.push(part);
        else if(part.tagName==='g') collect(part);
      }
    };
    collect(root);
    if(!content.length) return;
    const boxes=content.map(part=>part.getBoundingClientRect());
    const off=middle-(Math.min(...boxes.map(at=>at.left))+Math.max(...boxes.map(at=>at.right)))/2;
    if(Math.abs(off*unit)<=4) return;
    for(const part of content){
      const own=(part.parentNode as SVGGraphicsElement).getScreenCTM()?.a;
      if(!own) continue;
      const was=part.getAttribute('transform')??'';
      part.setAttribute('data-was',was);
      part.setAttribute('transform','translate('+off/own+' 0) '+was);
    }
  });
  return box;
}

function DevFigure({diagram}:{diagram:Extract<BankDiagram,{kind:'devFigure'}>}) {
  // Sized from the card it sits in: beside the explanation the card is much
  // narrower than the window.
  const viewport=useGameViewport().width;
  const [measured,setMeasured]=useState<number>();
  const width=Math.min(400,measured??viewport-64);
  const centred=useCentred(diagram.width);
  return <View style={{alignSelf:'stretch',minWidth:0}} onLayout={event=>{
    const next=Math.floor(event.nativeEvent.layout.width);
    if(next>0 && next!==measured) setMeasured(next);
  }}>
    {diagram.slots ? <FillableFigure diagram={diagram} width={Math.min(width-16,360)}/> :
    // The picture follows its box, so a column that narrows after answering never cuts it.
    <View ref={centred} accessible accessibilityLabel={diagram.label}
      style={{alignSelf:'center',width:'100%',maxWidth:400,aspectRatio:diagram.width/diagram.height}}>
      {/* A new drawing gets new elements: what was moved for the last one must not carry over. */}
      <SvgXml key={diagram.svg} xml={diagram.svg} width="100%" height="100%"/>
    </View>}
  </View>;
}

// A figure as picture data (C75): copied from the component's drawing at import, so that it can be
// fixed without rebuilding the app. Things that are counted by touching keep their places to touch.
function PictureFigure({picture,phase}:{picture:FigurePictures;phase:'question'|'hint'|'solution'}) {
  const viewport=useGameViewport();
  const shown:FigurePicture=phase==='solution' ? picture.solution??picture : phase==='hint' ? picture.hint??picture
    : viewport.width<600 && viewport.height<640 ? picture.low??picture : picture;
  const [taps,setTaps] = useState<{ svg:string; ids:Set<string> }>();
  const selected = taps?.svg===shown.svg ? taps.ids : new Set<string>();
  const centred=useCentred(shown.width);
  return <View ref={centred} accessible={!shown.taps} accessibilityLabel="え"
    style={{alignSelf:'center',width:'100%',maxWidth:400,aspectRatio:shown.width/shown.height}}>
    <SvgXml key={shown.svg} xml={shown.svg} width="100%" height="100%"/>
    {shown.taps?.map((spot,index)=>{
      // Groups are counted each from one.
      const id=(spot.group??0)+':'+index, number=spot.group===undefined ? countingTapNumber(selected,id) : countingTapNumberInRow(selected,id);
      return <Pressable key={id} disabled={spot.skip} accessibilityRole="button"
        accessibilityLabel={spot.name+(number!==undefined?'、'+number+'ばんめ':spot.skip?'、かぞえない え':'、まだ かぞえていない')}
        onPress={()=>setTaps(previous=>({svg:shown.svg,ids:toggleCountingTap(previous?.svg===shown.svg?previous.ids:new Set<string>(),id)}))}
        style={{position:'absolute',left:`${(spot.x-spot.size/2)/shown.width*100}%`,top:`${(spot.y-spot.size/2)/shown.height*100}%`,
          width:`${spot.size/shown.width*100}%`,height:`${spot.size/shown.height*100}%`}}>
        {number!==undefined && <View pointerEvents="none" style={{position:'absolute',right:0,bottom:0,width:30,height:30,borderRadius:15,
          backgroundColor:'#28735b',alignItems:'center',justifyContent:'center'}}>
          <Text style={{color:'#fff',fontSize:20,fontWeight:'900'}}>{number}</Text></View>}
      </Pressable>;
    })}
  </View>;
}

function GradeOneCapacity({ diagram, phase, story }: {
  diagram: Extract<BankDiagram, { kind: 'gradeOneCapacity' }>; phase: 'question' | 'hint' | 'solution'; story: string;
}) {
  const { width: viewportWidth, height: viewportHeight } = useGameViewport();
  // Keep vertical height compact on low phones so FitBox keeps the card wide and words readable.
  const tight = viewportWidth < 600 && viewportHeight < 640 && phase === 'question';
  const vessel = rubyBase(story).includes('コップ') ? 'コップ' : 'いれもの';
  const source = ([['すいとう', '🧴'], ['ペットボトル', '🧴'], ['やかん', '🫖'], ['ビン', '🍾'], ['びん', '🍾']] as const).find(([name]) => rubyBase(story).includes(name));
  return <View testID="grade-one-capacity" style={[styles.gradeOneVisual, tight && { padding: 8, gap: 4 }]}>
    {/* What the water comes from: both are drawn alike, so that their sizes tell nothing. */}
    {source && <View style={styles.gradeOneCapacityRow}>
      {['A', 'B'].map(name => <Text key={name} style={[styles.gradeOneSource, oneLine, tight && { fontSize: 20 }]} accessibilityLabel={source[0] + ' ' + name}>{source[1]} {name}</Text>)}
    </View>}
    <Text style={[styles.gradeOneVisualTitle, tight && { fontSize: 15 }]}>おなじ おおきさの {vessel}</Text>
    <View style={styles.gradeOneCapacityRow}>
      {([{ name: 'あか', value: diagram.first, color: '#dc7564' },
         { name: 'あお', value: diagram.second, color: '#5796d0' }] as const).map(cup =>
        <View key={cup.name} testID={'grade-one-capacity-' + cup.name}
          style={[styles.gradeOneCapacityItem, tight && { gap: 2 }]}
          accessible accessibilityLabel={cup.name + 'の ' + vessel}>
          <Text style={[styles.gradeOneCupLabel, tight && { fontSize: 15 }]}>{cup.name}</Text>
          <View style={[styles.gradeOneCup, tight && { height: 58, width: 66 }]}>
            <View style={{ height: cup.value * (tight ? 9 : 12), backgroundColor: cup.color,
              borderBottomLeftRadius: 7, borderBottomRightRadius: 7, width: '100%' }}/>
          </View>
        </View>)}
    </View>
  </View>;
}

function UnframedRow({ count, thing }: { count: number; thing?: string }) {
  const wide = useGameViewport().width >= 700;
  const tile = wide ? 34 : 26;
  const fontSize = wide ? 26 : 21;
  return (
    <View testID="unframed-ten-row" accessible accessibilityLabel={`${count}こ`}
      style={{ flexDirection: 'row', flexWrap: 'nowrap', justifyContent: 'center', alignItems: 'center', alignSelf: 'center', gap: wide ? 5 : 3, paddingVertical: 6 }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ width: tile, height: tile, alignItems: 'center', justifyContent: 'center' }}>
          {thing
            ? <Text style={{ fontSize, lineHeight: Math.ceil(fontSize * 1.25) }}>{thing}</Text>
            : <View style={[styles.cell, styles.blue, { width: tile - 4, height: tile - 4, borderRadius: (tile - 4) / 2 }]} />}
        </View>
      ))}
    </View>
  );
}

const pictureGraphLabelIcon = (label: string) => {
  const name = rubyBase(label);
  return name === 'かご' ? '🧺' : name === 'おさら' ? '🥣' : undefined;
};

function PictureGraph({diagram,numbered,compact}:{diagram:Extract<BankDiagram,{kind:'gradeOnePictureGraph'}>;numbered:boolean;compact:boolean}) {
  const most=Math.max(1,...diagram.rows.map(row=>row.count));
  const viewport=useGameViewport().width;
  // On a phone the names are set a little smaller so that the pictures can be larger (owner, 2027-01-01).
  const labelSize=viewport<600?15:18;
  const hasLabelIcon=diagram.rows.some(row=>Boolean(pictureGraphLabelIcon(row.label)));
  const iconSize=labelSize+6;
  const iconRoom=hasLabelIcon?Math.ceil(iconSize*1.4)+6:0;
  const [nameWidth,setNameWidth]=useState(0);
  const labelWidth=Math.max(nameWidth,Math.max(...diagram.rows.map(row=>rubyBase(row.label).length))*(labelSize+4)+4+iconRoom);
  const [measured,setMeasured]=useState<number>();
  // Icon size from the row with the most pictures, fitted to the card itself:
  // 28 is the card padding (16 when compact), 12 the gap after the label, 3 the gap between icons.
  // Under a clock the names stay beside smaller pictures: names on their own lines double the height
  // and the whole figure then shrinks to nothing (owner, 2027-01-02, e1.t20).
  const padding=compact?16:28;
  const card=measured??Math.min(viewport,600)-110;
  // An emoji is a little wider than 1.35 of its size, which would push the last one to a new line.
  const fit=(room:number)=>Math.floor((room-(most-1)*3)/most/1.4);
  const stacked=fit(card-padding-8-labelWidth)<(compact?13:18);
  // The pictures are as large as the room allows.
  const size=Math.max(8,Math.min(viewport<600?34:44,fit(stacked?card-padding:card-padding-8-labelWidth)));
  return <View testID="grade-one-picture-graph" style={[styles.gradeOneVisual,compact&&styles.compactVisual]}
    onLayout={event=>{
      const width=Math.round(event.nativeEvent.layout.width);
      if(width>0 && width!==measured) setMeasured(width);
    }}>
    {/* The graph as a whole is in the middle; its rows keep one left edge, so lengths compare. */}
    <View style={[styles.gradeOneGraph,stacked&&styles.gradeOneGraphStacked,compact&&styles.compactGraph]}>
    {diagram.rows.map(row=>{
      const icon=pictureGraphLabelIcon(row.label);
      return <View key={row.label} style={[styles.gradeOneGraphRow,stacked&&styles.graphRowStacked]}
        accessible accessibilityLabel={rubyReading(row.label)+'の え'}>
        {hasLabelIcon ? <View style={{flexDirection:'row',alignItems:'center',gap:4,minWidth:labelWidth,flexShrink:0}}
          onLayout={event=>{const wide=Math.ceil(event.nativeEvent.layout.width); if(wide>labelWidth+1) setNameWidth(wide);}}>
          {icon && <Text style={{fontSize:iconSize,lineHeight:Math.ceil(iconSize*1.25)}}>{icon}</Text>}
          <Text style={[styles.gradeOneGraphLabel,oneLine,{width:'auto',fontSize:labelSize}]}>{ruby(row.label)}</Text>
        </View> : <Text style={[styles.gradeOneGraphLabel,oneLine,{width:'auto',minWidth:labelWidth,flexShrink:0,fontSize:labelSize}]}
          onLayout={event=>{const wide=Math.ceil(event.nativeEvent.layout.width); if(wide>labelWidth+1) setNameWidth(wide);}}>{ruby(row.label)}</Text>}
        <View style={[styles.gradeOneGraphPictures,stacked?styles.graphPicturesStacked:{flexGrow:0,flexShrink:0,flexBasis:'auto',flexWrap:'nowrap'}]}>
          {Array.from({length:row.count},(_,i)=>{
            const tint=tintedCountingMark(row.label,row.token);
            const Mark=row.token==='candy'?CandyMark:row.token==='star'?StarMark:undefined;
            // The made colored icon on the web; the drawn mark only where the icon font is not there.
            if(tint && Mark && !(tint.icon && Platform.OS==='web')) return <View key={i} style={{alignItems:'center'}}><Mark size={size} color={tint.color}/>
              {numbered && <Text style={{fontSize:Math.max(12,size*0.55),color:'#162d48',fontWeight:'800'}}>{i+1}</Text>}</View>;
            const picture=<Text style={{fontSize:size,lineHeight:Math.ceil(size*1.3),color:tint?.color}}>
              {(Platform.OS==='web' ? tint?.icon : undefined) ?? tint?.glyph ?? tokenArt[row.token][0]}</Text>;
            return <View key={i} style={{alignItems:'center'}}>
              {picture}
              {numbered && <Text style={{fontSize:Math.max(12,size*0.55),color:'#162d48',fontWeight:'800'}}>{i+1}</Text>}
            </View>;
          })}
        </View>
      </View>;
    })}
    </View>
  </View>;
}

// Drawn, not typed: some devices show a star character as the yellow emoji whatever its color.
function StarMark({ size, color }: { size: number; color: string }) {
  return <SvgXml width={size*1.25} height={size*1.25} xml={'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="'+color+'">'
    + '<path d="m16 2 4.1 9.2 10 1-7.5 6.7 2.2 9.8L16 23.6 7.2 28.7l2.2-9.8L1.9 12.2l10-1z"/></svg>'}/>;
}

// A candy named by a color keeps the shape of a candy (the emoji cannot be recolored).
function CandyMark({ size, color }: { size: number; color: string }) {
  return <SvgXml width={size*1.25} height={size*1.25} xml={'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="'+color+'">'
    + '<path d="M9 16 1 9v14zM23 16 31 9v14z"/><circle cx="16" cy="16" r="9"/>'
    + '<path d="M11 14c2-4 7-4 9-1" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>'}/>;
}

export function TenFrame({ first, second, third = 0, red = false, numbered = false, crossed = false, oneColor = false, thing, blocks = false, bare = false }: { first: number; second: number; third?: number; red?: boolean; numbered?: boolean; crossed?: boolean; oneColor?: boolean; thing?: string; blocks?: boolean; bare?: boolean }) {
  const count = first + second + third;
  const dot = useGameViewport().width >= 700 ? (thing ? 34 : 28) : (thing ? (count > 10 ? 21 : 25) : 21);
  const label = oneColor ? `まる ${count}こ。そのうち ${second}こに ✕。1つの わくは 10こ。` : third > 0 ? `あかの たま ${first}こ、あおの たま ${second}こ、きいろの たま ${third}こ。`
    : second > 0
    ? 'あおの まる ' + first + 'こ、きいろの まる ' + second + 'こ。1つの わくは 10こ。'
    : (red ? 'あかの まる ' : 'あおの まる ') + first + 'こ。1つの わくは 10こ。';
  return (
    <View accessible accessibilityLabel={label} style={[styles.frames,{alignSelf:'center'}]}>
      {Array.from({ length: count > 10 ? 2 : 1 }, (_, frame) => (
        <View key={frame} style={[styles.frame,bare&&styles.bareFrame]}>
          {[0, 1].map(row => (
            <View key={row} style={styles.frameRow}>
              {Array.from({ length: 5 }, (_, col) => {
                const index = frame * 10 + row * 5 + col;
                const gold = index < count && !(index < first) && !(third && index < first + second);
                // An empty place is a bare square of the grid. A white circle there
                // was read as one more circle to count.
                return <View key={col} style={[styles.slot,{width:dot+6,height:dot+6},bare&&styles.bareSlot]}>
                  {index < count && thing ? <View style={[styles.thing,{width:dot+3,height:dot+3},
                    // The ring keeps the color that tells the groups apart.
                    {borderColor:index < first ? (third || red ? '#c54a40' : '#244b97') : index < first + second ? (third || oneColor ? '#244b97' : '#d99a2b') : '#d99a2b'},
                    gold && !oneColor && styles.thingGold]}>
                    <Text style={[{fontSize:dot*0.68,lineHeight:dot*0.9},crossed && gold && styles.thingGone]}>{thing}</Text>
                    {crossed && gold && <Text style={[styles.thingCross,{fontSize:dot*0.55,lineHeight:dot*0.7}]}>✕</Text>}
                    {numbered && !(crossed && gold) && <Text style={styles.thingNumber}>{index+1}</Text>}
                  </View> : index < count && <View style={[
                    styles.cell,
                    {width:dot,height:dot,borderRadius:blocks ? 3 : dot/2},
                    index < first ? (third || red ? styles.red : styles.blue)
                      : index < first + second ? (third || oneColor ? styles.blue : styles.gold)
                        : styles.gold,
                  ]}>
                    {(numbered || (crossed && gold)) &&
                      <Text style={[styles.cellNumber,{fontSize:dot*0.55},gold&&!oneColor&&styles.cellNumberOnGold]}>{crossed && gold ? '✕' : index+1}</Text>}
                  </View>}
                </View>;
              })}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function WrittenSolution({ steps, kana }: { steps: readonly SolutionStep[]; kana?: boolean }) {
  return <View style={styles.details}>
    {steps.some(step => step.equations?.length) && <Text accessibilityRole="header" style={styles.modelTitle}>{kana ? 'こたえの かきかた' : '記述式の模範解答'}</Text>}
    {steps.map((step, index) => (
    <View key={step.title} style={styles.step}>
      <Text accessibilityRole="header" style={[styles.title,wholeWords]}>{index + 1}．{ruby(step.title)}</Text>
      <MathText value={step.body} style={[styles.body,wholeWords]} />
      {!!step.equations?.length && <View style={styles.equations}>
        {step.equations.map((latex, i) => <MathDisplay key={i} latex={latex} />)}
      </View>}
    </View>
  ))}</View>;
}

export function WorkedSolution({ question, wrongAnswer, kana }: { question: BankQuestion; wrongAnswer?: string; kana?: boolean }) {
  const reason = wrongAnswer === undefined ? undefined : mistakenReason(question, wrongAnswer);
  const figure = question.solutionFigure ?? question.diagram;
  return (
    <View style={styles.details}>
      {reason && <MathText value={reason} style={[styles.reason,wholeWords]} />}
      {figure && !(figure.kind==='countingBoard' && figure.guide) &&
        <QuestionDiagram diagram={figure} phase="solution" story={question.question} />}
      <WrittenSolution kana={kana} steps={question.steps} />
    </View>
  );
}

const styles = StyleSheet.create({
  countingNoPlate:{width:'100%'},
  hiddenCupRow:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,paddingTop:2},
  hiddenCupIcon:{fontSize:38,lineHeight:44},
  hiddenCupUnknown:{fontSize:24,fontWeight:'900',color:'#a34d1e'},
  boxHeadingWrap:{alignItems:'center',gap:4},
  boxHeadingRow:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4},
  boxHeadingIcon:{fontSize:18,lineHeight:22},
  skewer:{position:'absolute',left:0,right:0,top:'50%',marginTop:-2,height:4,borderRadius:2,backgroundColor:'#c9a27e'},
  sharePlates:{flexDirection:'row',justifyContent:'center',gap:12,flexWrap:'wrap'},
  sharePlate:{width:112,height:46,borderRadius:'50%' as unknown as number,backgroundColor:'#ffffff',borderWidth:9,borderBottomWidth:12,borderColor:'#8fb0e6'},
  aloneGroup:{alignItems:'center'},
  namedPlateRow:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8},
  compactRow:{flexDirection:'row',alignItems:'center',gap:4,paddingVertical:1,minHeight:0},
  compactCell:{flex:1,width:'auto'},
  compactPlate:{paddingVertical:0,borderBottomWidth:4},
  countingPlate:{width:'100%',alignSelf:'center',alignItems:'center',paddingHorizontal:14,paddingVertical:6,
    backgroundColor:'#ffffff',borderColor:'#a9bbd8',borderWidth:3,borderBottomWidth:8,borderRadius:999},
  countingNumber:{fontSize:20,color:'#162d48',fontWeight:'800'},
  cellNumber:{color:'#ffffff',fontWeight:'900'},
  cellNumberOnGold:{color:'#3d3320'},
  gradeOneVisual:{width:'100%',minWidth:0,backgroundColor:'#edf4ff',padding:14,borderRadius:14,gap:12},
  compactVisual:{padding:8},
  compactGraph:{gap:2},
  gradeOneVisualTitle:{fontSize:18,fontWeight:'900',color:'#233f68',textAlign:'center'},
  gradeOneNumberLine:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:3},
  gradeOneNumberCell:{flex:1,minWidth:0,alignItems:'center',justifyContent:'center',
    borderBottomColor:'#334568',borderBottomWidth:3,paddingVertical:10},
  numberLineWrapped:{flexWrap:'wrap',rowGap:10},
  numberCellWrapped:{flexGrow:0,flexBasis:'22%'},
  numberTextWrapped:{fontSize:18},
  // One line height for every cell, so the larger ？ does not push its underline down.
  gradeOneNumberText:{fontWeight:'900',fontSize:21,lineHeight:34,color:'#253b66'},
  gradeOneUnknown:{color:'#a34d1e',fontSize:28},
  gradeOneShapesRow:{flexDirection:'row',justifyContent:'center',alignItems:'center',gap:8,flexWrap:'wrap'},
  gradeOneShapesTower:{flexDirection:'column'},
  gradeOneShape:{fontSize:48,lineHeight:58,color:'#355a96',textAlign:'center'},
  gradeOneCapacityRow:{flexDirection:'row',gap:20,justifyContent:'center'},
  gradeOneCapacityItem:{alignItems:'center',gap:4,minWidth:90},
  gradeOneSource:{fontSize:28,color:'#293f61',fontWeight:'900',minWidth:90,textAlign:'center'},
  gradeOneCupLabel:{fontSize:20,fontWeight:'900',color:'#243e66'},
  gradeOneCup:{width:76,height:76,borderColor:'#526d8c',borderWidth:4,
    borderTopWidth:0,borderBottomLeftRadius:13,borderBottomRightRadius:13,
    backgroundColor:'#fffefa',justifyContent:'flex-end',overflow:'hidden'},
  gradeOneGraph:{alignSelf:'center',maxWidth:'100%',gap:8},
  gradeOneGraphStacked:{alignSelf:'center',alignItems:'flex-start'},
  gradeOneGraphRow:{flexDirection:'row',alignItems:'center',gap:8,minWidth:0},
  gradeOneGraphLabel:{width:60,fontSize:18,fontWeight:'900',color:'#233f68'},
  gradeOneGraphPictures:{flexDirection:'row',flexWrap:'wrap',gap:3,flex:1,minWidth:0},
  graphRowStacked:{flexDirection:'column',alignItems:'flex-start',gap:2},
  graphPicturesStacked:{flex:0,alignSelf:'stretch'},
  gradeOneGraphIcon:{fontSize:30,lineHeight:39},
  splitScene:{width:'100%',padding:6,borderRadius:14,backgroundColor:'#edf4ff',gap:2},
  splitWhole:{gap:0,alignItems:'center',padding:4,borderRadius:11,backgroundColor:'#fff9e9'},
  splitHeading:{fontSize:18,fontWeight:'900',color:'#243f6b',textAlign:'center'},
  splitTokens:{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:3,minHeight:30},
  splitToy:{fontSize:27,lineHeight:32,textAlign:'center'},
  splitArrow:{fontSize:18,fontWeight:'900',textAlign:'center',color:'#324f85'},
  splitBoxes:{flexDirection:'row',gap:10,alignItems:'stretch'},
  splitBox:{flex:1,minWidth:0,minHeight:64,gap:2,alignItems:'center',padding:4,
    borderRadius:12,borderWidth:2,borderColor:'#b9cbe2',backgroundColor:'#fff9e9'},
  splitBoxLabel:{fontSize:17,fontWeight:'900',color:'#273f67',textAlign:'center'},
  splitUnknown:{fontSize:34,lineHeight:38,color:'#243f6b',fontWeight:'900',textAlign:'center'},
  magnitudeScene:{width:'100%',maxWidth:420,alignSelf:'center',padding:16,
    backgroundColor:'#edf4ff',borderRadius:14,gap:18},
  magnitudeRow:{flexDirection:'row',alignItems:'center',justifyContent:'center',minHeight:80,gap:14},
  magnitudeTrack:{minWidth:0},
  magnitudeLabel:{width:55,flexShrink:0,color:'#27335c',fontWeight:'900',fontSize:22},
  magnitudeShape:{borderWidth:1,borderColor:'#243d65'},
  stackedCountingGroups:{gap:8},
  stackedCountingGroup:{gap:5},
  placeBox:{borderWidth:2,borderColor:'#8297b0',borderRadius:10,backgroundColor:'#fff9e9',padding:8},
  sideBySideCountingGroups:{flexDirection:'row',alignItems:'stretch',gap:8},
  sideBySideCountingGroup:{flex:1,minWidth:0,gap:5,padding:5,borderRadius:9,
    backgroundColor:'#fff9e9',borderWidth:1,borderColor:'#c8d4e2'},
  verticalPositionCountingGroups:{gap:12,alignItems:'center',paddingVertical:5},
  verticalPositionCountingGroup:{width:'100%',maxWidth:340,alignItems:'center',
    padding:10,gap:5,borderRadius:12,borderWidth:1,borderColor:'#c8d4e2',
    backgroundColor:'#fff9e9'},
  // Same visual plate for 0, 1 and 2. Never print the answer on the plate.
  plateCountScene:{width:'100%',minHeight:170,alignItems:'center',justifyContent:'center',paddingVertical:12},
  plateCountOuter:{width:208,height:132,borderWidth:6,borderRadius:80,borderColor:'#8297b0',
    backgroundColor:'#e3edf7',justifyContent:'center',alignItems:'center'},
  plateCountInner:{width:165,height:94,borderWidth:3,borderRadius:65,
    borderColor:'#b2c5d9',backgroundColor:'#fff8e8',flexDirection:'row',
    justifyContent:'center',alignItems:'center',gap:8},
  plateCountToy:{fontSize:40,lineHeight:55,textAlign:'center'},
  emptyPlateScene:{width:'100%',minHeight:152,alignItems:'center',justifyContent:'center',gap:8,paddingVertical:10},
  emptyPlateOuter:{width:'100%',maxWidth:158,height:95,borderWidth:5,borderRadius:65,borderColor:'#8297b0',
    backgroundColor:'#e3edf7',justifyContent:'center',alignItems:'center'},
  emptyPlateInner:{width:'72%',height:60,borderWidth:3,borderRadius:50,
    borderColor:'#b2c5d9',backgroundColor:'#fff8e8'},
  emptyPlateCaption:{fontSize:17,lineHeight:23,color:'#293f61',fontWeight:'900',textAlign:'center',...({wordBreak:'keep-all',overflowWrap:'anywhere'} as object)},
  transfer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  group: { minWidth: 108, padding: 6, gap: 5, backgroundColor: '#eef3ff', borderRadius: 8 },
  bundles: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, maxWidth: 160 },
  bundle: { backgroundColor: '#244b97', borderRadius: 4, alignItems: 'center', width: 28, paddingVertical: 4 },
  bundleThing:{fontSize:16,lineHeight:20},
  bundleLabel: { color: '#fff', fontWeight: '700' },
  groupLabel: { color: '#243458', fontWeight: '700', fontSize: 13 },
  looseBalls: { flexDirection: 'row', gap: 3, flexWrap: 'wrap', maxWidth: 98 },
  frames: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  slot: { alignItems:'center', justifyContent:'center', borderWidth: 0.5, borderColor: '#9aa8c8' },
  frame: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#b7c2df', borderRadius: 8, padding: 5 },
  frameRow: { flexDirection: 'row' },
  cell: { alignItems:'center', justifyContent:'center', width: 17, height: 17, borderWidth: 1, borderColor: '#8e9abc', borderRadius: 9 },
  bareFrame: { backgroundColor:'transparent', borderWidth:0, padding:0 },
  bareSlot: { borderWidth:0 },
  plate: { alignSelf:'center', maxWidth:'100%', paddingHorizontal:16, paddingVertical:5, borderRadius:999, backgroundColor:'#f4f7fd', borderWidth:3, borderBottomWidth:8, borderColor:'#5b86d6' },
  plateWell: { alignItems:'center', paddingHorizontal:14, paddingVertical:3, borderRadius:999, backgroundColor:'#ffffff', borderWidth:2, borderStyle:'dotted', borderColor:'#5b86d6' },
  thing: { alignItems:'center', justifyContent:'center', borderWidth:2, borderRadius:999, backgroundColor:'#ffffff' },
  looseThing: { width:28, height:28, borderColor:'#d99a2b' },
  looseThingText: { fontSize:17, lineHeight:23 },
  looseBlock: { borderRadius:3 },
  thingGold: { backgroundColor:'#ffe7b0' },
  thingGone: { opacity:0.75 },
  thingCross: { position:'absolute', right:-3, bottom:-5, color:'#c0271b', fontWeight:'900' },
  thingNumber: { position:'absolute', right:-3, bottom:-4, minWidth:13, paddingHorizontal:1, borderRadius:7, overflow:'hidden', backgroundColor:'#162d48', color:'#ffffff', fontSize:10, fontWeight:'900', textAlign:'center' },
  blue: { backgroundColor: '#244b97', borderColor: '#244b97' },
  red: { backgroundColor: '#c54a40', borderColor: '#78261e' },
  gold: { backgroundColor: '#efb857', borderColor: '#885517' },
  details: { gap: 12, paddingTop: 8, minWidth: 0 },
  equations: { alignSelf: 'stretch', minWidth: 0, gap: 6, padding: 9, backgroundColor: '#eef3ff', borderRadius: 8 },
  step: { gap: 4, borderTopWidth: 1, borderColor: '#c5cbd8', paddingTop: 8 },
  title: { color: '#243458', fontSize: 16, fontWeight: '800' },
  modelTitle: { color: '#243458', fontSize: 20, fontWeight: '900' },
  body: { color: '#263659', fontSize: 17, lineHeight: 25 },
  reason: { color: '#823b36', fontSize: 17, lineHeight: 25, fontWeight: '700' },
});
