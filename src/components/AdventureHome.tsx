import { useEffect, useId, useRef, useState } from 'react';
import { Image, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import Svg, {Defs, LinearGradient, Stop, Path, Rect} from 'react-native-svg';
import { worldIslands, type WorldGrade } from '../domain/worldCatalog';
import { trialGradeOptions } from '../domain/trialEntry';
import type { PlayMode } from '../domain/playMode';
import type { GuestActivity } from '../domain/guestActivity';
import { playSound } from '../domain/gameSound';
import VersionNotice from './VersionNotice';
import {openLearnerAccountDialog} from '../domain/learnerAccountDialog';
import {titleMenuLayout,titleMenuArtTop,titleMenuArtHeight,titleMenuLabel,portraitTitleAspectRatio} from '../domain/titleMenuLayout';

const EULER_HOME_ART = require('../../assets/euler-math-title.png');
const EULER_PORTRAIT_ART = require('../../assets/kazu-title-portrait-20261203.webp');
const EULER_MENU_ART:string = require('../../assets/title-menu-aligned.generated.js');
const PUBLIC_HOME_URL = 'https://saaaaayan.github.io/kazu-no-tobira/';
const OFFICIAL_WEBSITE_URL = 'https://kazu-no-tobira.com/';
type HomePanel = 'intro' | 'players' | 'settings' | null;
const titleFont=Platform.select({web:'"Hiragino Maru Gothic ProN", "Yu Gothic", "Meiryo", sans-serif',ios:'Hiragino Sans',android:'sans-serif-medium',default:'sans-serif'});
// Pixel coordinates on the unchanged 1448 × 1086 approved art.
type ArtRect={x:number;y:number;w:number;h:number};
const artRect=(r:ArtRect)=>({left:`${r.x/1448*100}%` as const,top:`${r.y/1086*100}%` as const,width:`${r.w/1448*100}%` as const,height:`${r.h/1086*100}%` as const});
// Live SVG frames keep the stepped gold edges sharp at any button size.
// Labels and accessibility stay in the real Pressable, never in the artwork.
function PortraitButtonFrame({gold=false,small=false}:{gold?:boolean;small?:boolean}){
  const [size,setSize]=useState({width:0,height:0});
  const gradientId='title-frame-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
  const {width:w,height:h}=size;
  const outline=(inset:number)=>{
    const x=inset,y=inset,r=w-inset,b=h-inset,c=small?6:10,k=c/2;
    return `M${x+c} ${y}H${r-c}V${y+k}H${r-k}V${y+c}H${r}V${b-c}H${r-k}V${b-k}H${r-c}V${b}H${x+c}V${b-k}H${x+k}V${b-c}H${x}V${y+c}H${x+k}V${y+k}H${x+c}Z`;
  };
  return <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}
    onLayout={event=>{const {width,height}=event.nativeEvent.layout;setSize(previous=>previous.width===width&&previous.height===height?previous:{width,height});}}>
    {w>30&&h>25&&<Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      <Defs><LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={gold?'#ffecae':'#193a60'}/>
        <Stop offset=".45" stopColor={gold?'#f6d778':'#142c4c'}/>
        <Stop offset="1" stopColor={gold?'#d9a648':'#0c2140'}/>
      </LinearGradient></Defs>
      <Path d={outline(1)} fill="#74501e" stroke="#e8bf67" strokeWidth={1}/>
      <Path d={outline(3)} fill={`url(#${gradientId})`} stroke={gold?'#fff4c7':'#f3d184'} strokeWidth={2}/>
      <Path d={outline(6)} fill="none" stroke={gold?'#b87925':'#8d6b32'} strokeWidth={1}/>
      {!small&&<>{[10,w-13].map((x,i)=><Rect key={i} x={x} y={8} width={3} height={3} fill={gold?'#fff7d4':'#f8e0ab'}/>)}</>}
    </Svg>}
  </View>;
}
function PortraitMenuIcon({kind}:{kind:'players'|'titles'}){
  return <Svg width={24} height={24} viewBox="0 0 16 16" accessible={false}>
    {kind==='players'?<Path fill="#f3d184" d="M3 1H7V2H8V5H7V6H3V5H2V2H3Z M2 7H8V8H9V10H10V15H0V10H1V8H2Z M11 3H14V4H15V7H14V8H11V7H10V4H11Z M11 9H14V10H15V12H16V15H11Z"/>:
      <><Path fill="#f3d184" d="M3 1H13V2H15V5H16V14H0V5H1V2H3Z"/><Path fill="#173455" d="M3 3H13V5H3Z M2 7H14V12H2Z"/><Rect x={6} y={6} width={4} height={4} fill="#f3d184"/><Rect x={7} y={7} width={2} height={2} fill="#173455"/></>}
  </Svg>;
}
export function ModeControls({ mode, onChange }: { mode: PlayMode; onChange: (mode: PlayMode) => void }) {
  return (
    <View style={styles.modeControls}>
      {(['normal', 'test'] as const).map(option => (
        <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: mode === option }}
          onPress={() => onChange(option)}
          style={[styles.modeButton, mode === option && styles.selected, mode === option && option === 'test' && styles.selectedTest]}>
          <Text style={[styles.modeLabel, mode === option && styles.selectedLabel]}>
            {option === 'normal' ? '通常モード' : 'テストモード'}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function ModeBadge({ mode }: { mode: PlayMode }) {
  return <Text style={[styles.badge, mode === 'test' && styles.badgeTest]}>
    {mode === 'normal' ? '通常モード' : 'テストモード・記録なし'}
  </Text>;
}

export default function AdventureHome({ mode, onMode, onStart, onTitles, loading, preview = false, soundOn = true, onSoundChange, soundLevel = 80, onSoundLevelChange, musicOn = true, musicLevel = 30, onMusicChange, onMusicLevelChange, compact = false, guestActivity, onTrialStart, hasAdventureHistory = false }: {
  hasAdventureHistory?: boolean;
  compact?: boolean;
  onTrialStart?: (grade: WorldGrade) => void;
  guestActivity?: GuestActivity;
  mode: PlayMode; onMode: (mode: PlayMode) => void; onStart: () => void;
  onTitles?: () => void; loading: boolean; preview?: boolean;
  soundOn?: boolean; onSoundChange?: (enabled: boolean) => void;
  soundLevel?: number; onSoundLevelChange?: (volume: number) => void;
  musicOn?: boolean; musicLevel?: number; onMusicChange?: (enabled: boolean) => void; onMusicLevelChange?: (volume: number) => void;
}) {
  const [activePanel, setActivePanel] = useState<HomePanel>(null);
  const [shareMessage, setShareMessage] = useState('');
  const [trialPicker, setTrialPicker] = useState(false);
  const [artWidth,setArtWidth]=useState(0);
  const menuScale=artWidth/1448;
  const mainFontSize=titleMenuLabel.main*menuScale;
  const pairFontSize=titleMenuLabel.secondary*menuScale;
  const subFontSize=titleMenuLabel.caption*menuScale;

  const accountEnabled=Platform.OS==='web' && process.env.EXPO_PUBLIC_KAZU_LEARNER_AUTH==='1' && typeof window!=='undefined' && window.location.origin==='https://game.kazu-no-tobira.com';
  const signedIn=accountEnabled && window.parent!==window;
  const [playerName,setPlayerName]=useState('');
  // Only the authenticated account dialog can supply a title name before PIN entry.
  const [titleAccountName,setTitleAccountName]=useState<string|null>(null);
  const accountDialog=useRef<(()=>void)|null>(null);
  useEffect(()=>{
    if(!signedIn)return;
    const receive=(event:MessageEvent)=>{
      if(event.origin!==window.location.origin||event.source!==window.parent||event.data?.channel!=='kazu-learner-account-v1'||event.data.action!=='player-info')return;
      if(typeof event.data.nickname==='string')setPlayerName(event.data.nickname);
    };
    window.addEventListener('message',receive);
    window.parent.postMessage({channel:'kazu-learner-account-v1',action:'player-info'},window.location.origin);
    return ()=>window.removeEventListener('message',receive);
  },[signedIn]);
  function signOut(){
    if(!signedIn)return;
    playSound('tap');
    window.parent.postMessage({channel:'kazu-learner-account-v1',action:'logout'},window.location.origin);
  }
  useEffect(()=>{
    // Read only the existence of the login record, never its credential.
    // The account frame performs restoration and owns authentication.
    if(accountEnabled&&!signedIn){
      try{
        if(window.localStorage.getItem('kazu.learner.login.v1')){
          accountDialog.current=openLearnerAccountDialog(false,setTitleAccountName);
        }
      }catch{/* Browser storage is unavailable. Normal login remains possible. */}
    }
    return ()=>accountDialog.current?.();
  },[accountEnabled,signedIn]);
  function openAccount(register=false){
    playSound('tap');
    closePanel();
    accountDialog.current?.();
    accountDialog.current=openLearnerAccountDialog(register,setTitleAccountName);
  }
  function selectPlayers(){
    if(signedIn){
      playSound('tap');
      closePanel();
      window.parent.postMessage({channel:'kazu-learner-account-v1',action:'players'},window.location.origin);
      return;
    }
    togglePanel('players');
  }
  function togglePanel(panel: Exclude<HomePanel, null>) {
    playSound('tap');
    setShareMessage('');
    setTrialPicker(false);
    setActivePanel(current => current === panel ? null : panel);
  }

  function beginFirstPlay(){
    playSound('tap');
    setShareMessage('');
    setTrialPicker(Boolean(onTrialStart));
    setActivePanel('intro');
  }
  const playerPending=!signedIn&&titleAccountName!==null;
  const adventureLabel=hasAdventureHistory?'ぼうけんを つづける':'ぼうけんを はじめる';

  function closePanel() {
    setActivePanel(null);
    setShareMessage('');
  }

  async function openOfficialWebsite() {
    try {
      await Linking.openURL(OFFICIAL_WEBSITE_URL);
    } catch {
      setShareMessage(OFFICIAL_WEBSITE_URL);
    }
  }

  async function shareHome() {
    setActivePanel(null);
    setShareMessage('');
    try {
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          await navigator.share({ title: '数のトビラ', url: PUBLIC_HOME_URL });
        } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(PUBLIC_HOME_URL);
          setShareMessage('リンクを コピーしたよ！');
        } else {
          setShareMessage(PUBLIC_HOME_URL);
        }
      } else {
        await Share.share({ message: PUBLIC_HOME_URL, title: '数のトビラ' });
      }
    } catch {
      setShareMessage(PUBLIC_HOME_URL);
    }
  }

  return (
    <View style={[styles.hero, compact && styles.portraitHero]}>
      {accountEnabled && !signedIn && titleAccountName===null && <View style={styles.accountBar} testID="title-account-entry">
        <Text style={styles.accountCaption}>{compact?'とうろくなしで あそべるよ':'ゲストプレイ中'}</Text>
        <View style={styles.accountActions}>
          <Pressable accessibilityRole="button" accessibilityLabel="ログイン" onPress={()=>openAccount()} style={styles.accountButton}><Text style={styles.accountLabel}>ログイン</Text></Pressable>
          {!compact && <Pressable accessibilityRole="button" accessibilityLabel="新規ユーザー登録" onPress={()=>openAccount(true)} style={[styles.accountButton,styles.accountPrimary]}><Text style={styles.accountPrimaryLabel}>無料ユーザー登録</Text></Pressable>}
        </View>
      </View>}
      {(signedIn || titleAccountName!==null) && <View style={styles.accountBar} testID="title-player-entry">
        <Text style={[styles.accountCaption,styles.playerCaption]}>{signedIn?(playerName ? playerName+' の ぼうけん' : 'ぼうけん'):(compact?'ログイン中・プレイヤー未選択':(titleAccountName?titleAccountName+' の ぼうけん':'プレイヤーを えらんでね'))}</Text>
        {(!compact||!playerPending) && <View style={styles.accountActions}>
          <Pressable accessibilityRole="button" accessibilityLabel="保護者メニュー" disabled={!signedIn} onPress={()=>{if(!signedIn)return;playSound('tap');window.parent.postMessage({channel:'kazu-learner-account-v1',action:'parent-menu'},window.location.origin);}} style={styles.accountButton}><Text style={styles.accountLabel}>保護者メニュー</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="ログアウト" disabled={!signedIn} onPress={signOut} style={styles.accountButton}><Text style={styles.accountLabel}>ログアウト</Text></Pressable>
        </View>}
      </View>}
      {compact ? <>
        <View testID="portrait-title-art" style={styles.portraitArtwork}>
          <Image source={EULER_PORTRAIT_ART} resizeMode="contain" accessible accessibilityLabel="数のトビラ。星空と数学記号、トビラの前に立つオイラー。"
            style={styles.illustration}/>
        </View>
        <View testID="portrait-title-menu" style={styles.portraitMenu}>
          {playerPending ? <Text accessibilityRole="header" style={styles.portraitPrompt}>だれが あそぶ？</Text> : signedIn ? <>
            <Pressable testID="portrait-adventure" accessibilityRole="button" accessibilityLabel={adventureLabel} disabled={loading} accessibilityState={{disabled:loading}}
              onPress={onStart} style={({pressed})=>[styles.portraitAction,styles.portraitGold,loading&&styles.portraitDisabled,pressed&&styles.portraitPressed]}>
              <PortraitButtonFrame gold/><Text style={[styles.portraitActionText,styles.portraitGoldText]}>▶ {adventureLabel}</Text>
            </Pressable>
            <View style={styles.portraitRow}>
              <Pressable accessibilityRole="button" accessibilityLabel="プレイヤー きりかえ" onPress={selectPlayers} style={({pressed})=>[styles.portraitAction,styles.portraitHalf,pressed&&styles.portraitPressed]}>
                <PortraitButtonFrame/><View style={styles.portraitIconLabel}><PortraitMenuIcon kind="players"/><Text style={styles.portraitActionText}>プレイヤー</Text></View><Text style={styles.portraitActionCaption}>きりかえ</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="しょうごう あつめた たからもの" onPress={onTitles ?? onStart} style={({pressed})=>[styles.portraitAction,styles.portraitHalf,pressed&&styles.portraitPressed]}>
                <PortraitButtonFrame/><View style={styles.portraitIconLabel}><PortraitMenuIcon kind="titles"/><Text style={styles.portraitActionText}>しょうごう</Text></View><Text style={styles.portraitActionCaption}>あつめた たからもの</Text>
              </Pressable>
            </View>
          </> : <>
            <Pressable testID="portrait-first-play" accessibilityRole="button" accessibilityLabel="はじめて あそぶ" disabled={loading} accessibilityState={{disabled:loading,expanded:activePanel==='intro'}}
              onPress={beginFirstPlay} style={({pressed})=>[styles.portraitAction,styles.portraitGold,loading&&styles.portraitDisabled,pressed&&styles.portraitPressed]}>
              <PortraitButtonFrame gold/><Text style={[styles.portraitActionText,styles.portraitGoldText]}>▶ はじめて あそぶ</Text>
            </Pressable>
            {accountEnabled && <Pressable accessibilityRole="button" accessibilityLabel="無料ユーザー登録" onPress={()=>openAccount(true)}
              style={({pressed})=>[styles.portraitAction,pressed&&styles.portraitPressed]}>
              <PortraitButtonFrame/><Text style={styles.portraitActionText}>無料ユーザー登録</Text><Text style={styles.portraitActionCaption}>ぼうけんの きろくを のこそう</Text>
            </Pressable>}
          </>}
          {!playerPending && <View style={styles.portraitRow}>
            <Pressable accessibilityRole="button" accessibilityLabel="せってい" accessibilityState={{expanded:activePanel==='settings'}} onPress={()=>togglePanel('settings')}
              style={({pressed})=>[styles.portraitUtility,pressed&&styles.portraitPressed]}><PortraitButtonFrame small/><Text style={styles.portraitUtilityText}>⚙ せってい</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="きょうゆう" onPress={shareHome}
              style={({pressed})=>[styles.portraitUtility,pressed&&styles.portraitPressed]}><PortraitButtonFrame small/><Text style={styles.portraitUtilityText}>↗ きょうゆう</Text></Pressable>
          </View>}
        </View>
      </> : <View style={styles.illustrationFrame} onLayout={event=>setArtWidth(event.nativeEvent.layout.width)}>
        <Image source={EULER_HOME_ART} resizeMode="stretch" style={styles.illustration} accessible
          accessibilityLabel="数のトビラ。数学記号と、トビラの前に立つオイラー。下部に冒険開始などのメニューがある。" />
        <View pointerEvents="none" style={styles.alignedMenu}>
          <Image source={{uri:EULER_MENU_ART}} resizeMode="stretch" accessible={false} style={styles.illustration}/>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="ぼうけんを つづける"
          accessibilityState={{ disabled: loading }} disabled={loading} onPress={onStart}
          style={({ pressed }) => [styles.artHit, styles.artResumeHit, pressed && styles.artPressed]}>
          <Text numberOfLines={1} style={[styles.artMainLabel,{fontSize:mainFontSize,lineHeight:mainFontSize*1.2,color:'#10213b'}]}>▶ ぼうけんを つづける</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="はじめて あそぶ"
          accessibilityState={{ expanded: activePanel === 'intro' }} onPress={() => togglePanel('intro')}
          style={({ pressed }) => [styles.artHit, styles.artIntroHit, pressed && styles.artPressed]}>
          <Text numberOfLines={1} style={[styles.artMainLabel,{fontSize:mainFontSize,lineHeight:mainFontSize*1.2}]}>▶ はじめて あそぶ</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={signedIn?'プレイヤー きりかえ':'プレイヤー きりかえ・ついか'}
          accessibilityState={{ expanded: activePanel === 'players' }} onPress={selectPlayers}
          style={({ pressed }) => [styles.artHit, styles.artPlayersHit, pressed && styles.artPressed]}>
          <View style={[styles.artPairLabel,{width:titleMenuLabel.textColumn*menuScale,left:(titleMenuLayout.players.w-(titleMenuLabel.iconColumn+titleMenuLabel.gap+titleMenuLabel.textColumn))/2*menuScale+(titleMenuLabel.iconColumn+titleMenuLabel.gap)*menuScale}]}><Text numberOfLines={1} style={[styles.artMainLabel,{fontSize:pairFontSize,lineHeight:pairFontSize*1.15}]}>プレイヤー</Text><Text numberOfLines={1} style={[styles.artMainLabel,{fontSize:subFontSize,lineHeight:subFontSize*1.2}]}>{signedIn?'きりかえ':'きりかえ・ついか'}</Text></View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="しょうごう あつめた たからもの"
          onPress={onTitles ?? onStart}
          style={({ pressed }) => [styles.artHit, styles.artTitlesHit, pressed && styles.artPressed]}>
          <View style={styles.artPairLabel}><Text numberOfLines={1} style={[styles.artMainLabel,{fontSize:pairFontSize,lineHeight:pairFontSize*1.15}]}>しょうごう</Text><Text numberOfLines={1} style={[styles.artMainLabel,{fontSize:subFontSize,lineHeight:subFontSize*1.2}]}>あつめた たからもの</Text></View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="せってい"
          accessibilityState={{ expanded: activePanel === 'settings' }} onPress={() => togglePanel('settings')}
          style={({ pressed }) => [styles.artHit, styles.artSettingsHit, pressed && styles.artPressed]} />
        <Pressable accessibilityRole="button" accessibilityLabel="きょうゆう" onPress={shareHome}
          style={({ pressed }) => [styles.artHit, styles.artShareHit, pressed && styles.artPressed]} />
      </View>}
      {(activePanel !== null || shareMessage !== '') && (
        <View style={compact ? styles.portraitOverlayHost : styles.desktopOverlayHost} pointerEvents="box-none">
          <View style={[styles.overlayPanel, (activePanel === 'settings' || activePanel === 'intro') && styles.settingsOverlay, compact && styles.portraitOverlay]}>
            <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:7}}>
            <Pressable accessibilityRole="button" accessibilityLabel="メニューを とじる"
              onPress={closePanel} style={styles.closeButton}>
              <Text style={styles.closeLabel}>× とじる</Text>
            </Pressable>
            {activePanel === 'intro' && onTrialStart && <>
              <Text accessibilityRole="header" style={styles.noteTitle}>{trialPicker ? 'なんねんせい？' : 'はじめての ぼうけん'}</Text>
              {trialPicker ? <>
                <Text style={styles.noteText}>あそんでみたい がくねんを えらんでね。</Text>
                <View style={styles.trialGrid}>
                  {trialGradeOptions.map(({grade,label,stage}) => <Pressable key={grade.id} accessibilityRole="button"
                    accessibilityLabel={label+'の もんだい'} accessibilityState={{disabled:loading||!stage}}
                    disabled={loading||!stage} onPress={()=>{closePanel();onTrialStart(grade);}}
                    style={[styles.trialGradeButton,(!stage||loading)&&styles.portraitDisabled]}>
                    <Text style={styles.panelButtonText}>{label}</Text>
                    {!stage && <Text style={styles.trialGradeNote}>じゅんびちゅう</Text>}
                  </Pressable>)}
                </View>
                <Pressable accessibilityRole="button" onPress={()=>setTrialPicker(false)} style={styles.modeButton}><Text style={styles.modeLabel}>もどる</Text></Pressable>
              </> : <>
                <Text style={styles.noteText}>オイラーと いっしょに、かずの せかいへ！</Text>
                <Pressable accessibilityRole="button" onPress={()=>setTrialPicker(true)} style={styles.panelButton}>
                  <Text style={styles.panelButtonText}>▶ ちょっと あそんでみる</Text>
                </Pressable>
                <Text style={styles.noteText}>とうろくなしで 10もんに ちょうせん。きろくは のこらないよ。</Text>
                <Text style={styles.noteTitle}>ぼうけんを はじめる</Text>
                {accountEnabled && !signedIn ? <Pressable accessibilityRole="button" onPress={()=>openAccount(true)} style={styles.panelButton}><Text style={styles.panelButtonText}>無料ユーザー登録</Text></Pressable> : <Text style={styles.noteText}>無料のユーザー登録・ログインは準備中です。</Text>}
                <Pressable accessibilityRole="button" onPress={()=>{closePanel();onStart();}} disabled={loading} style={styles.modeButton}>
                  <Text style={styles.modeLabel}>開発中の全体マップを見る（試作確認）</Text>
                </Pressable>
              </>}
            </>}
            {activePanel === 'intro' && !onTrialStart && <>
              <Text style={styles.noteTitle}>はじめての ぼうけん</Text>
              <Text style={styles.noteText}>せかいちずから しまを えらんで、もんだいに ちょうせんしよう。</Text>
              <Text style={styles.noteText}>こまったら ヒントを みてね。オイラーと {worldIslands.length}の しまを めぐろう！</Text>
              <Pressable accessibilityRole="button" disabled={loading} onPress={onStart} style={styles.panelButton}>
                <Text style={styles.panelButtonText}>▶ ぼうけんを はじめる</Text>
              </Pressable>
            </>}
            {activePanel === 'players' && <>
              <Text style={styles.noteTitle}>プレイヤー</Text>
              {accountEnabled && !signedIn ?
                <Pressable accessibilityRole="button" onPress={()=>openAccount()} style={styles.panelButton}>
                  <Text style={styles.panelButtonText}>ログイン・無料登録（保護者の方へ）</Text>
                </Pressable> : signedIn ? <Pressable accessibilityRole="button" onPress={selectPlayers} style={styles.panelButton}><Text style={styles.panelButtonText}>プレイヤーを きりかえる</Text></Pressable> : <Text style={styles.noteText}>とうろく・きりかえは、じゅんびちゅう だよ。</Text>}
            </>}
            {activePanel === 'settings' && <>
              <Text style={styles.noteTitle}>せってい</Text>
              <ModeControls mode={mode} onChange={onMode} />
              {onMusicChange && <Pressable testID="home-music-toggle" accessibilityRole="switch" accessibilityLabel="BGM" accessibilityState={{checked:musicOn}} onPress={()=>onMusicChange(!musicOn)} style={styles.panelButton}>
                <Text style={styles.panelButtonText}>BGM：{musicOn ? 'ON（あり）' : 'OFF（なし）'}</Text>
              </Pressable>}
              {onMusicLevelChange && <View style={{gap:5}}>
                <Text style={styles.noteText}>BGMの おおきさ：{musicLevel}%</Text>
                <View accessible accessibilityLabel={`BGM音量 ${musicLevel}%`} style={styles.volumeTrack}><View style={[styles.volumeFill,{width:`${musicLevel}%`}]}/></View>
                <View style={styles.volumeControls}>
                  <Pressable accessibilityRole="button" accessibilityLabel="BGM音量を下げる" disabled={musicLevel<=0} onPress={()=>onMusicLevelChange(Math.max(0,musicLevel-10))} style={[styles.modeButton,{flex:1,opacity:musicLevel<=0?.45:1}]}><Text style={styles.modeLabel}>− ちいさく</Text></Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="BGM音量を上げる" disabled={musicLevel>=100} onPress={()=>onMusicLevelChange(Math.min(100,musicLevel+10))} style={[styles.modeButton,{flex:1,opacity:musicLevel>=100?.45:1}]}><Text style={styles.modeLabel}>＋ おおきく</Text></Pressable>
                </View>
              </View>}
              {onSoundChange && <Pressable testID="home-sound-toggle" accessibilityRole="switch" accessibilityLabel="こうかおん" accessibilityState={{checked:soundOn}} onPress={()=>onSoundChange(!soundOn)} style={styles.panelButton}>
                <Text style={styles.panelButtonText}>こうかおん：{soundOn ? 'ON（あり）' : 'OFF（なし）'}</Text>
              </Pressable>}
              {onSoundLevelChange && <View style={{gap:5}}>
                <Text style={styles.noteText}>おとの おおきさ（音量）：{soundLevel}%</Text>
                <View accessible accessibilityLabel={`音量 ${soundLevel}%`} style={styles.volumeTrack}><View style={[styles.volumeFill,{width: `${soundLevel}%`}]}/></View>
                <View style={styles.volumeControls}>
                  <Pressable testID="sound-volume-down" accessibilityRole="button" accessibilityLabel="音量を下げる" accessibilityState={{disabled:soundLevel<=0}} disabled={soundLevel<=0} onPress={()=>onSoundLevelChange(Math.max(0,soundLevel-10))} style={[styles.modeButton,{flex:1,opacity:soundLevel<=0?.45:1}]}><Text style={styles.modeLabel}>− ちいさく</Text></Pressable>
                  <Pressable testID="sound-volume-up" accessibilityRole="button" accessibilityLabel="音量を上げる" accessibilityState={{disabled:soundLevel>=100}} disabled={soundLevel>=100} onPress={()=>onSoundLevelChange(Math.min(100,soundLevel+10))} style={[styles.modeButton,{flex:1,opacity:soundLevel>=100?.45:1}]}><Text style={styles.modeLabel}>＋ おおきく</Text></Pressable>
                </View>
              </View>}
              {soundOn && <Pressable accessibilityRole="button" disabled={soundLevel===0} accessibilityState={{disabled:soundLevel===0}} onPress={()=>playSound('correct')} style={[styles.modeButton,{opacity:soundLevel===0?.45:1}]}><Text style={styles.modeLabel}>せいかいの おとを ためす ♪</Text></Pressable>}
              <Text style={styles.noteText}>{mode === 'test'
                ? 'テストモードでは きろくは のこらないよ。'
                : 'あそんだ きろくを のこして すすもう。'}</Text>
              {guestActivity && <View style={{gap:6,borderTopWidth:1,borderTopColor:'#7a745c',paddingTop:10,marginTop:8}}>
                <Text style={styles.noteTitle}>保護者の方へ：利用状況</Text>
                <Text style={styles.noteText}>サービス改善のため、ランダムなブラウザID・アクセス日時・ステージの開始と終了を自動記録します。専用DBで最大90日間の履歴を管理します。氏名や位置情報は収集しません。記録を停止しても遊べます。</Text>
                <Pressable accessibilityRole="switch" accessibilityLabel="利用状況の記録" accessibilityState={{checked:guestActivity.consent==='yes'}} onPress={()=>guestActivity.choose(guestActivity.consent==='yes'?'no':'yes')} style={styles.modeButton}>
                  <Text style={styles.modeLabel}>{guestActivity.consent==='yes'?'利用状況の記録を停止する':'利用状況の記録を再開する'}</Text>
                </Pressable>
              </View>}
            </>}
            {shareMessage !== '' && <Text style={styles.noteText} selectable>{shareMessage}</Text>}
            </ScrollView>
          </View>
        </View>
      )}
      {Platform.OS==='web' ? (
        <a href={OFFICIAL_WEBSITE_URL} target="_blank" rel="noopener noreferrer"
          aria-label="数のトビラ 公式ホームページ（新しいタブ）" data-testid="official-website-link"
          style={{display:'flex',flexDirection:'column',minHeight:44,alignItems:'center',justifyContent:'center',boxSizing:'border-box',width:'100%',padding:'6px 12px',textDecoration:'none'}}>
          <Text style={styles.officialWebsiteLabel}>公式ホームページ ↗</Text>
          <Text style={styles.officialWebsiteUrl}>{OFFICIAL_WEBSITE_URL}</Text>
        </a>
      ) : (
        <Pressable accessibilityRole="link" accessibilityLabel="数のトビラ 公式ホームページ" testID="official-website-link"
          onPress={openOfficialWebsite} style={({pressed})=>[styles.officialWebsiteLink,pressed&&styles.portraitPressed]}>
          <Text style={styles.officialWebsiteLabel}>公式ホームページ ↗</Text>
          <Text style={styles.officialWebsiteUrl}>{OFFICIAL_WEBSITE_URL}</Text>
        </Pressable>
      )}
      {!preview && <VersionNotice />}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    width: '100%', maxWidth: 1050, alignSelf: 'center',
    backgroundColor: '#0c2140', borderRadius: 22, overflow: 'hidden',
    alignItems: 'center',
  },
  accountBar:{width:'100%',padding:10,backgroundColor:'#0c2140',borderBottomWidth:1,borderBottomColor:'#ad9156',flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8},
  accountCaption:{fontFamily:titleFont,color:'#e7d5ad',fontSize:12,fontWeight:'700'},
  playerCaption:{flexShrink:1,minWidth:0,maxWidth:'100%',fontSize:14},
  accountActions:{flexDirection:'row',flexWrap:'wrap',gap:8,flexGrow:1,justifyContent:'flex-end'},
  accountButton:{minHeight:44,paddingHorizontal:14,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:'#e7c77e',borderRadius:6,backgroundColor:'#172f4d'},
  accountPrimary:{backgroundColor:'#f3d184'},
  accountLabel:{fontFamily:titleFont,color:'#fff0c8',fontWeight:'800',fontSize:14},
  accountPrimaryLabel:{fontFamily:titleFont,color:'#102b3c',fontWeight:'900',fontSize:14},
  officialWebsiteLink: { minHeight:44, justifyContent:'center', alignItems:'center', paddingHorizontal:12, paddingVertical:6, width:'100%' },
  officialWebsiteLabel: { fontFamily:titleFont,color:'#f8e0ab', fontSize:14, fontWeight:'700', textDecorationLine:'underline', textAlign:'center' },
  officialWebsiteUrl: { fontFamily:titleFont,color:'#e7d5ad', fontSize:11, textAlign:'center' },
  portraitHero: { flexGrow:1, maxWidth:600, borderRadius:14, paddingBottom:8 },
  portraitArtwork:{width:'100%',aspectRatio:portraitTitleAspectRatio,flexShrink:0,backgroundColor:'#0c2140'},
  portraitMenu:{width:'100%',paddingHorizontal:12,paddingVertical:10,gap:9,flexGrow:1,justifyContent:'center',backgroundColor:'#0c2140'},
  portraitRow:{flexDirection:'row',gap:9,alignItems:'stretch'},
  portraitAction:{minHeight:56,justifyContent:'center',alignItems:'center',paddingVertical:12,paddingHorizontal:10},
  portraitGold:{minHeight:62},
  portraitIconLabel:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5},
  portraitHalf:{flex:1,minWidth:0},
  portraitActionText:{fontFamily:titleFont,color:'#fff0c8',fontWeight:'800',fontSize:17,textAlign:'center'},
  portraitGoldText:{color:'#10213b',fontSize:20},
  portraitActionCaption:{fontFamily:titleFont,color:'#e7d5ad',fontSize:12,textAlign:'center',marginTop:2},
  portraitUtility:{flex:1,minHeight:44,alignItems:'center',justifyContent:'center'},
  portraitUtilityText:{fontFamily:titleFont,color:'#fff0c8',fontSize:15,fontWeight:'700'},
  portraitPrompt:{fontFamily:titleFont,color:'#fff0c8',fontSize:20,fontWeight:'800',textAlign:'center'},
  portraitDisabled: { opacity:.55 },
  portraitPressed: { opacity:.75 },
  portraitOverlayHost: { position:'absolute', top:0, bottom:0, left:0, right:0, zIndex:10 },
  desktopOverlayHost: { position:'absolute', top:0, left:0, right:0, bottom:0, zIndex:10 },
  portraitOverlay: { top:8, bottom:8, left:8, right:8, maxHeight:undefined, maxWidth:undefined },
  illustrationFrame: {
    position: 'relative', width: '100%', aspectRatio: 1448 / 1086,
    overflow: 'hidden',
  },
  illustration: { width: '100%', height: '100%' },
  artHit: { position: 'absolute', backgroundColor: 'transparent', borderRadius: 0,alignItems:'center',justifyContent:'center' },
  alignedMenu:{position:'absolute',left:0,width:'100%',top:`${titleMenuArtTop/1086*100}%`,height:`${titleMenuArtHeight/1086*100}%`},
  artMainLabel:{fontFamily:titleFont,fontWeight:'800',color:'#fff0c8',textAlign:'center',includeFontPadding:false},
  artPairLabel:{position:'absolute',top:0,bottom:0,alignItems:'center',justifyContent:'center'},
  artPressed: { backgroundColor: 'rgba(255,242,190,0.16)' },
  // Source-image positions. All rectangles are inset within their illustrated buttons.
  artResumeHit: artRect(titleMenuLayout.resume),
  artIntroHit: artRect(titleMenuLayout.intro),
  artPlayersHit: artRect(titleMenuLayout.players),
  artTitlesHit: artRect(titleMenuLayout.titles),
  artSettingsHit: { left: '2.2%', top: '89.0%', width: '5.8%', height: '8%' },
  artShareHit: { left: '92.0%', top: '89.0%', width: '5.8%', height: '8%' },
  overlayPanel: {
    position: 'absolute', top: '14%', left: '7%', right: '7%',
    maxWidth: 620, alignSelf: 'center', backgroundColor: '#112a47',
    borderWidth: 3, borderColor: '#e9d5a4', padding: 12,
    gap: 7, shadowColor: '#041422', shadowOpacity: 0.8,
    shadowRadius: 0, shadowOffset: { width: 5, height: 5 }, elevation: 6,
  },
  settingsOverlay: { top: '3%', maxHeight: '94%' },
  volumeTrack: { height: 12, backgroundColor:'#35465c', borderRadius:6, overflow:'hidden' },
  volumeFill: { height:'100%', backgroundColor:'#f3d184', borderRadius:6 },
  volumeControls: { flexDirection:'row', gap:8 },
  closeButton: { minHeight: 36, alignSelf: 'flex-end', justifyContent: 'center', paddingHorizontal: 10 },
  closeLabel: { fontFamily:titleFont,color: '#fff0c8', fontSize: 14, fontWeight: '900' },
  noteTitle: { fontFamily:titleFont,color: '#f8e0ab', fontWeight: '900', fontSize: 19 },
  noteText: { fontFamily:titleFont,color: '#f4eedb', fontSize: 14, fontWeight: '700', lineHeight: 20 },
  trialGrid: {flexDirection:'row',flexWrap:'wrap',gap:7},
  trialGradeButton: {minHeight:48,flexBasis:'29%',flexGrow:1,justifyContent:'center',alignItems:'center',backgroundColor:'#f3d184',borderRadius:6,padding:5},
  trialGradeNote: {color:'#102b3c',fontSize:11},
  panelButton: { alignItems: 'center', justifyContent: 'center', minHeight: 44, backgroundColor: '#f3d184', borderRadius: 0 },
  panelButtonText: { fontFamily:titleFont,color: '#102b3c', fontWeight: '900', fontSize: 16 },
  modeControls: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 7 },
  modeButton: {
    minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 8,
    paddingHorizontal: 12, backgroundColor: '#e7edf0', borderWidth: 1, borderColor: '#b9cdcf',
  },
  selected: { backgroundColor: '#1c5c59', borderColor: '#88b7aa' },
  selectedTest: { backgroundColor: '#614c8c', borderColor: '#c8b3ed' },
  modeLabel: { fontFamily:titleFont,color: '#223c52', fontSize: 13, fontWeight: '800' },
  selectedLabel: { color: '#fff' },
  badge: {
    alignSelf: 'flex-start', paddingVertical: 5, paddingHorizontal: 9,
    backgroundColor: '#d8ede6', color: '#174b46', fontWeight: '800',
    borderRadius: 12, fontSize: 12, overflow: 'hidden',
  },
  badgeTest: { backgroundColor: '#e9dcfb', color: '#4c346c' },
});
