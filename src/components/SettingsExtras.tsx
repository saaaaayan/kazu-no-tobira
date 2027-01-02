// The settings added by C68: screen size, the version with its update, and how to put the
// game on the home screen (DD_EXPERIENCE 4.3). Browser version only.
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { freshPage, publishedBuild } from '../domain/appUpdate';
import { playSound } from '../domain/gameSound';
import { chooseScreenSize } from '../domain/screenSize';
import { RELEASE_VERSION } from '../releaseVersion';
import { useScreenSizeChoice } from './ScreenSizeFrame';

const font = Platform.select({ web: '"Hiragino Maru Gothic ProN", "Yu Gothic", "Meiryo", sans-serif', default: 'sans-serif' });
const sizes = [['fit', 'たんまつに\nあわせる'], ['fixed', 'こてい\n（スマホの 大きさ）']] as const;

export default function SettingsExtras() {
  const size = useScreenSizeChoice();
  const [homeHelp, setHomeHelp] = useState(false);
  const [update, setUpdate] = useState<Awaited<ReturnType<typeof publishedBuild>>>({ state: 'unknown' });
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let live = true;
    void publishedBuild().then(result => { if (live) setUpdate(result); });
    return () => { live = false; };
  }, []);
  if (Platform.OS !== 'web') return null;
  return (
    <View style={styles.extras}>
      <Text style={styles.text}>がめんの 大きさ</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="がめんの 大きさ" style={styles.row}>
        {sizes.map(([value, label]) => (
          <Pressable key={value} testID={'screen-size-' + value} accessibilityRole="radio" accessibilityState={{ checked: size === value }} aria-checked={size === value}
            onPress={() => { playSound('tap'); chooseScreenSize(value); }} style={[styles.button, styles.half, size === value && styles.chosen]}>
            <Text style={[styles.buttonText, size === value && styles.chosenText]}>{(size === value ? '✓ ' : '') + label}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable testID="home-screen-help" accessibilityRole="button" accessibilityState={{ expanded: homeHelp }} aria-expanded={homeHelp}
        onPress={() => { playSound('tap'); setHomeHelp(value => !value); }} style={styles.button}>
        <Text style={styles.buttonText}>ホーム画面への追加（大人の方へ）{homeHelp ? ' ▲' : ' ▼'}</Text>
      </Pressable>
      {homeHelp && <View testID="home-screen-help-text" style={styles.help}>
        <Text style={styles.text}>追加しなくても遊べます。追加するときは、次の操作をします。</Text>
        <Text style={styles.text}>・iPhone・iPad（Safari）：共有のボタン →「ホーム画面に追加」</Text>
        <Text style={styles.text}>・Android（Chrome）：右上の ︙ →「ホーム画面に追加」</Text>
        <Text style={styles.text}>ご注意</Text>
        <Text style={styles.text}>・追加した画面と、いつものブラウザでは、ログインや保存の場所が別になることがあります。</Text>
        <Text style={styles.text}>・インターネットにつながらないと遊べません。</Text>
        <Text style={styles.text}>・ブラウザの保存を消すと、登録していないときの利用の資格（鍵）と記録を失います。</Text>
        <Text style={styles.text}>・登録していない記録は、続けて残ることをお約束できません。</Text>
      </View>}
      <Text testID="settings-version" style={styles.text}>ブラウザ版　ばん {RELEASE_VERSION}</Text>
      {update.state === 'latest' && <Text style={styles.text}>いまが いちばん あたらしい ばんだよ。</Text>}
      {update.state === 'newer' && <>
        <Text style={styles.text}>あたらしい ばんが あるよ。</Text>
        <Pressable testID="settings-update" accessibilityRole="button" onPress={() => window.location.assign(freshPage(update.build))} style={[styles.button, styles.chosen]}>
          <Text style={[styles.buttonText, styles.chosenText]}>最新にする</Text>
        </Pressable>
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  extras: { gap: 7, borderTopWidth: 1, borderTopColor: '#7a745c', paddingTop: 10, marginTop: 4 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'stretch' },
  half: { flex: 1, minWidth: 0 },
  button: { minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, backgroundColor: '#e7edf0', borderWidth: 1, borderColor: '#b9cdcf' },
  chosen: { backgroundColor: '#f3d184', borderColor: '#fff0c8' },
  buttonText: { fontFamily: font, color: '#223c52', fontSize: 13, fontWeight: '800', textAlign: 'center' },
  chosenText: { color: '#102b3c' },
  help: { gap: 5 },
  text: { fontFamily: font, color: '#f4eedb', fontSize: 14, fontWeight: '700', lineHeight: 20 },
});
