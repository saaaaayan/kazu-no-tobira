import { useState } from 'react';
import { Image, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { worldIslands, type WorldGrade } from '../domain/worldCatalog';
import { trialGradeOptions } from '../domain/trialEntry';
import type { PlayMode } from '../domain/playMode';
import type { GuestActivity } from '../domain/guestActivity';
import { playSound } from '../domain/gameSound';
import VersionNotice from './VersionNotice';

const EULER_HOME_ART = require('../../assets/euler-math-title.png');
const PUBLIC_HOME_URL = 'https://saaaaayan.github.io/kazu-no-tobira/';
const OFFICIAL_WEBSITE_URL = 'https://kazu-no-tobira.pages.dev/';
type HomePanel = 'intro' | 'players' | 'settings' | null;

/**
 * The approved 1448x1086 picture already paints ALL SIX home buttons.
 * No extra button artwork is allowed underneath it. Transparent, accessible
 * Pressables are positioned directly over the corresponding painted buttons.
 * Percentages refer to the source image itself, not the page or screen.
 */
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

export default function AdventureHome({ mode, onMode, onStart, onTitles, loading, preview = false, soundOn = true, onSoundChange, soundLevel = 80, onSoundLevelChange, musicOn = true, musicLevel = 30, onMusicChange, onMusicLevelChange, compact = false, guestActivity, onTrialStart }: {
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

  const accountEnabled=Platform.OS==='web' && process.env.EXPO_PUBLIC_KAZU_LEARNER_AUTH==='1' && typeof window!=='undefined' && window.location.origin==='https://game.kazu-no-tobira.com';
  const signedIn=accountEnabled && window.parent!==window;
  function openAccount(register=false){
    playSound('tap');
    window.location.assign('/account/'+(register?'?register=1':''));
  }
  function togglePanel(panel: Exclude<HomePanel, null>) {
    playSound('tap');
    setShareMessage('');
    setTrialPicker(false);
    setActivePanel(current => current === panel ? null : panel);
  }

  function closePanel() {
    setActivePanel(null);
    setShareMessage('');
  }

  async function openOfficialWebsite() {
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(OFFICIAL_WEBSITE_URL, '_blank', 'noopener,noreferrer');
      } else {
        await Linking.openURL(OFFICIAL_WEBSITE_URL);
      }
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
      {accountEnabled && !signedIn && <View style={styles.accountBar} testID="title-account-entry">
        <Text style={styles.accountCaption}>ゲストプレイ中</Text>
        <View style={styles.accountActions}>
          <Pressable accessibilityRole="button" accessibilityLabel="ログイン" onPress={()=>openAccount()} style={styles.accountButton}><Text style={styles.accountLabel}>ログイン</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="新規ユーザー登録" onPress={()=>openAccount(true)} style={[styles.accountButton,styles.accountPrimary]}><Text style={styles.accountPrimaryLabel}>無料ユーザー登録</Text></Pressable>
        </View>
      </View>}
      {compact ? <>
        <View style={styles.portraitArtRegion}>
          <View style={styles.portraitArtCrop}>
            <Image source={EULER_HOME_ART} resizeMode="stretch" style={styles.portraitArt} accessible
              accessibilityLabel="数のトビラ。数学記号と、トビラの前に立つオイラー。" />
          </View>
        </View>
        <View style={styles.portraitMenu} testID="portrait-home-menu">
          <Pressable accessibilityRole="button" accessibilityLabel="ぼうけんを つづける" disabled={loading} accessibilityState={{disabled:loading}} onPress={onStart}
            style={({pressed})=>[styles.portraitButton,styles.portraitPrimary,loading&&styles.portraitDisabled,pressed&&styles.portraitPressed]}>
            <Text style={styles.portraitPrimaryText}>▶ ぼうけんを つづける</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="はじめて あそぶ" accessibilityState={{expanded:activePanel==='intro'}} onPress={()=>togglePanel('intro')}
            style={({pressed})=>[styles.portraitButton,pressed&&styles.portraitPressed]}><Text style={styles.portraitButtonText}>はじめて あそぶ</Text></Pressable>
          <View style={styles.portraitPair}>
            <Pressable accessibilityRole="button" accessibilityLabel="プレイヤー きりかえ・ついか" accessibilityState={{expanded:activePanel==='players'}} onPress={()=>togglePanel('players')} style={({pressed})=>[styles.portraitButton,styles.portraitHalf,pressed&&styles.portraitPressed]}><Text style={styles.portraitButtonText}>プレイヤー</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="しょうごう あつめた たからもの" onPress={onTitles??onStart} style={({pressed})=>[styles.portraitButton,styles.portraitHalf,pressed&&styles.portraitPressed]}><Text style={styles.portraitButtonText}>しょうごう</Text></Pressable>
          </View>
          <View style={styles.portraitPair}>
            <Pressable accessibilityRole="button" accessibilityLabel="せってい" accessibilityState={{expanded:activePanel==='settings'}} onPress={()=>togglePanel('settings')} style={({pressed})=>[styles.portraitButton,styles.portraitHalf,pressed&&styles.portraitPressed]}><Text style={styles.portraitButtonText}>⚙ せってい</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="きょうゆう" onPress={shareHome} style={({pressed})=>[styles.portraitButton,styles.portraitHalf,pressed&&styles.portraitPressed]}><Text style={styles.portraitButtonText}>きょうゆう</Text></Pressable>
          </View>
        </View>
      </> : <View style={styles.illustrationFrame}>
        <Image source={EULER_HOME_ART} resizeMode="stretch" style={styles.illustration} accessible
          accessibilityLabel="数のトビラ。数学記号と、トビラの前に立つオイラー。下部に冒険開始などのメニューがある。" />
        <Pressable accessibilityRole="button" accessibilityLabel="ぼうけんを つづける"
          accessibilityState={{ disabled: loading }} disabled={loading} onPress={onStart}
          style={({ pressed }) => [styles.artHit, styles.artResumeHit, pressed && styles.artPressed]} />
        <Pressable accessibilityRole="button" accessibilityLabel="はじめて あそぶ"
          accessibilityState={{ expanded: activePanel === 'intro' }} onPress={() => togglePanel('intro')}
          style={({ pressed }) => [styles.artHit, styles.artIntroHit, pressed && styles.artPressed]} />
        <Pressable accessibilityRole="button" accessibilityLabel="プレイヤー きりかえ・ついか"
          accessibilityState={{ expanded: activePanel === 'players' }} onPress={() => togglePanel('players')}
          style={({ pressed }) => [styles.artHit, styles.artPlayersHit, pressed && styles.artPressed]} />
        <Pressable accessibilityRole="button" accessibilityLabel="しょうごう あつめた たからもの"
          onPress={onTitles ?? onStart}
          style={({ pressed }) => [styles.artHit, styles.artTitlesHit, pressed && styles.artPressed]} />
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
                </Pressable> : signedIn ? <Pressable accessibilityRole="button" onPress={()=>window.parent.postMessage({channel:'kazu-learner-account-v1',action:'players'},window.location.origin)} style={styles.panelButton}><Text style={styles.panelButtonText}>プレイヤーを きりかえる</Text></Pressable> : <Text style={styles.noteText}>とうろく・きりかえは、じゅんびちゅう だよ。</Text>}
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
      <Pressable accessibilityRole="link" accessibilityLabel="数のトビラ 公式ホームページ" testID="official-website-link"
        onPress={openOfficialWebsite} style={({pressed})=>[styles.officialWebsiteLink,pressed&&styles.portraitPressed]}>
        <Text style={styles.officialWebsiteLabel}>公式ホームページ ↗</Text>
        <Text style={styles.officialWebsiteUrl}>{OFFICIAL_WEBSITE_URL}</Text>
      </Pressable>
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
  accountCaption:{color:'#e7d5ad',fontSize:12,fontWeight:'700'},
  accountActions:{flexDirection:'row',flexWrap:'wrap',gap:8,flexGrow:1,justifyContent:'flex-end'},
  accountButton:{minHeight:44,paddingHorizontal:14,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:'#e7c77e',borderRadius:6,backgroundColor:'#172f4d'},
  accountPrimary:{backgroundColor:'#f3d184'},
  accountLabel:{color:'#fff0c8',fontWeight:'800',fontSize:14},
  accountPrimaryLabel:{color:'#102b3c',fontWeight:'900',fontSize:14},
  officialWebsiteLink: { minHeight:44, justifyContent:'center', alignItems:'center', paddingHorizontal:12, paddingVertical:6, width:'100%' },
  officialWebsiteLabel: { color:'#f8e0ab', fontSize:14, fontWeight:'700', textDecorationLine:'underline', textAlign:'center' },
  officialWebsiteUrl: { color:'#e7d5ad', fontSize:11, textAlign:'center' },
  portraitHero: { flexGrow:1, borderRadius:14, paddingBottom:8 },
  portraitArtRegion: { width:'100%', flexGrow:1, justifyContent:'center', backgroundColor:'#0c2140' },
  // Keep the original title illustration proportions; only omit the painted desktop menu.
  portraitArtCrop: { width:'100%', aspectRatio:1448/(1086*.72), overflow:'hidden' },
  portraitArt: { position:'absolute', top:0, left:0, width:'100%', height:`${100/.72}%` },
  portraitMenu: { width:'100%', paddingHorizontal:12, paddingVertical:8, gap:6 },
  portraitPair: { flexDirection:'row', gap:6 },
  portraitButton: { minHeight:46, borderWidth:2, borderColor:'#c4a875', backgroundColor:'#183950', borderRadius:8, justifyContent:'center', alignItems:'center', paddingHorizontal:5, paddingVertical:5 },
  portraitPrimary: { backgroundColor:'#e9d5a4', minHeight:52 },
  portraitHalf: { flex:1 },
  portraitDisabled: { opacity:.55 },
  portraitPressed: { opacity:.75 },
  portraitButtonText: { color:'#fff0c8', fontWeight:'900', fontSize:16, textAlign:'center' },
  portraitPrimaryText: { color:'#112a47', fontWeight:'900', fontSize:18, textAlign:'center' },
  portraitOverlayHost: { position:'absolute', top:0, bottom:0, left:0, right:0, zIndex:10 },
  desktopOverlayHost: { position:'absolute', top:0, left:0, right:0, aspectRatio:1448/1086, zIndex:10 },
  portraitOverlay: { top:8, bottom:8, left:8, right:8, maxHeight:undefined, maxWidth:undefined },
  illustrationFrame: {
    position: 'relative', width: '100%', aspectRatio: 1448 / 1086,
    overflow: 'hidden',
  },
  illustration: { width: '100%', height: '100%' },
  artHit: { position: 'absolute', backgroundColor: 'transparent', borderRadius: 0 },
  artPressed: { backgroundColor: 'rgba(255,242,190,0.16)' },
  // Source-image positions. All rectangles are inset within their illustrated buttons.
  artResumeHit: { left: '19.5%', top: '72.5%', width: '61%', height: '7.5%' },
  artIntroHit: { left: '19.0%', top: '81.0%', width: '62%', height: '6.4%' },
  artPlayersHit: { left: '15.2%', top: '88.6%', width: '33.6%', height: '8%' },
  artTitlesHit: { left: '51.2%', top: '88.6%', width: '33.6%', height: '8%' },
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
  closeLabel: { color: '#fff0c8', fontSize: 14, fontWeight: '900' },
  noteTitle: { color: '#f8e0ab', fontWeight: '900', fontSize: 19 },
  noteText: { color: '#f4eedb', fontSize: 14, fontWeight: '700', lineHeight: 20 },
  trialGrid: {flexDirection:'row',flexWrap:'wrap',gap:7},
  trialGradeButton: {minHeight:48,flexBasis:'29%',flexGrow:1,justifyContent:'center',alignItems:'center',backgroundColor:'#f3d184',borderRadius:6,padding:5},
  trialGradeNote: {color:'#102b3c',fontSize:11},
  panelButton: { alignItems: 'center', justifyContent: 'center', minHeight: 44, backgroundColor: '#f3d184', borderRadius: 0 },
  panelButtonText: { color: '#102b3c', fontWeight: '900', fontSize: 16 },
  modeControls: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 7 },
  modeButton: {
    minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 8,
    paddingHorizontal: 12, backgroundColor: '#e7edf0', borderWidth: 1, borderColor: '#b9cdcf',
  },
  selected: { backgroundColor: '#1c5c59', borderColor: '#88b7aa' },
  selectedTest: { backgroundColor: '#614c8c', borderColor: '#c8b3ed' },
  modeLabel: { color: '#223c52', fontSize: 13, fontWeight: '800' },
  selectedLabel: { color: '#fff' },
  badge: {
    alignSelf: 'flex-start', paddingVertical: 5, paddingHorizontal: 9,
    backgroundColor: '#d8ede6', color: '#174b46', fontWeight: '800',
    borderRadius: 12, fontSize: 12, overflow: 'hidden',
  },
  badgeTest: { backgroundColor: '#e9dcfb', color: '#4c346c' },
});
