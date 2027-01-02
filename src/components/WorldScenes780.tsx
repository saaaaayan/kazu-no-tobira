import { PlayerNameTag } from './PlayerName';
import { ruby } from './Ruby';
import { rubyReading } from '../domain/ruby';
import { useEffect, useState } from 'react';
import { gradeOneKana } from '../domain/gradeOneKana';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useGameViewport } from './ScreenSizeFrame';
import Svg, {Circle,Defs,G,LinearGradient,Path,Rect,Stop,Text as SvgText} from 'react-native-svg';
import { CompanionAvatar } from './AdventureCompanion';
import { WorldMapViewport } from './WorldMapViewport';
import { ProgressiveWorldMapArt } from './ProgressiveWorldMapArt';
import { hasGeneratedWorldQuestions, isPlannedIsland, stageCounts, worldIslands, type WorldGrade, type WorldStage } from '../domain/worldCatalog';
import { hasPremium, type Entitlement } from '../domain/accessPlan';
import { gradeProgress, isIslandUnlocked } from '../domain/worldProgress';
import { worldStageAction, type PlayMode } from '../domain/playMode';
import { checkpointsFor, stageDisplayTitle, stageLabels, type Checkpoint } from '../domain/stageStructure';
import { PRESCHOOL_MAP_TITLE_INSET, compactIslandStageMap, islandCheckpointLayout, preschoolStageLabelLayout, islandStageLayout } from '../domain/worldMapLayout';
import { approvedWorldMapAreaNames } from '../domain/approvedWorldMap';
import { cloudFreeIslands } from '../domain/worldMapClouds';
import { responsiveWorldMapForWidth, responsiveWorldMapImageUrl, responsiveWorldMapGradeLabels } from '../domain/responsiveWorldMap';
import { hasStageBank } from '../domain/questionBank';
import { hasDevDraftRound } from '../domain/devDrafts';
import type { Progress } from '../domain/progress';
import { lessonStatus, unitLessons, type UnitLesson } from '../domain/unitLessons';
import { stageLessonFor } from '../domain/stageLessons';
import { featureAccess } from '../domain/accessPlan';
import {islandHasQuestions, stageHasQuestions, learnerStageAvailable, learnerIslandAvailable, learnerCheckpointAvailable, learnerExamAvailable, checkpointPassed } from '../domain/trialEntry';
import { CHECK_GRADES, EXAM_GRADES, roundSize } from '../domain/serverStages';

const EXAM_GAP=76;
import {stageMapState,stageMapPalette,stageMapStates,checkpointMapState} from '../domain/stageMapState';
import { uiPreviewSampleKind } from '../domain/uiPreviewRound';
import { stageCategoryName, stageRowCategoryName } from '../domain/islandCurriculumView';
import { preschoolStageMapInfo } from '../domain/preschoolStageMapInfo';
import { gradeOnePreviewStageInfo } from '../domain/gradeOnePreviewCurriculum';

import { IslandCurriculumPanel } from './IslandCurriculumPanel';
import { PreschoolPixelTerrain, ToyPixelTerrain } from './PreschoolPixelTerrain';
import { isStandardPixelIsland, standardPixelIslandConfig, islandPixelPalette } from '../domain/standardPixelIslandMap';
import { sharedIslandStageMapInfo } from '../domain/sharedIslandStageMapInfo';
import { SharedThemedPixelTerrain, IslandThemeStamp } from './SharedThemedPixelTerrain';

const legacy = new Set(['e1.forest','e1.bridge','e1.tower']);

function measuredWidth(width: number) {
  return Math.max(244, width || 360);
}

/** Muted 8-bit paw stamps: no emoji font differences, gradients or glitter. */
function PreschoolPawStamp({flipped=false,compact=false}:{
  flipped?:boolean;compact?:boolean;
}) {
  const shade='#9b8b77';
  return <Svg testID={flipped?'preschool-title-paw-right':'preschool-title-paw-left'}
    accessible={false} width={compact?17:23} height={compact?17:23} viewBox="0 0 24 24">
    <G transform={flipped?'translate(24 0) scale(-1 1)':undefined} fill={shade}>
      {/* Four small toe pads, kept separate from the larger stitched paw pad. */}
      <Rect x={2} y={8} width={4} height={5}/>
      <Rect x={7} y={3} width={4} height={6}/>
      <Rect x={14} y={3} width={4} height={6}/>
      <Rect x={19} y={8} width={4} height={5}/>
      <Rect x={8} y={12} width={9} height={8}/>
      <Rect x={6} y={15} width={13} height={4}/>
    </G>
  </Svg>;
}

function ToyBlockStamp({flipped=false,compact=false}:{flipped?:boolean;compact?:boolean}){
  return <Svg testID={flipped?'toy-title-block-right':'toy-title-block-left'}
    accessible={false} width={compact?17:23} height={compact?17:23} viewBox="0 0 24 24">
    <G transform={flipped?'translate(24 0) scale(-1 1)':undefined}>
      <Rect x={2} y={9} width={10} height={11} fill="#c99981" stroke="#344454" strokeWidth={1.5}/>
      <Rect x={12} y={4} width={9} height={16} fill="#b88974" stroke="#344454" strokeWidth={1.5}/>
      <Rect x={4} y={4} width={6} height={5} fill="#ddc68e"/>
    </G>
  </Svg>;
}

export function WorldMap780({ progress, mode, access, onGrade, onTitles, onHome, preview = false, learnerStartGrade, hideTitles = false }: {
  progress: Progress; mode: PlayMode; access: Entitlement;
  onGrade: (grade: WorldGrade) => void; onTitles: () => void; onHome:()=>void; preview?: boolean; learnerStartGrade?:string; hideTitles?: boolean;
}) {
  const [width,setWidth]=useState(0);
  const {width:viewportWidth,height:viewportHeight}=useGameViewport();
  const [discoveryReady,setDiscoveryReady]=useState(false);
  const [loadedMap,setLoadedMap]=useState<string>('');
  const map=responsiveWorldMapForWidth(viewportWidth,viewportHeight);
  const compact=map.key==='mobile';
  const measuredWidth=width||Math.min(compact?650:1200,Math.max(1,viewportWidth-16));
  const imageWidth=measuredWidth;
  const imageHeight=Math.round(imageWidth*map.height/map.width);
  // Keep the atlas in the same content column as the other forms.
  const testing=mode==='test';
  const stats=worldIslands.map(grade=>gradeProgress(progress,grade.id));
  const available=worldIslands.map(grade=>learnerStartGrade ? learnerIslandAvailable(progress,learnerStartGrade,grade.id) : preview || (!isPlannedIsland(grade.id) &&
    (grade.id!=='sage'||hasPremium(access)) && (testing||isIslandUnlocked(progress,grade.id))));
  const current=testing?-1:available.findIndex((open,index)=>open&&worldIslands[index].id!=='sage'&&stats[index].regularCleared<50);
  const islandAction=(grade:WorldGrade,index:number)=>{
    if(learnerStartGrade)return available[index]?'ぼうけんへ':'まだ とじている';
    if(preview)return '地図をみる';
    if(isPlannedIsland(grade.id))return '教材を準備中';
    if(grade.id==='sage'&&!hasPremium(access))return 'プレミアム限定';
    if(testing)return '自由にプレイ';
    if(index===current)return 'つぎの目的地';
    return available[index]?'ぼうけんへ':'未解放・地図をみる';
  };
  return <View style={styles.screen}>
    {/* The approved map already includes its own title. Keep the navigation
        and action hint in one compact, wrapping row on all screen sizes. */}
    <View style={styles.worldMapControls} testID="world-map-navigation">
      <Pressable accessibilityRole="button" onPress={onHome} style={styles.back}>
        <Text style={styles.backText}>‹ トップへ もどる</Text>
      </Pressable>
      <PlayerNameTag/>
      <Text style={styles.worldMapHint}>しまを えらんでね</Text>
    </View>
    <View style={[styles.atlas,{height:imageHeight},{width:'100%',alignSelf:'center'},compact&&styles.portraitAtlas]} onLayout={event=>{
      const next=Math.round(event.nativeEvent.layout.width);
      if(next>0&&next!==width)setWidth(next);
    }}>
      <WorldMapViewport zoomed={false} imageWidth={imageWidth} imageHeight={imageHeight}>
        <View style={{width:imageWidth,height:imageHeight}}>
          {Platform.OS==='web' ? <ProgressiveWorldMapArt key={map.key} mapKey={map.key} uri={responsiveWorldMapImageUrl(map)} width={imageWidth} height={imageHeight} available={learnerStartGrade?available:worldIslands.map(()=>true)} revealed={cloudFreeIslands(available,Boolean(learnerStartGrade),Boolean(progress.allOpen))} startGrade={learnerStartGrade??'guest'} onReady={ready=>{setDiscoveryReady(ready);setLoadedMap(ready?map.key:'');}}/> : <Image key={map.key} source={{uri:responsiveWorldMapImageUrl(map)}} resizeMode="contain"
            accessibilityLabel="16エリアを描いた、手書き風のファンタジー世界地図"
            onLoad={()=>setLoadedMap(map.key)} onError={()=>setLoadedMap('')} style={{width:imageWidth,height:imageHeight}} />}
          {worldIslands.map((grade,index)=>{
            if(loadedMap!==map.key)return null;
            if(learnerStartGrade&&(!available[index]||!discoveryReady))return null;
            const spot=map.hotspots[index];
            const label=islandAction(grade,index);
            // All grade labels are painted into the approved map; hit targets cover both plaques.
            const plaqueWidth=spot.width;
            const plaqueHeight=spot.height;
            return <Pressable key={grade.id} testID={'approved-world-island-'+grade.id}
              accessibilityRole="button"
              accessibilityLabel={String(index+1).padStart(2,'0')+' '+responsiveWorldMapGradeLabels[index]+' '+approvedWorldMapAreaNames[index]+'、'+label}
              disabled={Boolean(learnerStartGrade)&&!available[index]}
              accessibilityState={{disabled:Boolean(learnerStartGrade)&&!available[index]}}
              onPress={()=>onGrade(grade)}
              style={({pressed})=>[styles.approvedMapTarget,{
                left:imageWidth*(spot.x-plaqueWidth/2),
                top:imageHeight*(spot.y-plaqueHeight/2),
                width:imageWidth*plaqueWidth,
                height:imageHeight*plaqueHeight,
              },pressed&&styles.approvedMapTargetPressed]}>
              </Pressable>;
          })}
        </View>
      </WorldMapViewport>
    </View>
    {!testing&&!hideTitles&&<Pressable accessibilityRole="button" onPress={onTitles} style={styles.book}>
      <Text style={styles.bookText}>しょうごう ずかんを みる</Text>
    </Pressable>}
  </View>;
}

