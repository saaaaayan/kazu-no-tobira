// Adding the game to the home screen or desktop: the same contents on the title screen and in the settings.
import { useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { askInstall, installLabel, installPlatform, installState, subscribeInstall, type InstallPlatform } from '../domain/installApp';
import { playSound } from '../domain/gameSound';

const font = Platform.select({ web: '"Hiragino Maru Gothic ProN", "Yu Gothic", "Meiryo", sans-serif', default: 'sans-serif' });

const pictures = {
  share: 'M12 3v12M8 7l4-4 4 4M8 10H5v11h14V10h-3',
  plus: 'M4 4h16v16H4zM12 8v8M8 12h8',
  menu: 'M12 5h.01M12 12h.01M12 19h.01',
  app: 'M4 4h16v12H4zM9 20h6M12 16v4M12 7v6M9 10l3 3 3-3',
  ok: 'M4 12l5 5L20 6',
};
export function InstallPicture({ name, size = 22, color = '#f3d184' }: { name: keyof typeof pictures; size?: number; color?: string }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><Path d={pictures[name]} fill="none" stroke={color} strokeWidth={name === 'menu' ? 4 : 2} strokeLinecap="round" strokeLinejoin="round" /></Svg>;
}

const steps: Record<InstallPlatform, [keyof typeof pictures, string][]> = {
  ios: [['share', '共有のボタンを押す'], ['plus', '「ホーム画面に追加」を押す']],
  android: [['menu', '右上の ︙ を押す'], ['app', '「ホーム画面に追加」を押す']],
  computer: [['app', 'アドレスの右の、インストールのマークを押す'], ['ok', '「インストール」を押す']],
  'mac-safari': [['share', '共有のボタンを押す'], ['plus', '「Dockに追加」を押す']],
  other: [['app', 'このブラウザでは追加できないことがあります。Chrome か Edge で開いてください']],
};

export function useInstallState() {
  return useSyncExternalStore(subscribeInstall, installState, () => 'added' as const);
}
export function currentPlatform(): InstallPlatform {
  return typeof navigator === 'undefined' ? 'other' : installPlatform(navigator.userAgent ?? '', navigator.maxTouchPoints);
}

// Where the browser can add it from a button there is only the button; the steps are for the others.
export default function InstallSteps() {
  const state = useInstallState();
  const [notes, setNotes] = useState(false);
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return null;
  const platform = currentPlatform();
  return (
    <View testID="install-steps" style={styles.box}>
      {state === 'added' ? <Text style={styles.text}>もう 追加してあるよ。</Text>
        : state === 'ready' ? <Pressable testID="install-ask" accessibilityRole="button" onPress={() => { playSound('tap'); void askInstall(); }} style={styles.button}>
          <Text style={styles.buttonText}>{installLabel(platform)}</Text>
        </Pressable>
        : <>
          {/* Chrome makes no offer for a site that is already added, and a page cannot tell. */}
          {(platform === 'computer' || platform === 'android') && <Text testID="install-added-maybe" style={styles.text}>
            もう追加してあるかもしれません。{platform === 'computer' ? 'デスクトップやスタート' : 'ホーム画面'}の「数のトビラ」から開けます。まだのときは：
          </Text>}
          {steps[platform].map(([picture, words], index) => (
            <View key={words} style={styles.step}>
              <Text style={styles.text}>{index + 1}</Text>
              <InstallPicture name={picture} />
              <Text style={[styles.text, styles.words]}>{words}</Text>
            </View>
          ))}
        </>}
      <Pressable testID="install-notes" accessibilityRole="button" accessibilityState={{ expanded: notes }} aria-expanded={notes}
        onPress={() => setNotes(value => !value)} style={styles.notesToggle}>
        <Text style={styles.note}>おうちの方へ（ご注意）{notes ? ' ▲' : ' ▼'}</Text>
      </Pressable>
      {notes && <>
        <Text style={styles.note}>・追加しなくても遊べます。</Text>
        <Text style={styles.note}>・追加した画面と、いつものブラウザでは、ログインや保存の場所が別になることがあります。</Text>
        <Text style={styles.note}>・インターネットにつながらないと遊べません。</Text>
        <Text style={styles.note}>・ブラウザの保存を消すと、登録していないときの利用の資格（鍵）と記録を失います。</Text>
        <Text style={styles.note}>・登録していない記録は、続けて残ることをお約束できません。</Text>
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 7 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  words: { flex: 1, minWidth: 0 },
  button: { minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 8, backgroundColor: '#f3d184' },
  buttonText: { fontFamily: font, color: '#102b3c', fontSize: 15, fontWeight: '900' },
  text: { fontFamily: font, color: '#f4eedb', fontSize: 14, fontWeight: '700', lineHeight: 20 },
  notesToggle: { minHeight: 44, justifyContent: 'center' },
  note: { fontFamily: font, color: '#e7d5ad', fontSize: 12, lineHeight: 18 },
});
