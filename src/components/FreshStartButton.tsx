// Only a development build loads this file (see FullAdventure.tsx).
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { clearGuestDevice } from '../domain/freshStart';

export function FreshStartButton() {
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  function restart() {
    try {
      clearGuestDevice(window.localStorage);
      // A new page forgets what is still held in memory.
      window.location.reload();
    } catch { setFailed(true); }
  }
  return <View testID="dev-fresh-start" style={styles.box}>
    {!asking ? <Pressable accessibilityRole="button" onPress={() => setAsking(true)} style={styles.button}>
      <Text style={styles.label}>【開発版】最初からやり直す</Text>
    </Pressable> : <>
      <Text style={styles.text}>この端末の、登録していない記録を消して、はじめて開いたときに戻します。</Text>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" onPress={restart} style={[styles.button, styles.danger]}><Text style={styles.label}>消して やり直す</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => { setAsking(false); setFailed(false); }} style={styles.button}><Text style={styles.label}>やめる</Text></Pressable>
      </View>
      {failed && <Text style={styles.text}>このブラウザでは消せませんでした。</Text>}
    </>}
  </View>;
}

const styles = StyleSheet.create({
  box: { width: '100%', maxWidth: 600, alignSelf: 'center', alignItems: 'center', gap: 8, padding: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  button: { minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderStyle: 'dashed', borderColor: '#1f7a4d', borderRadius: 8, backgroundColor: '#ffffff' },
  danger: { borderColor: '#a33a2a' },
  label: { color: '#10253f', fontSize: 14, fontWeight: '800' },
  text: { color: '#10253f', backgroundColor: '#ffffff', fontSize: 13, fontWeight: '700', padding: 6, textAlign: 'center' },
});