/** Every island shares the approved preschool stage/path geometry.
 * The two approved child-island silhouettes are preserved, while the other
 * fourteen use a palette-driven pixel terrain with collision-safe landmarks.
 */
function IslandTerrain({width,height,positions,grade,next}:{
  width:number;height:number;positions:readonly {x:number;y:number}[];
  grade:WorldGrade;next:number;
}){
  if(grade.id==='preschool')
    return <PreschoolPixelTerrain width={width} height={height}
      positions={positions} grade={grade} next={next}/>;
  if(grade.id==='e1')
    return <ToyPixelTerrain width={width} height={height}
      positions={positions} grade={grade} next={next}/>;
  return <SharedThemedPixelTerrain width={width} height={height}
    positions={positions} grade={grade} next={next}/>;
}

function stageText(stage:WorldStage):string {
  if (stage.gradeId === 'sage' && stage.order === 49) return '♜50';
  if (stage.gradeId === 'sage' && stage.kind === 'normal' && (stage.order+1)%5 === 0) return '◇' + (stage.order+1);
  if(stage.kind==='normal') return String(stage.order+1).padStart(2,'0');
  if(stage.kind==='extra') return (stage.gradeId==='e1'?'し':'試')+Number(stage.id.slice(stage.id.lastIndexOf('.')+2));
  return (stage.gradeId==='e1'?'で':'伝')+Number(stage.id.slice(-2));
}

/** An embossed gold medal; the stage number is kept above this decoration. */
function PerfectMedal({stageId}:{stageId:string}){
  const gradientId='medal-'+stageId.replace(/[^a-zA-Z0-9_-]/g,'-');
  return <View pointerEvents="none" accessible={false} style={styles.medalFace}>
    <Svg width="100%" height="100%" viewBox="0 0 56 56">
      <Defs>
        <LinearGradient id={gradientId} x1="12%" y1="0%" x2="88%" y2="100%">
          <Stop offset="0%" stopColor="#fff8c9"/>
          <Stop offset="24%" stopColor="#ffe381"/>
          <Stop offset="49%" stopColor="#dca83b"/>
          <Stop offset="69%" stopColor="#fff1a6"/>
          <Stop offset="100%" stopColor="#c78b23"/>
        </LinearGradient>
      </Defs>
      <Circle cx={28} cy={28} r={27.5} fill={'url(#'+gradientId+')'}/>
      <Circle cx={28} cy={28} r={25.5} fill="none" stroke="#fff5bf" strokeWidth={2}/>
      <Circle cx={28} cy={28} r={21.8} fill="#fff0ab" stroke="#b47a22" strokeWidth={1.2}/>
      <Path d="M8 22 A21 21 0 0 1 26 7" stroke="#fffbe5" strokeWidth={2} strokeLinecap="round" fill="none"/>
      <Path d="M29 49 A21 21 0 0 0 48 31" stroke="#a96e1d" strokeWidth={1.5} strokeLinecap="round" fill="none"/>
    </Svg>
  </View>;
}

