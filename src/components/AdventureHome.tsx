import { ruby } from './Ruby';
import { useEffect, useId, useRef, useState, type ComponentRef } from 'react';
import { Image, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, {Defs, LinearGradient, Stop, Path, Rect} from 'react-native-svg';
import { worldIslands, type WorldGrade } from '../domain/worldCatalog';
import { trialGradeOptions, islandHasQuestions } from '../domain/trialEntry';
import type { PlayMode } from '../domain/playMode';
import type { GuestActivity } from '../domain/guestActivity';
import { playSound } from '../domain/gameSound';
import VersionNotice from './VersionNotice';
import SettingsExtras from './SettingsExtras';
import InstallSteps, {InstallPicture,currentPlatform,useInstallState} from './InstallSteps';
import {askInstall,installLabel} from '../domain/installApp';
import {openLearnerAccountDialog} from '../domain/learnerAccountDialog';
import {holdAnywhere} from '../domain/holdAnywhere';
import {titleMenuArtTop,portraitTitleAspectRatio} from '../domain/titleMenuLayout';
import { useGameViewport } from './ScreenSizeFrame';
import {showFreshStart,freshStartPress,savedLoginKey,type FreshStartStep} from '../domain/freshStart';
import {browserNumber} from '../domain/ownerDevice';
import {guestDeviceNumber} from '../domain/playServer';
import {questionDatabaseEnabled} from '../domain/devDrafts';

const EULER_HOME_ART = require('../../assets/euler-math-title.png');
const EULER_PORTRAIT_ART = require('../../assets/kazu-title-portrait-20261203.webp');
const PUBLIC_HOME_URL = 'https://saaaaayan.github.io/kazu-no-tobira/';
const OFFICIAL_WEBSITE_URL = 'https://kazu-no-tobira.com/';
type HomePanel = 'intro' | 'players' | 'settings' | 'reset' | 'install' | null;
function hasSavedLogin(){try{return window.localStorage.getItem(savedLoginKey)!==null;}catch{return false;}}
const titleFont=Platform.select({web:'"Hiragino Maru Gothic ProN", "Yu Gothic", "Meiryo", sans-serif',ios:'Hiragino Sans',android:'sans-serif-medium',default:'sans-serif'});
// Live SVG frames keep the stepped gold edges sharp at any button size.
// Labels and accessibility stay in the real Pressable, never in the artwork.
function TitleButtonFrame({gold=false,small=false}:{gold?:boolean;small?:boolean}){
  const [size,setSize]=useState({width:0,height:0});
  const gradientId='title-frame-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
  const {width:w,height:h}=size;
  const outline=(inset:number)=>{
    const x=inset,y=inset,r=w-inset,b=h-inset,c=small?6:10,k=c/2;
    return `M${x+c} ${y}H${r-c}V${y+k}H${r-k}V${y+c}H${r}V${b-c}H${r-k}V${b-k}H${r-c}V${b}H${x+c}V${b-k}H${x+k}V${b-c}H${x}V${y+c}H${x+k}V${y+k}H${x+c}Z`;
  };
  // The SVG needs a measured size. Until (or unless) the layout event arrives the
  // plain colours keep the button and its label visible.
  const drawn=w>30&&h>25;
  return <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,!drawn&&(gold?styles.frameFallbackGold:styles.frameFallback)]}
    onLayout={event=>{const {width,height}=event.nativeEvent.layout;setSize(previous=>previous.width===width&&previous.height===height?previous:{width,height});}}>
    {drawn&&<Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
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
function TitleMenuIcon({kind,small=false}:{kind:'players'|'titles'|'settings'|'share';small?:boolean}){
  return <Svg width={small?18:24} height={small?18:24} viewBox="0 0 16 16" accessible={false}>
    {kind==='players'?<Path fill="#f3d184" d="M3 1H7V2H8V5H7V6H3V5H2V2H3Z M2 7H8V8H9V10H10V15H0V10H1V8H2Z M11 3H14V4H15V7H14V8H11V7H10V4H11Z M11 9H14V10H15V12H16V15H11Z"/>:
     kind==='titles'?<Path fill="#f3d184" d="M4 1H12V3H15V7H14V9H11V10H9V13H12V15H4V13H7V10H5V9H2V7H1V3H4Z M3 5V7H4V5Z M12 5V7H13V5Z" fillRule="evenodd"/>:
     kind==='settings'?<Path fill="#f3d184" fillRule="evenodd" d="M6 0H10V2H12V4H14V6H16V10H14V12H12V14H10V16H6V14H4V12H2V10H0V6H2V4H4V2H6Z M6 6V10H10V6Z"/>:
     <Path fill="none" stroke="#f3d184" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" d="M8 11V1 M4.5 4.5L8 1 11.5 4.5 M3 8H1.5V14.5H14.5V8H13"/>}
  </Svg>;
}
export function ModeBadge({ mode }: { mode: PlayMode }) {
  // Only the views that keep no record (the administrator's and the review ones) say so.
  return mode === 'test' ? <Text style={[styles.badge, styles.badgeTest]}>記録なし</Text> : null;
}

export default function AdventureHome({ mode, onStart, onTitles, loading, preview = false, soundOn = true, onSoundChange, soundLevel = 80, onSoundLevelChange, musicOn = true, musicLevel = 30, onMusicChange, onMusicLevelChange, compact = false, guestActivity, onTrialStart, onDeparture, onGuestContinue, hasAdventureHistory = false, guest = false, onGrowth }: {
  // The growth path, for registered players (C72).
  onGrowth?: () => void;
  /** Playing without an account: this browser's record can be erased. */
  guest?: boolean;
  /** A guest who has already chosen an island goes back to the map (SR-G08). */
  onGuestContinue?: () => void;
  hasAdventureHistory?: boolean;
  compact?: boolean;
  onTrialStart?: (grade: WorldGrade) => void;
  // The departure door, with the present school grade ('general' for a grown-up).
  onDeparture?: (grade: string) => void;
  guestActivity?: GuestActivity;
  mode: PlayMode; onStart: () => void;
  onTitles?: () => void; loading: boolean; preview?: boolean;
  soundOn?: boolean; onSoundChange?: (enabled: boolean) => void;
  soundLevel?: number; onSoundLevelChange?: (volume: number) => void;
  musicOn?: boolean; musicLevel?: number; onMusicChange?: (enabled: boolean) => void; onMusicLevelChange?: (volume: number) => void;
}) {
  // On a phone the whole title fits one screen (owner, 2027-01-02): the picture takes the room
  // the controls leave, and on a low screen the controls are packed closer.
  const room=useGameViewport();
  // An ordinary Android phone with its bars showing is about 412×745; small ones go down to 320×500.
  const low=compact&&room.height<800;
  const tiny=low&&(room.height<600||room.width<340);
  // The picture is as wide as the buttons under it. On a short screen its foot (the water) is cut
  // off; the title and the door stay.
  const pictureSide=tiny?8:12;
  const pictureHeight=(Math.min(room.width-12,600)-pictureSide*2)/portraitTitleAspectRatio;
  const [activePanel, setActivePanel] = useState<HomePanel>(null);
  const [shareMessage, setShareMessage] = useState('');
  const [startChosen, setStartChosen] = useState(false);
  const accountEnabled=Platform.OS==='web' && process.env.EXPO_PUBLIC_KAZU_LEARNER_AUTH==='1' && typeof window!=='undefined' && window.location.origin==='https://game.kazu-no-tobira.com';
  const signedIn=accountEnabled && window.parent!==window;
  const [kidDevice,setKidDevice]=useState<boolean|null>(null); // unknown until the account screen says
  const [playerName,setPlayerName]=useState('');
  // Only the authenticated account dialog can supply a title name before PIN entry.
  const [titleAccountName,setTitleName]=useState<string|null>(null);
  const accountDialog=useRef<(()=>void)|null>(null);
  // The account frame writes and removes the login on its own, so what is on
  // screen has to be told: after logging out, the guest's buttons come back.
  const [savedLogin,setSavedLogin]=useState(hasSavedLogin);
  function setTitleAccountName(name:string|null){setTitleName(name);setSavedLogin(hasSavedLogin());}
  useEffect(()=>{
    if(Platform.OS!=='web'||typeof window==='undefined'||!window.addEventListener)return;
    const read=()=>setSavedLogin(hasSavedLogin());
    window.addEventListener('storage',read);
    return ()=>window.removeEventListener('storage',read);
  },[]);
  useEffect(()=>{
    if(!signedIn)return;
    const receive=(event:MessageEvent)=>{
      if(event.origin!==window.location.origin||event.source!==window.parent||event.data?.channel!=='kazu-learner-account-v1'||event.data.action!=='player-info')return;
      if(typeof event.data.nickname==='string')setPlayerName(event.data.nickname);
      setKidDevice(event.data.kid_device===true);
    };
    window.addEventListener('message',receive);
    window.parent.postMessage({channel:'kazu-learner-account-v1',action:'player-info'},window.location.origin);
    return ()=>window.removeEventListener('message',receive);
  },[signedIn]);
  // On a child's device the guardian holds anywhere on this title screen for three seconds to get
  // back. The map, the questions and the other screens do not have this component, so no hold there.
  useEffect(()=>{
    if(!signedIn||!kidDevice)return;
    const page=document.documentElement,before=page.getAttribute('style');
    // No selected text and no phone menu while the finger stays.
    for(const name of ['user-select','-webkit-user-select','-webkit-touch-callout'])page.style.setProperty(name,'none');
    const release=holdAnywhere(window,()=>window.parent.postMessage({channel:'kazu-learner-account-v1',action:'kid-exit'},window.location.origin));
    return ()=>{release();if(before===null)page.removeAttribute('style');else page.setAttribute('style',before);};
  },[signedIn,kidDevice]);
  // The bar around the game is part of the title screen only while this is showing.
  useEffect(()=>{
    if(!signedIn)return;
    const tell=(shown:boolean)=>window.parent.postMessage({channel:'kazu-learner-account-v1',action:'title-screen',shown},window.location.origin);
    tell(true);
    return ()=>tell(false);
  },[signedIn]);
  function titleArt(testID:string,style:StyleProp<ViewStyle>,image:React.ReactNode){
    return <View testID={testID} style={style}>{image}</View>;
  }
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
  // The short number by which the administrator tells this browser apart (server-graded guests only).
  const [deviceNumber,setDeviceNumber]=useState<string>();
  useEffect(()=>{
    if(activePanel!=='settings'||Platform.OS!=='web'||typeof window==='undefined')return;
    let live=true;
    // A signed-in player is chosen by name on the administrator page, not by a number.
    if(signedIn){setDeviceNumber(undefined);return;}
    const number=questionDatabaseEnabled?guestDeviceNumber():browserNumber(window.localStorage);
    void number.then(value=>{if(live)setDeviceNumber(value);})
      .catch(()=>{if(live)setDeviceNumber('よみこめません（ひらきなおしてね）');});
    return()=>{live=false;};
  },[activePanel,signedIn]);
  const [copied,setCopied]=useState<boolean>();
  useEffect(()=>setCopied(undefined),[activePanel]);
  function copyNumber(){
    const done=navigator.clipboard?.writeText(deviceNumber??'');
    if(!done){setCopied(false);return;}
    void done.then(()=>setCopied(true),()=>setCopied(false));
  }
  const [resetStep,setResetStep]=useState<FreshStartStep>('closed');
  const [resetFailed,setResetFailed]=useState(false);
  const canReset=Platform.OS==='web' && typeof window!=='undefined' && showFreshStart({guest,signedIn,accountName:titleAccountName,savedLogin});
  function pressReset(press:'open'|'next'|'erase'|'cancel'){
    playSound('tap');
    try{
      const result=freshStartPress(resetStep,press,()=>window.localStorage);
      // A new page forgets what is still held in memory.
      if(result.erased){window.location.reload();return;}
      setResetStep(result.step);
      setActivePanel(result.step==='closed'?null:'reset');
    }catch{setResetFailed(true);}
  }

  function togglePanel(panel: Exclude<HomePanel, null>) {
    playSound('tap');
    setShareMessage('');
    setResetStep('closed');
    setPickedGrade(undefined);
    setStartChosen(false);
    setActivePanel(current => current === panel ? null : panel);
  }

  // Adding to the home screen or desktop: the browser's own question where it has one, otherwise the steps.
  const installing=useInstallState();
  const installWords=installLabel(currentPlatform());
  // The panel opens at the top of the title picture; this button may be further down the page.
  const panel=useRef<ComponentRef<typeof View>>(null);
  useEffect(()=>{if(activePanel==='install')(panel.current as unknown as HTMLElement|null)?.scrollIntoView?.({block:'nearest'});},[activePanel]);
  function pressInstall(){
    if(installing==='ready'){playSound('tap');void askInstall();return;}
    togglePanel('install');
  }

  function beginFirstPlay(){
    playSound('tap');
    setShareMessage('');
    setPickedGrade(undefined);
    setStartChosen(false);
    setActivePanel('intro');
  }
  const playerPending=!signedIn&&titleAccountName!==null;
  // The grade tapped, shown back once before it is fixed: it cannot be changed later.
  const [pickedGrade,setPickedGrade]=useState<(typeof trialGradeOptions)[number]>();
  const general=trialGradeOptions[0];
  const adventureLabel=hasAdventureHistory?'ぼうけんを つづける':'ぼうけんを はじめる';

  function closePanel() {
    setResetStep('closed');
    setResetFailed(false);
    setPickedGrade(undefined);
    setStartChosen(false);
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

  // On the smallest phones, with no "start over" beside it, the adding button shares its row with this link.
  const officialInRow=tiny&&!canReset&&Platform.OS==='web';
  const officialLink=Platform.OS==='web' ? (
        <a href={OFFICIAL_WEBSITE_URL} target="_blank" rel="noopener noreferrer"
          aria-label="数のトビラ 公式ホームページ（新しいタブ）" data-testid="official-website-link"
          style={{display:'flex',flexDirection:'column',minHeight:low?28:44,alignItems:'center',justifyContent:'center',boxSizing:'border-box',width:officialInRow?'auto':'100%',padding:officialInRow?'0 4px':low?'0 12px':'6px 12px',textDecoration:'none'}}>
          <Text style={styles.officialWebsiteLabel}>公式ホームページ ↗</Text>
          {!compact && <Text style={styles.officialWebsiteUrl}>{OFFICIAL_WEBSITE_URL}</Text>}
        </a>
      ) : (
        <Pressable accessibilityRole="link" accessibilityLabel="数のトビラ 公式ホームページ" testID="official-website-link"
          onPress={openOfficialWebsite} style={({pressed})=>[styles.officialWebsiteLink,pressed&&styles.portraitPressed]}>
          <Text style={styles.officialWebsiteLabel}>公式ホームページ ↗</Text>
          <Text style={styles.officialWebsiteUrl}>{OFFICIAL_WEBSITE_URL}</Text>
        </Pressable>
      );

  return (
    <View style={[styles.hero, compact && styles.portraitHero]}>
      {accountEnabled && !signedIn && titleAccountName===null && <View style={[styles.accountBar,low&&styles.lowAccountBar,tiny&&styles.tinyAccountBar]} testID="title-account-entry">
        <Text style={styles.accountCaption}>とうろくなしで あそべるよ</Text>
        <View style={styles.accountActions}>
          <Pressable accessibilityRole="button" accessibilityLabel="ログイン" onPress={()=>openAccount()} style={styles.accountButton}><Text style={styles.accountLabel}>ログイン</Text></Pressable>
        </View>
      </View>}
      {(signedIn || titleAccountName!==null) && <View style={[styles.accountBar,compact&&styles.phoneAccountBar,low&&styles.lowAccountBar]} testID="title-player-entry">
        <Text style={[styles.accountCaption,styles.playerCaption,compact&&styles.phonePlayerCaption]}>{signedIn?(playerName ? playerName+' の ぼうけん' : 'ぼうけん'):(titleAccountName?titleAccountName+' の ぼうけん':'プレイヤーを えらんでね')}</Text>
        {signedIn && kidDevice===false && <View style={[styles.accountActions,compact&&styles.phoneAccountActions]}>
          <Pressable accessibilityRole="button" accessibilityLabel="保護者メニュー" disabled={!signedIn} onPress={()=>{if(!signedIn)return;playSound('tap');window.parent.postMessage({channel:'kazu-learner-account-v1',action:'parent-menu'},window.location.origin);}} style={[styles.accountButton,compact&&styles.phoneAccountButton]}><Text style={[styles.accountLabel,compact&&styles.phoneAccountLabel]}>保護者メニュー</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="ログアウト" disabled={!signedIn} onPress={signOut} style={[styles.accountButton,compact&&styles.phoneAccountButton]}><Text style={[styles.accountLabel,compact&&styles.phoneAccountLabel]}>ログアウト</Text></Pressable>
        </View>}
      </View>}
      {compact ? titleArt('portrait-title-art',[styles.portraitArtwork,{maxHeight:pictureHeight,minHeight:pictureHeight*(tiny?0.35:0.42),marginHorizontal:pictureSide}],
        <View style={styles.portraitPicture}><Image source={EULER_PORTRAIT_ART} resizeMode="contain" accessible accessibilityLabel="数のトビラ。星空と数学記号、トビラの前に立つオイラー。" style={styles.illustration}/></View>)
      : titleArt('landscape-title-art',styles.landscapeArtwork,
        <Image source={EULER_HOME_ART} resizeMode="stretch" accessible accessibilityLabel="数のトビラ。星空と数学記号、トビラの前に立つオイラー。" style={styles.landscapeIllustration}/>)}
      {/* Only the artwork and available width vary by device. The same live
          controls, account state and callbacks are used in every layout. */}
      <View testID="common-title-menu" style={[styles.titleMenu,compact&&styles.compactTitleMenu,low&&styles.lowTitleMenu,tiny&&styles.tinyTitleMenu]}>
        {playerPending ? <Text accessibilityRole="header" style={styles.portraitPrompt}>だれが あそぶ？</Text> : signedIn ? <>
          <Pressable testID="title-adventure" accessibilityRole="button" accessibilityLabel={adventureLabel} disabled={loading} accessibilityState={{disabled:loading}}
            onPress={onStart} style={({pressed})=>[styles.portraitAction,styles.portraitGold,low&&styles.lowGold,tiny&&styles.tinyAction,loading&&styles.portraitDisabled,pressed&&styles.portraitPressed]}>
            <TitleButtonFrame gold/><Text style={[styles.portraitActionText,styles.portraitGoldText]}>▶ {adventureLabel}</Text>
          </Pressable>
          {onGrowth && <Pressable testID="title-growth" accessibilityRole="button" accessibilityLabel="成長の道" onPress={onGrowth}
            style={({pressed})=>[styles.portraitAction,low&&styles.lowAction,tiny&&styles.tinyAction,pressed&&styles.portraitPressed]}>
            <TitleButtonFrame/><Text style={styles.portraitActionText}>{ruby('｜成長《せいちょう》の ｜道《みち》')}</Text>
          </Pressable>}
          <View style={styles.portraitRow}>
            <Pressable accessibilityRole="button" accessibilityLabel="プレイヤー きりかえ" accessibilityState={{expanded:activePanel==='players'}} onPress={selectPlayers} style={({pressed})=>[styles.portraitAction,styles.portraitHalf,low&&styles.lowAction,tiny&&styles.tinyAction,pressed&&styles.portraitPressed]}>
              <TitleButtonFrame/><View style={styles.portraitIconLabel}><TitleMenuIcon kind="players"/><Text style={styles.portraitActionText}>プレイヤー</Text></View><Text style={styles.portraitActionCaption}>きりかえ</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="しょうごう あつめた たからもの" onPress={onTitles ?? onStart} style={({pressed})=>[styles.portraitAction,styles.portraitHalf,low&&styles.lowAction,tiny&&styles.tinyAction,pressed&&styles.portraitPressed]}>
              <TitleButtonFrame/><View style={styles.portraitIconLabel}><TitleMenuIcon kind="titles"/><Text style={styles.portraitActionText}>しょうごう</Text></View><Text style={styles.portraitActionCaption}>あつめた たからもの</Text>
            </Pressable>
          </View>
        </> : <>
          {/* Continue, then register, then play without registering (SR-G08). */}
          {onGuestContinue && <Pressable testID="title-continue" accessibilityRole="button" accessibilityLabel="つづきから" disabled={loading} accessibilityState={{disabled:loading}}
            onPress={onGuestContinue} style={({pressed})=>[styles.portraitAction,styles.portraitGold,low&&styles.lowGold,tiny&&styles.tinyAction,loading&&styles.portraitDisabled,pressed&&styles.portraitPressed]}>
            <TitleButtonFrame gold/><Text style={[styles.portraitActionText,styles.portraitGoldText]}>▶ つづきから</Text>
          </Pressable>}
          {accountEnabled && <Pressable accessibilityRole="button" accessibilityLabel="はじめて（登録）" onPress={()=>openAccount(true)}
            style={({pressed})=>[styles.portraitAction,low&&styles.lowAction,tiny&&styles.tinyAction,pressed&&styles.portraitPressed]}>
            <TitleButtonFrame/><Text style={styles.portraitActionText}>はじめて（登録）</Text><Text style={styles.portraitActionCaption}>ぼうけんの きろくを のこそう</Text>
          </Pressable>}
          {!onGuestContinue && <Pressable testID="title-first-play" accessibilityRole="button" accessibilityLabel="登録せずに あそぶ" disabled={loading} accessibilityState={{disabled:loading,expanded:activePanel==='intro'}}
            onPress={beginFirstPlay} style={({pressed})=>[styles.portraitAction,styles.portraitGold,low&&styles.lowGold,tiny&&styles.tinyAction,loading&&styles.portraitDisabled,pressed&&styles.portraitPressed]}>
            <TitleButtonFrame gold/><Text style={[styles.portraitActionText,styles.portraitGoldText]}>▶ 登録せずに あそぶ</Text>
          </Pressable>}
        </>}
        {!playerPending && <View style={styles.portraitRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="せってい" accessibilityState={{expanded:activePanel==='settings'}} onPress={()=>togglePanel('settings')}
            style={({pressed})=>[styles.portraitUtility,pressed&&styles.portraitPressed]}><TitleButtonFrame small/><View style={styles.portraitIconLabel}><TitleMenuIcon kind="settings" small/><Text style={styles.portraitUtilityText}>せってい</Text></View></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="きょうゆう" onPress={shareHome}
            style={({pressed})=>[styles.portraitUtility,pressed&&styles.portraitPressed]}><TitleButtonFrame small/><View style={styles.portraitIconLabel}><TitleMenuIcon kind="share" small/><Text style={styles.portraitUtilityText}>きょうゆう</Text></View></Pressable>
        </View>}
        <View style={low?styles.lowExtras:styles.extras}>
          {Platform.OS==='web' && !playerPending && installing!=='added' && <Pressable testID="title-install" accessibilityRole="button" accessibilityLabel={installWords} onPress={pressInstall} style={[styles.install,low&&styles.lowExtra,tiny&&styles.tinyExtra]}>
            <InstallPicture name="app" size={18} color="#e7d5ad"/><Text style={[styles.installLabel,tiny&&styles.tinyExtraText]}>{installWords}</Text></Pressable>}
          {canReset && <Pressable testID="title-fresh-start" accessibilityRole="button" accessibilityLabel="さいしょから やりなおす" onPress={()=>pressReset('open')}
            style={[styles.freshStart,low&&styles.lowExtra,tiny&&styles.tinyExtra]}><Text style={[styles.freshStartLabel,tiny&&styles.tinyExtraText]}>さいしょから やりなおす</Text></Pressable>}
          {officialInRow && officialLink}
        </View>
      </View>
      {(activePanel !== null || shareMessage !== '') && (
        <View style={compact ? styles.portraitOverlayHost : styles.desktopOverlayHost} pointerEvents="box-none">
          <View ref={panel} style={[styles.overlayPanel, (activePanel === 'settings' || activePanel === 'intro' || activePanel === 'reset' || activePanel === 'install') && styles.settingsOverlay, compact && styles.portraitOverlay]}>
            <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:7}}>
            <Pressable accessibilityRole="button" accessibilityLabel="メニューを とじる"
              onPress={closePanel} style={styles.closeButton}>
              <Text style={styles.closeLabel}>× とじる</Text>
            </Pressable>
            {activePanel === 'intro' && onTrialStart && <>
              {/* DD_PROGRESS 4, 4.1: the guest says the grade they are in now, then chooses
                  between the departure door and that grade's island, and confirms once. */}
              <Text accessibilityRole="header" style={styles.noteTitle}>{!pickedGrade ? 'いま なんねんせい？' : startChosen ? 'これで はじめる？' : 'どこから はじめる？'}</Text>
              {!pickedGrade ? <>
                <Text style={styles.noteText}>いまの がくねんを おしえてね。</Text>
                <View style={styles.trialGrid}>
                  {trialGradeOptions.map(({grade,label,stage}) => <Pressable key={grade.id} accessibilityRole="button"
                    accessibilityLabel={'いまの がくねんは '+label} accessibilityState={{disabled:loading||!stage}}
                    disabled={loading||!stage} onPress={()=>setPickedGrade({grade,label,stage})}
                    style={[styles.trialGradeButton,(!stage||loading)&&styles.portraitDisabled]}>
                    <Text style={styles.panelButtonText}>{label}</Text>
                    {!stage && <Text style={styles.trialGradeNote}>じゅんびちゅう</Text>}
                  </Pressable>)}
                  {/* A grown-up with no school grade starts from the first island (SR-G08). */}
                  <Pressable accessibilityRole="button" accessibilityLabel="いまの がくねんは いっぱん" disabled={loading}
                    onPress={()=>setPickedGrade({...general,label:'いっぱん'})} style={styles.trialGradeButton}>
                    <Text style={styles.panelButtonText}>いっぱん</Text>
                  </Pressable>
                </View>
              </> : !startChosen ? <>
                {onDeparture ? <>
                  <Pressable accessibilityRole="button" accessibilityLabel="たびだちの トビラを うける" disabled={loading}
                    onPress={()=>{const id=pickedGrade.label==='いっぱん'?'general':pickedGrade.grade.id;closePanel();onDeparture(id);}} style={styles.panelButton}>
                    <Text style={styles.panelButtonText}>▶ たびだちの トビラを うける</Text>
                  </Pressable>
                  <Text style={styles.noteText}>もんだいを といて、はじめる しまを さがすよ。5もんずつ、おおくて 25もん。</Text>
                </> : <>
                  <Pressable accessibilityRole="button" accessibilityLabel="たびだちの トビラを うける（じゅんびちゅう）" accessibilityState={{disabled:true}} disabled
                    style={[styles.panelButton,styles.portraitDisabled]}>
                    <Text style={styles.panelButtonText}>たびだちの トビラを うける（じゅんびちゅう）</Text>
                  </Pressable>
                </>}
                <Pressable accessibilityRole="button" disabled={loading} onPress={()=>setStartChosen(true)} style={styles.panelButton}>
                  <Text style={styles.panelButtonText}>▶ いまの がくねんから はじめる</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={()=>setPickedGrade(undefined)} style={styles.modeButton}><Text style={styles.modeLabel}>もどる</Text></Pressable>
              </> : <>
                <Text style={styles.noteText}>{pickedGrade.label==='いっぱん'?'しょうがっこうの まえ':pickedGrade.label}の しまから はじめるよ。あとから かえられないよ。</Text>
                {!islandHasQuestions(pickedGrade.grade.id) && <Text style={styles.noteText}>この しまの もんだいは じゅんびちゅうだよ。できるまでは、まえの しま（しょうがっこうの まえ・小1・小2）で あそべるよ。</Text>}
                <Text style={styles.noteText}>{mode==='test'?'ここでは きろくは のこらないよ。':'きろくは この たんまつの かぎで よびだすよ。90日 つかわないと きえるよ。ブラウザの データを けすと もどせないよ。'}</Text>
                {accountEnabled && !signedIn && <Text style={styles.noteText}>とうろくすると、きろくを ひきつげるよ。</Text>}
                <Pressable accessibilityRole="button" disabled={loading} onPress={()=>{const grade=pickedGrade.grade;closePanel();onTrialStart(grade);}} style={styles.panelButton}>
                  <Text style={styles.panelButtonText}>▶ はじめる</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={()=>setStartChosen(false)} style={styles.modeButton}><Text style={styles.modeLabel}>もどる</Text></Pressable>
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
            {activePanel === 'reset' && canReset && <>
              <Text accessibilityRole="header" style={styles.noteTitle}>{resetStep==='sure'?'ほんとうに けす？':'さいしょから やりなおす？'}</Text>
              {resetStep==='sure' ? <>
                <Text style={styles.noteText}>けすと、もう もどせないよ。すすんだ しまも、あつめた たからものも なくなるよ。あとで とうろくしても、いまの きろくは ひきつげないよ。おうちの ひとと いっしょに きめてね。</Text>
                <View style={styles.freshRow}>
                  <Pressable accessibilityRole="button" onPress={()=>pressReset('erase')} style={[styles.modeButton,styles.freshHalf]}><Text style={styles.freshErase}>けして やりなおす</Text></Pressable>
                  <Pressable accessibilityRole="button" onPress={()=>pressReset('cancel')} style={[styles.panelButton,styles.freshHalf]}><Text style={styles.panelButtonText}>やめる</Text></Pressable>
                </View>
              </> : <>
                <Text style={styles.noteText}>この たんまつの ぼうけんの きろくを けして、はじめて ひらいた ときに もどすよ。</Text>
                <View style={styles.freshRow}>
                  <Pressable accessibilityRole="button" onPress={()=>pressReset('cancel')} style={[styles.panelButton,styles.freshHalf]}><Text style={styles.panelButtonText}>やめる</Text></Pressable>
                  <Pressable accessibilityRole="button" onPress={()=>pressReset('next')} style={[styles.modeButton,styles.freshHalf]}><Text style={styles.modeLabel}>つぎへ</Text></Pressable>
                </View>
              </>}
              {resetFailed && <Text style={styles.noteText}>この ブラウザでは けせなかったよ。</Text>}
            </>}
            {activePanel === 'install' && <>
              <Text accessibilityRole="header" style={styles.noteTitle}>{installWords}</Text>
              <InstallSteps />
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
                ? 'ここでは きろくは のこらないよ。'
                : 'あそんだ きろくを のこして すすもう。'}</Text>
              <SettingsExtras />
              {deviceNumber && <Text testID="device-number" selectable style={styles.noteText}>この たんまつの ばんごう：{deviceNumber}</Text>}
              {deviceNumber && /^[0-9A-F]{6}$/.test(deviceNumber) && <Pressable testID="device-number-copy" accessibilityRole="button" onPress={copyNumber} style={styles.modeButton}>
                <Text style={styles.modeLabel}>{copied === true ? 'コピーしたよ' : copied === false ? 'コピーできなかったよ（ばんごうを てで うってね）' : 'ばんごうを コピー'}</Text>
              </Pressable>}
              {guestActivity && <View style={{gap:6,borderTopWidth:1,borderTopColor:'#7a745c',paddingTop:10,marginTop:8}}>
                <Text style={styles.noteTitle}>保護者の方へ：利用状況</Text>
                <Text style={styles.noteText}>サービス改善のため、ランダムなブラウザID・アクセス日時・ステージの開始と終了を自動記録します。こたえを送ったときは、端末の種類（PCかスマホ）とブラウザ名も記録します。専用DBで最大90日間の履歴を管理します。氏名や位置情報は収集しません。記録を停止しても遊べます。</Text>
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
      {!officialInRow && officialLink}
      <View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',columnGap:12,paddingHorizontal:12,paddingVertical:low?0:8}}>
        {([['利用規約','terms.html'],['プライバシーポリシー','privacy.html'],['運営者情報','operator.html']] as const).map(([label,path])=>Platform.OS==='web' ? (
          <a key={path} href={OFFICIAL_WEBSITE_URL+path} target="_blank" rel="noopener noreferrer" style={{padding:low?(tiny?'5px 2px':'6px 4px'):'8px 4px',color:'#f8e0ab',fontSize:12,textDecoration:'underline'}}>{label}</a>
        ) : (
          <Pressable key={path} accessibilityRole="link" onPress={()=>{void Linking.openURL(OFFICIAL_WEBSITE_URL+path).catch(()=>setShareMessage(OFFICIAL_WEBSITE_URL+path));}} style={{minHeight:44,justifyContent:'center'}}>
            <Text style={styles.officialWebsiteLabel}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {!preview && <VersionNotice />}
    </View>
  );
}

const styles = StyleSheet.create({
  frameFallback:{backgroundColor:'#142c4c',borderWidth:2,borderColor:'#f3d184',borderRadius:6},
  frameFallbackGold:{backgroundColor:'#f6d778',borderWidth:2,borderColor:'#74501e',borderRadius:6},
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
  portraitHero: { maxWidth:600, borderRadius:14, paddingBottom:4, flexGrow:1 },
  // Never taller than the picture itself, never so small that the title cannot be read.
  portraitArtwork:{alignSelf:'stretch',flexGrow:1,flexShrink:1,flexBasis:0,overflow:'hidden',backgroundColor:'#0c2140'},
  // Keeps the picture's own shape and hangs from the top, so what does not fit is cut at the foot.
  portraitPicture:{width:'100%',aspectRatio:portraitTitleAspectRatio,flexShrink:0},
  titleMenu:{width:'100%',maxWidth:680,paddingHorizontal:12,paddingVertical:10,gap:9,backgroundColor:'#0c2140'},
  compactTitleMenu:{maxWidth:600},
  portraitRow:{flexDirection:'row',gap:9,alignItems:'stretch'},
  extras:{gap:9},
  lowExtras:{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',alignItems:'center',columnGap:4},
  lowExtra:{paddingHorizontal:6},
  lowTitleMenu:{paddingVertical:4,gap:6},
  lowAction:{minHeight:46,paddingVertical:9},
  lowGold:{minHeight:48,paddingVertical:6},
  lowAccountBar:{paddingVertical:3},
  tinyAccountBar:{paddingVertical:1},
  tinyTitleMenu:{paddingVertical:2,paddingHorizontal:8,gap:4},
  tinyAction:{minHeight:44,paddingVertical:8},
  tinyExtra:{paddingHorizontal:2},
  tinyExtraText:{fontSize:12},
  phoneAccountBar:{flexWrap:'nowrap',paddingHorizontal:8},
  phonePlayerCaption:{flex:1,fontSize:13},
  phoneAccountActions:{flexGrow:0,flexShrink:0,flexWrap:'nowrap',gap:6},
  phoneAccountButton:{minHeight:40,paddingHorizontal:8},
  phoneAccountLabel:{fontSize:12,fontWeight:'700'},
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
  install:{alignSelf:'center',minHeight:44,paddingHorizontal:16,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,borderWidth:1,borderColor:'#ad9156',borderRadius:6},
  installLabel:{fontFamily:titleFont,color:'#e7d5ad',fontSize:13,fontWeight:'700'},
  freshStart:{alignSelf:'center',minHeight:44,paddingHorizontal:16,justifyContent:'center'},
  freshStartLabel:{fontFamily:titleFont,color:'#e7d5ad',fontSize:13,textDecorationLine:'underline'},
  freshRow:{flexDirection:'row',gap:16,alignItems:'stretch'},
  freshHalf:{flex:1,minWidth:0},
  freshErase:{fontFamily:titleFont,color:'#8f2418',fontSize:13,fontWeight:'800',textAlign:'center'},
  portraitDisabled: { opacity:.55 },
  portraitPressed: { opacity:.75 },
  portraitOverlayHost: { position:'absolute', top:0, bottom:0, left:0, right:0, zIndex:10 },
  desktopOverlayHost: { position:'absolute', top:0, left:0, right:0, bottom:0, zIndex:10 },
  portraitOverlay: { top:8, bottom:8, left:8, right:8, maxHeight:undefined, maxWidth:undefined },
  // Hide only the legacy buttons painted into the approved landscape art.
  // Preserve its original scale and the entire width above the menu.
  landscapeArtwork:{position:'relative',width:'100%',aspectRatio:1448/titleMenuArtTop,overflow:'hidden'},
  landscapeIllustration:{position:'absolute',left:0,top:0,width:'100%',height:`${1086/titleMenuArtTop*100}%`},
  illustration:{width:'100%',height:'100%'},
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
  modeLabel: { fontFamily:titleFont,color: '#223c52', fontSize: 13, fontWeight: '800' },
  selectedLabel: { color: '#fff' },
  badge: {
    alignSelf: 'flex-start', paddingVertical: 5, paddingHorizontal: 9,
    backgroundColor: '#d8ede6', color: '#174b46', fontWeight: '800',
    borderRadius: 12, fontSize: 12, overflow: 'hidden',
  },
  badgeTest: { backgroundColor: '#e9dcfb', color: '#4c346c' },
});