/** Thick vector symbols remain legible on dark scenery at small phone sizes. */
function StageAchievementBadge({perfect}:{perfect:boolean}){
  return <View pointerEvents="none" accessible={false} style={[styles.achievementBadge,perfect?styles.pinStar:styles.pinCheck]}>
    <Svg width="100%" height="100%" viewBox="0 0 32 32">
      <Circle cx={16} cy={16} r={15} fill={perfect?'#805214':'#214e86'} stroke="#fffdf2" strokeWidth={2}/>
      {perfect
        ? <Path d="M16 5.5 L19.2 12.3 L26.8 13.3 L21.3 18.5 L22.7 26 L16 22.5 L9.3 26 L10.7 18.5 L5.2 13.3 L12.8 12.3 Z" fill="#ffdf65" stroke="#fff1a3" strokeWidth={1.2} strokeLinejoin="round"/>
        : <Path d="M8 16 L13.5 21.5 L24 10.5" fill="none" stroke="#ffffff" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round"/>}
    </Svg>
  </View>;
}

/** A folded-corner test sheet with ruled questions, answer boxes and a pencil.
 * The small vector artwork remains crisp at every map scale. */
function CheckpointPaper({state,number}:{state:keyof typeof stageMapPalette;number:number}){
  const ink=state==='locked'?'#65727e':state==='current'?'#9b5b22':state==='cleared'?'#285b96':'#9e681c';
  const paper=state==='locked'?'#edf0ef':state==='current'?'#fff3d4':state==='cleared'?'#edf6ff':'#fff4cd';
  const ribbon=state==='locked'?'#66727e':state==='current'?'#b36a2e':state==='cleared'?'#356da9':'#a16a20';
  // The artwork AND every label share a single coordinate system. No nested
  // text boxes, flex shrinking, line clamps or platform-dependent line heights.
  return <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%" viewBox="0 0 72 72" accessible={false}>
      <Path d="M5 5 H59 L71 16 V71 H5 Z" fill={ink} opacity={.24}/>
      <Path d="M2 2 H59 L69 12 V69 H2 Z" fill={paper} stroke={ink} strokeWidth={2} strokeLinejoin="round"/>
      <Path d="M59 2 V12 H69" fill="none" stroke={ink} strokeWidth={1.3} strokeLinejoin="round"/>
      <Path d="M6 35 H65" stroke="#bd8274" strokeWidth={1.2}/>
      {[39,47].map(y=><G key={y}><Rect x={8} y={y} width={4.5} height={4.5} fill="none" stroke={ink} strokeWidth={.9}/><Path d={`M16 ${y+1} H49 M16 ${y+4} H38`} stroke={ink} strokeWidth={1} opacity={.65}/></G>)}
      <Path d="M2 56 H69 V69 H2 Z" fill={ribbon} stroke={ink} strokeWidth={.8} strokeLinejoin="round"/>
      <G transform="translate(59 44) rotate(24)">
        <Path d="M-3 -9 H3 V7 L0 12 L-3 7 Z" fill={state==='locked'?'#a9b4bb':'#e2a347'} stroke={ink} strokeWidth={1.1}/>
        <Path d="M-3 7 H3 L0 12 Z" fill="#f4deb1" stroke={ink} strokeWidth={.7}/>
        <Path d="M-3 -9 H3 V-5 H-3 Z" fill="#d7a6a0" stroke={ink} strokeWidth={.7}/>
      </G>
      <SvgText x={35} y={18} fontSize={13} fontWeight="700" textAnchor="middle" fill="#283f54">かくにん</SvgText>
      <SvgText x={35} y={32} fontSize={number>=10?12:13} fontWeight="700" textAnchor="middle" fill="#283f54">{'テスト '+number}</SvgText>
      <SvgText x={35} y={66} fontSize={11} fontWeight="700" textAnchor="middle" fill="#fffaf0">{(number-1)*5+1}〜{number*5}</SvgText>
    </Svg>
  </View>;
}

export function IslandStageMap({grade,progress,mode,access,onBack,onHome,onStart:startStage,onTitles,onLearn,onCheckpoint,onExam,preview=false,learnerStartGrade,focusStageId,onFocusStagePosition,onMapLayout,hideTitles=false}: {
  hideTitles?:boolean;
  grade:WorldGrade;progress:Progress;mode:PlayMode;access:Entitlement;onBack:()=>void;onHome:()=>void;onStart:(stage:WorldStage)=>void;onTitles:()=>void;
  onLearn:(lesson:UnitLesson)=>void;
  onCheckpoint:(item:Checkpoint)=>void;
  onExam?:(kind:'midterm'|'final',island:WorldGrade)=>void;
  preview?:boolean;
  learnerStartGrade?:string;
  focusStageId?:string;
  onFocusStagePosition?:(position:number)=>void;
  onMapLayout?:(position:number)=>void;
}) {
  const [width,setWidth]=useState(0);
  const [oceanTop,setOceanTop]=useState<number | undefined>();
  const [canvasTop,setCanvasTop]=useState(0);
  const [detailStageId,setDetailStageId]=useState<string|null>(null);
  // A width measured before the window got narrower must not push the map off the screen.
  const {width:windowWidth}=useGameViewport();
  const actual=measuredWidth(Math.min(width||360,windowWidth-16));
  const compactStageMap=compactIslandStageMap(actual);
  const standardPixelMap=isStandardPixelIsland(grade.id);
  const standardTheme=standardPixelIslandConfig(grade.id);
  const islandColors=islandPixelPalette(grade.id);
  // The study button under a title would reach the checkpoint sign below; give the rows more room.
  const studyGap=grade.stages.some(stage=>stageLessonFor(stage.id))?(compactStageMap?44:72):0;
  const hasExams=EXAM_GRADES.includes(grade.id);
  const geometry=islandStageLayout(actual,grade.stages.length,
    standardPixelMap?PRESCHOOL_MAP_TITLE_INSET:0,standardPixelMap,stageCounts(grade).normal,studyGap,hasExams?EXAM_GAP:0);
  const label=(text:string)=>grade.id==='e1'?gradeOneKana(text):text;
  const detailStage=standardPixelMap ? grade.stages.find(stage=>stage.id===detailStageId) : undefined;
  const focusStage=focusStageId ? grade.stages.find(stage=>stage.id===focusStageId) : undefined;
  useEffect(() => {
    if (width <= 0 || oceanTop === undefined || !focusStage || !onFocusStagePosition) return;
    const position=geometry.positions[focusStage.order];
    if (position) onFocusStagePosition(oceanTop + canvasTop + position.y);
  }, [width, oceanTop, canvasTop, focusStage?.id, geometry.height, onFocusStagePosition]);
  const stageInfo=(stage:WorldStage)=>sharedIslandStageMapInfo(grade,stage);
  const stats=gradeProgress(progress,grade.id);
  const testing = mode === 'test';
  // `hideTitles` marks a guest, who has neither titles nor the trial road and legend doors (SR-G11).
  const guestClosed=(stage:WorldStage)=>hideTitles&&stage.kind!=='normal';
  // The closed place a guest tapped: the reason is shown right beside it.
  const [guestNotice,setGuestNotice]=useState<WorldStage>();
  // A stage that has questions but is not open yet can be pressed, to say how it opens.
  const waiting=(stage:WorldStage):boolean=>!guestClosed(stage) && stageHasQuestions(stage) && (learnerStartGrade ? !learnerReady(stage) : !preview && worldStageAction(mode,progress,stage,access)==='locked');
  const onStart=(stage:WorldStage)=>{const closed=guestClosed(stage)||waiting(stage);setGuestNotice(closed?stage:undefined);if(!closed)startStage(stage);};
  const learnerReady=(stage:WorldStage)=>learnerStartGrade!==undefined && !guestClosed(stage) && learnerStageAvailable(progress,learnerStartGrade,stage);
  const next = learnerStartGrade ? grade.stages.find(stage=>learnerReady(stage)&&!progress.stages[stage.id]?.clearedAt) : testing ? undefined : grade.stages.find(stage => ['play', 'learn'].includes(worldStageAction(mode, progress, stage, access)) && !progress.stages[stage.id]);
  const lessons = unitLessons.filter(lesson => lesson.grade === grade.id);
  const marker=Math.max(46,Math.min(57,Math.floor(actual/5)-9));
  const previewStage=preview ? grade.stages.find(stage=>Boolean(uiPreviewSampleKind(stage)) || hasStageBank(stage.id)) : undefined;
  const curriculumAvailability=(stage:WorldStage)=>{
    const action=worldStageAction(mode,progress,stage,access);
    if(learnerStartGrade){
      const enabled=learnerReady(stage);
      return {enabled,label:enabled?'▶ あそぶ':uiPreviewSampleKind(stage)?'まだ とじている':'準備中'};
    }
    if(preview){
      const ready=Boolean(uiPreviewSampleKind(stage))||hasStageBank(stage.id);
      return {enabled:ready,label:ready?'▶ あそぶ':'準備中'};
    }
    return {enabled:['play','learn','premium'].includes(action),
      label:action==='premium'?'プレミアム':action==='play'?'▶ あそぶ'
        :action==='learn'?'まず学ぶ':'未解放'};
  };
  // The preschool map is the primary navigation. Keep reference material,
  // the curriculum table and the optional shortcut BELOW the map so
  // children can see the first stage immediately on opening the island.
  // Other islands retain their original ordering.
  const supplementalPanels=(
    <>
      <IslandCurriculumPanel grade={grade} onStart={onStart} availability={curriculumAvailability} preview={preview}/>
      {preview && !learnerStartGrade && <View style={styles.previewCard}>
        {previewStage ? <>
          <Text accessibilityRole="header" style={styles.previewHeading}>{preview && grade.id==='e1' ? 'かずから じゅんに まなぼう！' : hasStageBank(previewStage.id)
            ? 'このステージから あそぼう！' : 'まずは ここから！'}</Text>
          <Pressable accessibilityRole="button" testID="kazu-preview-first-stage"
            accessibilityLabel={'ステージ '+stageText(previewStage)+' を はじめる'}
            onPress={()=>onStart(previewStage)}
            style={({pressed})=>[styles.previewStart,pressed&&styles.pressed]}>
            <Text style={styles.previewStartText}>▶ ステージ {stageText(previewStage)} {hasStageBank(previewStage.id)?'を はじめる':'を はじめる'}</Text>
          </Pressable>
          <Text style={styles.hintText}>{preview && grade.id==='e1' ? '50ステージ・かく10もんの おためしばんだよ。' : hasStageBank(previewStage.id)
            ? '100問のなかから、10問ずつ ちょうせんできるよ！'
            : 'えを みて、さわって、かぞえてみよう。'}</Text>
        </> : <>
          <Text style={styles.previewHeading}>このしまの もんだいは じゅんびちゅう</Text>
          <Text style={styles.hintText}>いまは ちずを みられるよ。ほかの しまも みてみよう。</Text>
        </>}
      </View>}
      {!preview && lessons.length > 0 && <View style={styles.studyCard}>
        <Text accessibilityRole="header" style={styles.mapTitle}>オイラーと まなぶ</Text>
        {lessons.map(lesson => {
          const status = testing ? 'not-started' : lessonStatus(progress.lessons?.[lesson.id]);
          const first = grade.stages.find(stage => lesson.linkedStageIds.includes(stage.id));
          const action = first && worldStageAction(mode, progress, first, access);
          return <View key={lesson.id} style={styles.studyEntry}>
            <Text style={styles.mapTitle}>{lesson.title}</Text>
            <Text style={styles.hintText}>
              {featureAccess.unitLessons === 'free' ? 'むりょう　·　' : ''}
              {status === 'completed' ? 'がくしゅうずみ' : status === 'in-progress' ? 'がくしゅうの とちゅう' : lesson.summary}
            </Text>
            <View style={styles.studyButtons}>
              <Pressable accessibilityRole="button" onPress={()=>onLearn(lesson)} style={styles.studyButton}>
                <Text style={styles.studyButtonText}>{status === 'completed' ? 'がくしゅうを みなおす' : status === 'in-progress' ? 'がくしゅうの つづき' : 'まず まなぼう'}</Text>
              </Pressable>
              {first && action === 'play' && <Pressable accessibilityRole="button" onPress={()=>onStart(first)} style={styles.studyStage}>
                <Text style={styles.nextText}>ステージもんだいへ</Text>
              </Pressable>}
            </View>
          </View>;
        })}
      </View>}
      {learnerStartGrade && <View style={styles.legend} testID="stage-progress-legend">
        {stageMapStates.map(state=>{
          const color=stageMapPalette[state];
          return <View key={state} style={styles.progressLegendItem}>
            <View style={[styles.progressLegendDot,{backgroundColor:color.backgroundColor,borderColor:color.borderColor}]}/>
            <Text style={styles.progressLegendLabel}>{grade.id==='preschool'||grade.id==='e1'||grade.id==='e2'?color.easyLabel:color.label}</Text>
          </View>;
        })}
      </View>}
      {preview && !learnerStartGrade && <View style={styles.legend}>
        <Text style={styles.legendText}>✦ あそべる</Text>
        {grade.id!=='e1' && grade.stages.some(stage=>hasStageBank(stage.id)) &&
          <Text style={styles.legendText}>◆ 100問から10問ずつ</Text>}
        <Text style={styles.legendText}>● {learnerStartGrade?'まだ とじている・じゅんびちゅう':'じゅんびちゅう'}</Text>
      </View>}
      {!preview && !testing && !learnerStartGrade && <View style={styles.legend}>
        <Text style={styles.legendText}>✦ 挑戦できる</Text>
        <Text style={styles.legendText}>✓ クリア</Text>
        <Text style={styles.legendText}>★ パーフェクト</Text>
        <Text style={styles.legendText}>🔒 未解放</Text>
      </View>}
      {next && (
        <Pressable accessibilityRole="button" onPress={()=>onStart(next)} style={styles.nextButton}>
          <Text style={styles.nextText}>✦ {worldStageAction(mode, progress, next, access) === 'learn' ? 'まず まなぼう' : 'つづきから ぼうけんする'}　ステージ {stageText(next)} ›</Text>
        </Pressable>
      )}
    </>
  );
  return (
    <View style={[styles.screen,standardPixelMap&&styles.preschoolScreen]} onLayout={event=>onMapLayout?.(event.nativeEvent.layout.y)}>
      <View style={styles.islandNavigation}>
        <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}>
          <Text style={styles.backText}>{standardPixelMap?'‹ せかいちずへ もどる':'‹ 世界地図に もどる'}</Text>
        </Pressable>
        <PlayerNameTag/>
        <Pressable accessibilityRole="button" onPress={onHome} style={styles.back}>
          <Text style={styles.backText}>‹ トップへ もどる</Text>
        </Pressable>
      </View>
      {!standardPixelMap && <View style={styles.islandBanner}>
        <View style={styles.islandBannerText}>
          <Text style={styles.eyebrow}>{grade.title} の ぼうけんマップ</Text>
          <Text style={styles.bannerHeading}>{grade.island}</Text>
          <Text style={styles.bannerDescription}>{grade.theme}</Text>
          <Text style={styles.islandBannerCount}>{preview ? (grade.id==='e1' ? '冒険の道50ステージ・確認テスト10を あそべるよ' : grade.stages.some(stage=>hasStageBank(stage.id))
            ? '問題がある '+grade.stages.filter(stage=>hasStageBank(stage.id)).length+'ステージを あそべるよ'
            : grade.stages.length+'ステージと'+checkpointsFor(grade).length+'か所の確認テスト · サンプル表示') : isPlannedIsland(grade.id) ? '教材を準備中 · 65地点' : grade.id === 'sage' ? (testing || isIslandUnlocked(progress, grade.id)
            ? `${grade.stages.filter(stage => hasStageBank(stage.id)).length} / ${grade.stages.length} 地点で出題中` : '高校3年生の冒険の道50・試練の道10をクリアすると解放') : testing ? (hasPremium(access) ? grade.stages.length+"ステージ すべてプレイできるよ" : "冒険の道"+stageCounts(grade).normal+"ステージを 自由に あそべるよ") : `✦ ${stats.cleared} / ${grade.stages.length} クリア　★ ${stats.perfect} パーフェクト`}</Text>
        </View>
        <CompanionAvatar size={88} mood={stats.mainPerfect?'clear':'ready'}/>
      </View>}
      {!standardPixelMap && supplementalPanels}
      {learnerStartGrade!==undefined && !islandHasQuestions(grade.id) && <View accessibilityRole="alert" testID="island-no-questions" style={styles.mapHeading}>
        <Text style={styles.hintText}>この しまの もんだいは じゅんびちゅうだよ。せかいちずから、まえの しまで あそべるよ。</Text>
      </View>}
      {standardPixelMap && <Text testID={grade.id==='preschool'?'preschool-map-quick-hint':'toy-map-quick-hint'} style={styles.preschoolMapHint}>ステージを えらんでね</Text>}
      {!standardPixelMap && <View style={styles.mapHeading}>
        <Text style={styles.mapTitle}>島のぼうけんルート</Text>
        <Text style={styles.hintText}>地図の丸い地点をタッチして ステージへ進もう！</Text>
      </View>}
      <View style={[styles.ocean,standardPixelMap&&styles.pixelOcean,grade.id==='preschool'&&styles.fantasyOcean]} onLayout={event=>{
        setOceanTop(event.nativeEvent.layout.y);
      }}>
        {/* The borderless inner canvas is the single coordinate system for
            SVG roads, decorations, stage pins, labels and checkpoints. */}
        <View testID="island-coordinate-canvas" style={[styles.islandCoordinateCanvas,{height:geometry.height}]} onLayout={event=>{
          const {width:nextWidth,y}=event.nativeEvent.layout;
          if(nextWidth>0&&nextWidth!==width)setWidth(nextWidth);
          setCanvasTop(y);
        }}>
        <View pointerEvents="none" testID={grade.id==='preschool'?'preschool-plush-pixel-v2':grade.id==='e1'?'toy-island-pixel-v1':'pixel-island-'+grade.id}
          style={{position:'absolute',left:0,top:0,width:actual,height:geometry.height}}>
          <IslandTerrain width={actual} height={geometry.height}
            positions={geometry.positions} grade={grade} next={-1}/>
        </View>
        {grade.id==='preschool' && (
          <View testID="preschool-map-top-title" pointerEvents="none"
            style={[styles.preschoolMapTopTitle,compactStageMap&&styles.preschoolMapTopTitleCompact,styles.fantasyTitle]}>
            <Text style={styles.preschoolMapTopGrade}>就学前</Text>
            <View style={styles.preschoolMapTopNameWithPaws}>
              <PreschoolPawStamp compact={compactStageMap}/>
              <Text style={[styles.preschoolMapTopName,compactStageMap&&styles.preschoolMapTopNameCompact]}>ぬいぐるみの町</Text>
              <PreschoolPawStamp flipped compact={compactStageMap}/>
            </View>
          </View>
        )}
        {grade.id==='e1' && (
          <View testID="toy-map-top-title" pointerEvents="none"
            style={[styles.preschoolMapTopTitle,compactStageMap&&styles.preschoolMapTopTitleCompact,
              {backgroundColor:'#f8e9d2',borderColor:'#b98173'}]}>
            <Text style={styles.preschoolMapTopGrade}>{label(standardTheme?.grade??'')}</Text>
            <View style={styles.preschoolMapTopNameWithPaws}>
              <ToyBlockStamp compact={compactStageMap}/>
              <Text style={[styles.preschoolMapTopName,compactStageMap&&styles.preschoolMapTopNameCompact]}>
                {label(standardTheme?.title??'')}
              </Text>
              <ToyBlockStamp flipped compact={compactStageMap}/>
            </View>
          </View>
        )}
        {standardPixelMap && grade.id!=='preschool' && grade.id!=='e1' && (
          <View testID={'themed-map-top-title-'+grade.id} pointerEvents="none"
            style={[styles.preschoolMapTopTitle,compactStageMap&&styles.preschoolMapTopTitleCompact,
              {backgroundColor:islandColors?.paper??'#f5edce',borderColor:islandColors?.accent??'#7e9a73'}]}>
            <Text style={styles.preschoolMapTopGrade}>{standardTheme?.grade}</Text>
            <View style={styles.preschoolMapTopNameWithPaws}>
              <IslandThemeStamp id={grade.id} compact={compactStageMap}/>
              <Text style={[styles.preschoolMapTopName,compactStageMap&&styles.preschoolMapTopNameCompact]}>
                {standardTheme?.title}
              </Text>
              <IslandThemeStamp id={grade.id} flipped compact={compactStageMap}/>
            </View>
          </View>
        )}
        {/* Only one banner per adventure area. Normal = stages 01–50,
            trial = 51–60, legend = 61–65; all stage nodes remain clickable. */}
        {([
          {row:0,title:stageLabels.normal,count:50,kind:'normal'},
          {row:10,title:stageLabels.extra,count:10,kind:'extra'},
          {row:12,title:stageLabels.secret,count:5,kind:'secret'},
        ] as const).map(base=>{
          // The three roads differ in length between grades.
          const counts=stageCounts(grade);
          const area={...base,count:counts[base.kind],
            row:base.kind==='normal'?0:base.kind==='extra'?counts.normal/5:counts.main/5};
          const y=geometry.positions[area.row*5]?.y??0;
          const inset=Math.min(78,Math.max(20,Math.round(actual*.06)));
          return (
            <View key={area.kind} testID={'island-area-'+area.kind} pointerEvents="none"
              style={[
                styles.zoneLabel,
                standardPixelMap&&styles.pixelZoneLabel,
                !standardPixelMap&&area.kind==='extra'&&styles.extraAreaLabel,
                !standardPixelMap&&area.kind==='secret'&&styles.secretAreaLabel,
                {top:y-(standardPixelMap?68:60),left:inset,right:inset,alignItems:'center'},
              ]}>
              <Text style={[
                styles.zoneName,standardPixelMap&&styles.pixelZoneName,grade.id==='preschool'&&styles.fantasyZoneName,
              ]}>{label(area.title)}　{area.count}ステージ</Text>
            </View>
          );
        })}
        {/* On the preschool island, every stage displays its own learning
            title. Tap a title for the full objective; tap the round pin to play.
            Other islands keep the existing compact/wide curriculum labels. */}
        {standardPixelMap && grade.stages.map((stage,index)=>{
          const position=geometry.positions[index];
          const info=stageInfo(stage);
          const labelLayout=preschoolStageLabelLayout(actual,position,marker);
          const lesson=stageLessonFor(stage.id);
          const topic=<Pressable key={'stage-topic-'+stage.id}
            accessibilityRole="button" accessibilityLabel={rubyReading(label('ステージ '+String(index+1)+' の ないようを みる '+info.title))}
            testID={(grade.id==='preschool'?'preschool-stage-topic-':
              grade.id==='e1'?'toy-stage-topic-':'island-stage-topic-'+grade.id+'-')+String(index+1)}
            disabled={Boolean(learnerStartGrade)&&!learnerReady(stage)} accessibilityState={{disabled:Boolean(learnerStartGrade)&&!learnerReady(stage)}}
            onPress={()=>setDetailStageId(stage.id)}
            style={lesson?styles.stageTopicStacked:[styles.preschoolStageTopic,labelLayout]}>
            <Text numberOfLines={compactStageMap?3:2} {...(stage.kind==='extra'?{numberOfLines:4}:{})}
              style={[styles.preschoolStageTopicText,compactStageMap&&styles.preschoolStageTopicSmall,grade.id==='preschool'&&styles.fantasyTopic]}>
              {ruby(label(info.title))}
            </Text>
          </Pressable>;
          if(!lesson) return topic;
          // Owner's decision (2026-12-31): a stage with a study page shows "study" (がくしゅう) right under its title,
          // with no second step. The pin itself still opens the questions.
          return <View key={'stage-stack-'+stage.id} pointerEvents="box-none"
            style={[styles.stageStack,{left:labelLayout.left,width:labelLayout.width,top:labelLayout.top}]}>
            {topic}
            <Pressable testID={'stage-study-'+String(index+1)}
              accessibilityRole="button" accessibilityLabel={'ステージ '+String(index+1)+' の がくしゅう'}
              onPress={()=>onLearn(lesson)}
              style={styles.stageStudyTarget}>
              <View style={[styles.stageStudy,compactStageMap&&styles.stageStudyCompact]}>
              <Svg width={compactStageMap?14:16} height={compactStageMap?12:14} viewBox="0 0 16 14" aria-hidden>
                <Path d="M8 2.5C6.5 1 3.5 .8 1 1.5V12c2.500-.7 5.500-.5 7 1 1.500-1.500 4.500-1.700 7-1V1.500C12.500 .8 9.500 1 8 2.500ZM8 2.500V13"
                  fill="none" stroke="#fff" strokeWidth={1.6} strokeLinejoin="round"/>
              </Svg>
              <Text style={[styles.stageStudyText,compactStageMap&&styles.stageStudySmall]}>
                がくしゅう
              </Text>
              </View>
            </Pressable>
          </View>;
        })}
        {!standardPixelMap && compactStageMap && Array.from({length:Math.ceil(grade.stages.length/5)},(_,row)=>{
          const position=geometry.positions[row*5];
          return <View key={'row-topic-'+row} testID={'island-row-topic-'+row}
            pointerEvents="none" style={[styles.compactRowTopic,{
              top:position.y+marker/2+13,
              left:Math.max(68,Math.ceil(actual*.16)),
              right:Math.max(68,Math.ceil(actual*.16)),
            }]}>
            <Text numberOfLines={2} style={styles.compactRowTopicText}>
              {preview && grade.id==='e1' ? gradeOnePreviewStageInfo(grade.stages[row*5])?.unit : stageRowCategoryName(grade,row)}
            </Text>
          </View>;
        })}
        {!standardPixelMap && !compactStageMap && grade.stages.map((stage,index)=>{
          const position=geometry.positions[index];
          return <View key={'category-'+stage.id} pointerEvents="none"
            style={[styles.pinCategoryBox,{
              width:84,left:Math.max(1,Math.min(actual-85,position.x-42)),
              top:position.y+marker/2+4,
            }]}>
            <Text numberOfLines={2} style={styles.pinCategoryText}>{preview && grade.id==='e1' ? gradeOnePreviewStageInfo(stage)?.title : stageCategoryName(grade,stage)}</Text>
          </View>;
        })}
        {checkpointsFor(grade).map(checkpoint=>{
          const end=geometry.positions[checkpoint.after.order];
          // All ten preschool five-stage checks are playable in preview.
          const enabled=preview ? CHECK_GRADES.includes(grade.id) && checkpoint.number<=10 && (!learnerStartGrade || learnerCheckpointAvailable(progress,learnerStartGrade,checkpoint))
            : testing || checkpoint.sourceStageIds.every(id=>Boolean(progress.stages[id]?.clearedAt));
          const state=checkpointMapState(enabled,testing&&!learnerStartGrade?undefined:progress.checkpoints?.[checkpoint.id]);
          const passed=state==='cleared'||state==='perfect';
          const perfect=state==='perfect';
          const nextPoint=geometry.positions[checkpoint.after.order+1];
          const checkpointLayout=islandCheckpointLayout(actual,end,marker,nextPoint,standardPixelMap);
          return <Pressable key={checkpoint.id} accessibilityRole="button"
            testID={'island-checkpoint-'+checkpoint.number}
            accessibilityLabel={label('確認テスト ')+checkpoint.number+(perfect?(grade.id==='e1'?' パーフェクト':' パーフェクトクリア済み'):passed?(grade.id==='e1'?' クリア':' クリア済み'):enabled?' を はじめる':' まだ とじている')} disabled={!enabled} onPress={()=>onCheckpoint(checkpoint)}
            style={[styles.checkpointPaperTarget,{left:checkpointLayout.left,top:checkpointLayout.top,
              width:checkpointLayout.width,height:checkpointLayout.height}]}>
            <CheckpointPaper state={state} number={checkpoint.number}/>
            {passed&&<StageAchievementBadge perfect={perfect}/>}
          </Pressable>;
        })}
        {hasExams && (['midterm','final'] as const).map(kind=>{
          const id=grade.id+'.'+kind;
          const name=kind==='midterm'?'ちゅうかんテスト':'がくねんまつテスト';
          const passedTest=checkpointPassed(progress,id);
          const open=Boolean(learnerStartGrade && learnerExamAvailable(progress,learnerStartGrade,grade,kind));
          // Midway between the stages before and after it; the final is above the trial road's name.
          const top=kind==='midterm' ? geometry.positions[25].y-marker/2-EXAM_GAP : geometry.positions[50].y-68-EXAM_GAP;
          return <Pressable key={id} testID={'island-exam-'+kind} accessibilityRole="button" disabled={!open}
            accessibilityLabel={name+(passedTest?' クリア':open?'':' まだ とじている')} accessibilityState={{disabled:!open}}
            onPress={()=>onExam?.(kind,grade)}
            style={[styles.examSign,!open&&styles.examClosed,passedTest&&styles.examPassed,{top,left:actual*0.2,width:actual*0.6}]}>
            <Text style={styles.examName}>{(passedTest?'✓ ':open?'▶ ':'🔒 ')+name}</Text>
            <Text style={styles.examNote}>{roundSize(grade.id,kind==='midterm'?'m':'f')}もん</Text>
          </Pressable>;
        })}
        {grade.stages.map((stage,index)=>{
          const position=geometry.positions[index];
          const record=(testing && !learnerStartGrade ? undefined : progress.stages[stage.id]) as {clearedAt?:string;perfectAt?:string}|undefined;
          const action=worldStageAction(mode,progress,stage,access);
          const unlocked=learnerStartGrade ? learnerReady(stage) : preview ? Boolean(uiPreviewSampleKind(stage)) || hasStageBank(stage.id) || hasDevDraftRound(stage.gradeId,stage.kind,stage.order) : action === 'play' || action === 'learn';
          const selectable=waiting(stage) || guestClosed(stage) || (preview ? unlocked : unlocked || action === 'premium');
          const state=stageMapState(unlocked,record,!learnerStartGrade&&legacy.has(stage.id));
          const color=stageMapPalette[state];
          const cleared=state==='cleared'||state==='perfect';
          const perfect=state==='perfect';
          const current=stage.id===next?.id;
          return (
            <Pressable key={stage.id} accessibilityRole="button" disabled={!selectable}
              testID={'stage-pin-'+stage.id}
              accessibilityState={{disabled:!selectable}}
              accessibilityLabel={rubyReading(label(((preview && grade.id==='e1' ? gradeOnePreviewStageInfo(stage)?.title : undefined) ?? stageDisplayTitle(stage))+'、単元 '+((preview && grade.id==='e1' ? gradeOnePreviewStageInfo(stage)?.unit : undefined) ?? stageCategoryName(grade,stage))+'、'+(grade.id==='preschool'?'学習内容 '+preschoolStageMapInfo(stage).title+'、':'')+ (learnerStartGrade ? (perfect?'パーフェクト':cleared?'クリア済み':unlocked?'挑戦できる':uiPreviewSampleKind(stage)?'まだ とじている':'準備中') : preview ? (grade.id==='e1' && stage.kind==='normal' ? 'カリキュラム確認用10問' : hasStageBank(stage.id) ? '100問のなかから10問ずつ あそべる' : uiPreviewSampleKind(stage) ? 'サンプル問題' : hasDevDraftRound(stage.gradeId,stage.kind,stage.order) ? '開発環境の下書き' : '体験用問題は準備中') : action === 'premium' ? 'プレミアム限定' : perfect?'パーフェクト':cleared?'クリア済み':action === 'learn' ? 'まず まなぼう' : unlocked?'挑戦できる':!hasGeneratedWorldQuestions(stage.gradeId) && !hasStageBank(stage.id) ? '問題を準備中' : '未解放')))}
              onPress={()=>onStart(stage)}
              style={({pressed})=>[
                styles.stagePin,standardPixelMap&&styles.pixelStagePin,grade.id==='preschool'&&styles.fantasyPin,stage.kind==='extra'&&styles.extraPin,stage.kind==='secret'&&styles.secretPin,
                !unlocked&&styles.lockedPin,cleared&&styles.clearedPin,perfect&&styles.perfectPin,
                current&&styles.currentPin,
                learnerStartGrade&&{backgroundColor:color.backgroundColor,borderColor:color.borderColor},pressed&&styles.pressed,
                {width:marker,height:marker,left:position.x-marker/2,top:position.y-marker/2},
              ]}>
              {current&&<View pointerEvents="none" accessible={false} testID={'current-stage-ring-'+stage.id}
                style={[styles.currentStageRing,{width:marker+10,height:marker+10,left:'50%',top:'50%',transform:[{translateX:-(marker+10)/2},{translateY:-(marker+10)/2}]}]}/>}
              {perfect&&<PerfectMedal stageId={stage.id}/>}
              <Text style={[styles.stageNumber,!unlocked&&styles.lockedNumber,stage.kind!=='normal'&&styles.specialNumber,learnerStartGrade&&{color:color.numberColor}]}>
                {stageText(stage)}
              </Text>
              {cleared&&<StageAchievementBadge perfect={perfect}/>}
              {!unlocked&&<Text style={[styles.pinLock,learnerStartGrade&&{color:color.numberColor}]}>●</Text>}
            </Pressable>
          );
        })}
        {guestNotice && (()=>{
          const position=geometry.positions[grade.stages.findIndex(stage=>stage.id===guestNotice.id)];
          if(!position)return null;
          return <Pressable accessibilityRole="alert" onPress={()=>setGuestNotice(undefined)}
            style={{position:'absolute',left:Math.max(4,Math.min(actual-244,position.x-120)),bottom:geometry.height-position.y+marker/2+6,width:240,zIndex:20,padding:8,borderRadius:8,borderWidth:2,borderColor:'#344454',backgroundColor:'#fff8e1'}}>
            <Text style={{textAlign:'center',fontWeight:'700',color:'#243447'}}>{guestClosed(guestNotice)?'この道は、いまは使えません':'まだ ひらいていないよ。\nまえの ステージや テストを\nクリアすると ひらくよ。'}</Text>
          </Pressable>;
        })()}
        {detailStage && (()=>{
          const info=stageInfo(detailStage);
          const position=geometry.positions[detailStage.order];
          const playable=learnerStartGrade ? learnerReady(detailStage) : preview
            ? Boolean(uiPreviewSampleKind(detailStage)) || hasStageBank(detailStage.id) || hasDevDraftRound(detailStage.gradeId,detailStage.kind,detailStage.order)
            : ['play','learn'].includes(worldStageAction(mode,progress,detailStage,access));
          return <View testID={grade.id==='preschool'?'preschool-stage-info-card':
            grade.id==='e1'?'toy-stage-info-card':'island-stage-info-card-'+grade.id}
            style={[styles.preschoolStageInfoCard,{
              top:Math.min(geometry.height-188,position.y+marker/2+48),
              left:compactStageMap?12:Math.max(30,Math.round(actual*.2)),
              right:compactStageMap?12:Math.max(30,Math.round(actual*.2)),
            }]}>
            <Text style={styles.preschoolStageInfoTitle}>
              {String(detailStage.order+1).padStart(2,'0')}　{ruby(label(info.title))}
            </Text>
            <Text style={styles.preschoolStageInfoGoal}>{info.goal}</Text>
            <Text style={styles.preschoolStageInfoNotice}>がくしゅうないよう（あん）</Text>
            <View style={styles.preschoolStageInfoActions}>
              <Pressable accessibilityRole="button" accessibilityLabel="とじる"
                onPress={()=>setDetailStageId(null)} style={styles.preschoolStageInfoClose}>
                <Text style={styles.preschoolStageInfoActionText}>とじる</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={!playable}
                accessibilityLabel={playable?'このステージで あそぶ':'このステージは じゅんびちゅう'}
                onPress={()=>onStart(detailStage)}
                style={[styles.preschoolStageInfoPlay,!playable&&styles.preschoolStageInfoDisabled]}>
                <Text style={styles.preschoolStageInfoActionText}>{playable?'あそぶ':'じゅんびちゅう'}</Text>
              </Pressable>
            </View>
          </View>;
        })()}
        </View>
      </View>
      {standardPixelMap && supplementalPanels}
      {!testing && <View style={styles.footer}>
        <Text style={styles.footerTitle}>✦ この{grade.id==='e1'?'しま':'島'}には {grade.stages.length}のステージ</Text>
        <Text style={styles.footerInfo}>{grade.id==='e1'
          ?'ぼうけんの みち 50こ → しれんの みち '+stageCounts(grade).extra+'こ → でんせつの トビラ 5こ。でんせつの トビラは さいしょの '+(grade.stages.length-5)+'ステージを ぜんぶ クリアすると ひらくよ。'
          :'冒険の道 '+stageCounts(grade).normal+'こ → 試練の道 '+stageCounts(grade).extra+'こ → 伝説のトビラ 5こ。伝説のトビラは最初の'+(grade.stages.length-5)+'ステージをぜんぶクリアすると開くよ。'}</Text>
        <Text style={styles.footerInfo}>{label('伝説のトビラ')}まで クリア：{grade.stages.slice(0,stageCounts(grade).main).filter(stage=>{
          return Boolean(progress.stages[stage.id]?.clearedAt);
        }).length} / {stageCounts(grade).main}</Text>
      </View>}
      {!testing && !hideTitles && <Pressable accessibilityRole="button" onPress={onTitles} style={styles.book}>
        <Text style={styles.bookText}>🏅 しょうごう ずかんを みる</Text>
      </Pressable>}
    </View>
  );
}

// Names written with spaces break at the spaces (web).
const wordKeep={wordBreak:'keep-all',overflowWrap:'anywhere',} as object;
const styles=StyleSheet.create({
  screen:{gap:13},
  preschoolScreen:{gap:5},
  preschoolMapHint:{color:'#344454',fontSize:15,fontWeight:'800',paddingHorizontal:6,paddingBottom:1},
  islandBanner:{borderRadius:20,padding:16,flexDirection:'row',alignItems:'center',backgroundColor:'#283d69',gap:8},
  islandBannerText:{flex:1,gap:5},
  eyebrow:{color:'#f7d799',fontWeight:'900',fontSize:13},
  bannerHeading:{color:'#fff8df',fontWeight:'900',fontSize:28},
  bannerDescription:{color:'#dfe7f7',fontSize:14,lineHeight:22},
  islandBannerCount:{color:'#e9d4a9',fontWeight:'800',fontSize:13,marginTop:4},
  mapHeading:{gap:4,paddingHorizontal:4},
  mapTitle:{color:'#2b395e',fontWeight:'900',fontSize:19},
  hintText:{color:'#5c657d',fontSize:13,lineHeight:20},
  ocean:{borderRadius:22,backgroundColor:'#548cab',overflow:'hidden',position:'relative',borderWidth:3,borderColor:'#d1dbdd'},
  islandCoordinateCanvas:{position:'relative',alignSelf:'stretch',minWidth:244},
  islandNavigation:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:6},
  fantasyOcean:{backgroundColor:'#2d4e3f',borderColor:'#b99c61',borderRadius:12},
  fantasyTitle:{backgroundColor:'#f3e3b9',borderColor:'#b89a5d',borderWidth:3,borderRadius:12},
  fantasyZoneName:{backgroundColor:'#173b36',color:'#f4e5bd',borderColor:'#c8ac70',borderRadius:9,borderWidth:2},
  fantasyTopic:{backgroundColor:'#f2e6c7',borderColor:'#b79d66',borderRadius:6},
  fantasyCheckpoint:{borderColor:'#b99b62',borderRadius:10},
  fantasyPin:{backgroundColor:'#fff1cc',borderColor:'#9a7b46',borderWidth:3},
  pixelMapNote:{color:'#536c57',fontSize:14,fontWeight:'800'},
  pixelOcean:{borderRadius:9,backgroundColor:'#80adc4',borderWidth:4,borderColor:'#344454'},
  preschoolMapTopTitle:{position:'absolute',top:18,left:40,right:40,height:58,
    backgroundColor:'#f5edce',borderWidth:2,borderColor:'#7e9a73',
    borderRadius:2,alignItems:'center',justifyContent:'center',gap:2},
  preschoolMapTopTitleCompact:{left:17,right:17},
  preschoolMapTopGrade:{color:'#526651',fontWeight:'900',fontSize:12,lineHeight:16,textAlign:'center'},
  preschoolMapTopNameWithPaws:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7},
  preschoolMapTopName:{color:'#344454',fontWeight:'900',fontSize:20,lineHeight:24,textAlign:'center'},
  preschoolMapTopNameCompact:{fontSize:17,lineHeight:21},
  // Cancel only the 13px screen gap directly above the map, without scaling art.
  atlas:{borderRadius:22,backgroundColor:'#244e68',overflow:'hidden',position:'relative',borderWidth:0,marginTop:-13},
  worldMapControls:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:4,paddingHorizontal:4},
  worldMapHint:{color:'#344454',fontSize:15,fontWeight:'800',paddingHorizontal:6},
  mapZoomToggle:{paddingVertical:9,paddingHorizontal:11,minHeight:39,borderRadius:10,backgroundColor:'#e7e6db',
    borderWidth:1,borderColor:'#a3afad'},
  mapZoomText:{color:'#30516a',fontWeight:'900',fontSize:12},
  approvedMapTarget:{position:'absolute',borderRadius:10},
  portraitAtlas:{maxWidth:650,marginTop:0,borderRadius:8,backgroundColor:'#e7c99c'},
  portraitMapPlaque:{alignItems:'center',justifyContent:'center',backgroundColor:'transparent'},
  portraitMapSign:{width:'100%',alignItems:'center',justifyContent:'center',gap:0},
  portraitMapRibbon:{width:'100%',flexDirection:'row',alignItems:'center',justifyContent:'center',backgroundColor:'#f9e5b8',borderColor:'#997043',borderWidth:1,borderRadius:12,paddingRight:3,paddingVertical:1,gap:2},
  portraitMapNumberDisc:{minWidth:18,aspectRatio:1,borderRadius:12,borderColor:'#997043',borderWidth:1,backgroundColor:'#f7e1b0',alignItems:'center',justifyContent:'center',paddingHorizontal:1},
  portraitMapNumber:{fontWeight:'800',color:'#583721',textAlign:'center'},
  portraitMapGrade:{color:'#fff8e5',fontWeight:'800',borderRadius:5,paddingHorizontal:6,paddingVertical:0,textAlign:'center'},
  portraitMapName:{fontWeight:'800',color:'#583721',textAlign:'center',flexShrink:1,minWidth:0},
  approvedMapTargetPressed:{backgroundColor:'rgba(244,236,206,.25)',borderWidth:2,borderColor:'#eadbbd'},
  mobileWorldList:{gap:8},
  worldListToggle:{padding:12,minHeight:44,backgroundColor:'#e4e9e9',borderRadius:10,alignItems:'center'},
  worldListToggleText:{color:'#304c65',fontWeight:'900',fontSize:14},
  worldListGrid:{flexDirection:'row',flexWrap:'wrap',gap:7},
  worldListItem:{width:'48%',minHeight:56,flexGrow:1,borderRadius:10,
    backgroundColor:'#f2efe1',borderColor:'#b6c3c1',borderWidth:1,padding:10,justifyContent:'center',gap:4},
  worldListItemText:{color:'#25445c',fontWeight:'900',fontSize:13},
  worldListGradeText:{color:'#6a7580',fontWeight:'700',fontSize:11},
  atlasTarget:{position:'absolute',minHeight:114,paddingTop:61,alignItems:'stretch'},
  islandTag:{backgroundColor:'#f3f1e5',borderRadius:9,paddingVertical:6,paddingHorizontal:5,alignItems:'center',borderWidth:1,
    borderColor:'#bbb7a5',shadowColor:'#0e2d48',shadowOpacity:0.14,shadowRadius:3,shadowOffset:{width:0,height:2}},
  islandTagCurrent:{backgroundColor:'#eee8cb',borderColor:'#c1ae79',borderWidth:2},
  gradeName:{fontSize:10,color:'#566471',fontWeight:'800',lineHeight:14,textAlign:'center'},
  islandName:{fontSize:13,color:'#213950',fontWeight:'900',textAlign:'center',lineHeight:18},
  islandCount:{fontSize:10,color:'#3c625b',fontWeight:'800',textAlign:'center',lineHeight:14},
  book:{minHeight:47,padding:12,alignItems:'center',justifyContent:'center',borderRadius:13,backgroundColor:'#f1d18b'},
  bookText:{color:'#433d60',fontSize:15,fontWeight:'900'},
  back:{alignSelf:'flex-start',minHeight:44,justifyContent:'center',paddingHorizontal:6},
  backText:{color:'#345d80',fontSize:15,fontWeight:'900'},
  studyCard:{borderRadius:18,backgroundColor:'#fff2ce',borderWidth:1,borderColor:'#e5c682',padding:15,gap:9},
  previewCard:{borderRadius:17,backgroundColor:'#fff6dc',borderWidth:2,borderColor:'#d7ad5a',padding:15,gap:9},
  previewHeading:{color:'#29446e',fontWeight:'900',fontSize:18},
  previewStart:{minHeight:58,alignItems:'center',justifyContent:'center',borderRadius:14,backgroundColor:'#245e89',paddingHorizontal:15,paddingVertical:12},
  previewStartText:{color:'#ffffff',fontWeight:'900',fontSize:20,textAlign:'center'},
  studyEntry:{backgroundColor:'#fffaf0',borderRadius:12,padding:12,gap:8},
  studyButtons:{flexDirection:'row',flexWrap:'wrap',gap:8},
  studyButton:{backgroundColor:'#3f548f',minHeight:46,justifyContent:'center',paddingHorizontal:12,borderRadius:10},
  studyStage:{backgroundColor:'#f3d896',minHeight:46,justifyContent:'center',paddingHorizontal:12,borderRadius:10},
  studyButtonText:{color:'#fff',fontSize:15,fontWeight:'900'},
  legend:{flexDirection:'row',flexWrap:'wrap',gap:7,alignItems:'center'},
  progressLegendItem:{flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:7,paddingVertical:5,borderRadius:8,backgroundColor:'#fff9ed'},
  progressLegendDot:{width:18,height:18,borderRadius:9,borderWidth:2},
  progressLegendLabel:{fontSize:12,fontWeight:'800',color:'#354469'},
  legendText:{backgroundColor:'#e7eaf1',color:'#485779',paddingVertical:5,paddingHorizontal:8,borderRadius:9,fontSize:12,fontWeight:'800'},
  nextButton:{minHeight:49,justifyContent:'center',alignItems:'center',padding:11,borderRadius:13,backgroundColor:'#f4d188',borderWidth:2,borderColor:'#d19e56'},
  nextText:{color:'#544268',fontWeight:'900',fontSize:15,textAlign:'center'},
  zoneLabel:{position:'absolute',paddingVertical:5,paddingHorizontal:9,backgroundColor:'#fff8dd',borderRadius:9,borderWidth:1,borderColor:'#ecdfb3',maxWidth:'90%'},
  zoneName:{color:'#545078',fontWeight:'900',fontSize:13},
  // The outer heading spans the map but is transparent. Only the text itself
  // gets a small muted frame, never a full-width banner.
  pixelZoneLabel:{borderRadius:0,backgroundColor:'transparent',borderWidth:0,
    paddingVertical:0,paddingHorizontal:0},
  extraAreaLabel:{backgroundColor:'#e0eae5',borderColor:'#90b4a8'},
  secretAreaLabel:{backgroundColor:'#eee2e9',borderColor:'#b39aaa'},
  pixelZoneName:{color:'#283e55',fontSize:15,lineHeight:21,
    fontWeight:'900',textAlign:'center',alignSelf:'center',
    backgroundColor:'rgba(247,239,214,0.96)',
    borderWidth:1,borderColor:'#849d81',borderRadius:4,
    paddingVertical:3,paddingHorizontal:9,overflow:'hidden'},
  pinCategoryBox:{position:'absolute',borderRadius:5,paddingHorizontal:2,paddingVertical:1,
    backgroundColor:'rgba(255,250,228,0.92)',alignItems:'center',justifyContent:'center'},
  pinCategoryText:{...wordKeep,fontSize:10,fontWeight:'800',color:'#314661',textAlign:'center',lineHeight:12},
  compactRowTopic:{position:'absolute',alignItems:'center',justifyContent:'center',
    paddingHorizontal:4,paddingVertical:4,borderRadius:4,backgroundColor:'rgba(248,239,211,0.96)'},
  compactRowTopicText:{...wordKeep,color:'#344454',fontWeight:'900',fontSize:13,lineHeight:17,textAlign:'center'},
  pixelCategoryBox:{borderRadius:1,backgroundColor:'rgba(247,238,207,0.94)'},
  pixelCategoryText:{color:'#344454'},
  // The full tappable target stays transparent. Only each title's actual
  // text has a tightly fitted, softly colored frame below its stage pin.
  checkpointPaperTarget:{position:'absolute',overflow:'visible',zIndex:3},
  examSign:{position:'absolute',height:64,zIndex:4,alignItems:'center',justifyContent:'center',borderRadius:12,
    borderWidth:3,borderColor:'#7a4b16',backgroundColor:'#ffe3a1'},
  examClosed:{backgroundColor:'#e6e0d4',borderColor:'#8d8678'},
  examPassed:{backgroundColor:'#cdeac0',borderColor:'#3f7a2f'},
  examName:{color:'#43301a',fontSize:16,fontWeight:'900',textAlign:'center'},
  examNote:{color:'#43301a',fontSize:12,fontWeight:'700'},
  preschoolStageTopic:{position:'absolute',paddingHorizontal:0,paddingVertical:0,
    backgroundColor:'transparent',borderWidth:0,
    alignItems:'center',justifyContent:'flex-start'},
  stageStack:{position:'absolute',zIndex:5,alignItems:'center'},
  stageTopicStacked:{alignSelf:'stretch',alignItems:'center'},
  // The blue button stays small; the tappable area around it is at least 44px (C27 item 32).
  stageStudyTarget:{marginTop:3,minHeight:44,minWidth:52,alignItems:'center'},
  stageStudy:{minHeight:32,flexDirection:'row',gap:4,justifyContent:'center',alignItems:'center',
    backgroundColor:'#3f548f',borderRadius:8,paddingHorizontal:8,paddingVertical:3},
  stageStudyCompact:{flexDirection:'column',gap:1,minWidth:52,minHeight:44,paddingHorizontal:3},
  stageStudyText:{color:'#fff',fontSize:11,lineHeight:15,fontWeight:'900',textAlign:'center'},
  stageStudySmall:{fontSize:9,lineHeight:12},
  preschoolStageTopicText:{fontSize:12,lineHeight:16,color:'#283e55',
    fontWeight:'900',textAlign:'center',alignSelf:'center',maxWidth:'100%',
    backgroundColor:'rgba(247,241,219,0.95)',borderWidth:1,borderColor:'#8d9f86',
    borderRadius:3,paddingHorizontal:2,paddingVertical:2,overflow:'hidden',...wordKeep},
  preschoolStageTopicSmall:{fontSize:10,lineHeight:14},
  preschoolStageInfoCard:{position:'absolute',zIndex:30,backgroundColor:'#f8f0d8',
    borderWidth:3,borderColor:'#344454',borderRadius:4,padding:10,gap:8,
    shadowColor:'#344454',shadowOpacity:.22,shadowOffset:{width:2,height:3},shadowRadius:2},
  preschoolStageInfoTitle:{fontSize:16,lineHeight:22,fontWeight:'900',color:'#344454'},
  preschoolStageInfoGoal:{fontSize:13,lineHeight:21,color:'#344454',fontWeight:'700'},
  preschoolStageInfoNotice:{fontSize:10,color:'#65715f'},
  preschoolStageInfoActions:{flexDirection:'row',gap:10,justifyContent:'flex-end'},
  preschoolStageInfoClose:{minHeight:44,justifyContent:'center',paddingHorizontal:15,
    backgroundColor:'#d9dfd8',borderRadius:3,borderWidth:1,borderColor:'#344454'},
  preschoolStageInfoPlay:{minHeight:44,justifyContent:'center',paddingHorizontal:15,
    backgroundColor:'#eac68c',borderRadius:3,borderWidth:1,borderColor:'#344454'},
  preschoolStageInfoDisabled:{backgroundColor:'#d8dbd3'},
  preschoolStageInfoActionText:{color:'#344454',fontWeight:'900',fontSize:13},
  stagePin:{position:'absolute',borderRadius:50,backgroundColor:'#fffaf0',borderWidth:3,borderColor:'#d2ae66',
    alignItems:'center',justifyContent:'center',shadowColor:'#24445b',shadowOpacity:0.25,shadowRadius:3,shadowOffset:{width:0,height:2}},
  pixelStagePin:{borderColor:'#344454',borderRadius:50,shadowOpacity:0,backgroundColor:'#fff8e2'},
  extraPin:{backgroundColor:'#f5e6ff',borderColor:'#8b75c0'},
  secretPin:{backgroundColor:'#fce4ed',borderColor:'#d89bba'},
  lockedPin:{backgroundColor:'#d1d5dc',borderColor:'#899ba8',opacity:0.9},
  clearedPin:{backgroundColor:'#c1eedc',borderColor:'#3b9985'},
  perfectPin:{backgroundColor:'#ffeda5',borderColor:'#d7a444'},
  currentPin:{borderColor:'#ffdf8c',backgroundColor:'#fff9d6',borderWidth:4},
  currentStageRing:{position:'absolute',borderRadius:50,borderColor:'#ce4036',borderWidth:2},
  stageNumber:{color:'#354469',fontSize:15,fontWeight:'900'},
  specialNumber:{fontSize:12},
  lockedNumber:{color:'#747f8c'},
  medalFace:{position:'absolute',top:0,bottom:0,left:0,right:0},
  achievementBadge:{width:27,height:27,zIndex:2},
  pinStar:{position:'absolute',top:-11,right:-4},
  pinCheck:{position:'absolute',top:-9,right:-4},
  pinLock:{position:'absolute',bottom:1,fontSize:5,color:'#6d7c91'},
  footer:{padding:14,gap:7,backgroundColor:'#fff9e7',borderRadius:15,borderWidth:1,borderColor:'#e9dbb9'},
  footerTitle:{color:'#4f4775',fontWeight:'900',fontSize:17},
  footerInfo:{color:'#54566d',fontSize:13,lineHeight:21},
  pressed:{opacity:0.65,transform:[{scale:0.97}]},
});
