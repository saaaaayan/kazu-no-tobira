// "This question looks wrong" (DD_QUESTION_REPORT 1): a small link at the top right of a
// question, four reasons and an optional note. The round goes on; nothing here changes a score.
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAppSettings } from '../domain/appSettingsLoad';
import type { ReportReason } from '../domain/playServer';
import { ruby } from './Ruby';

// The words for grade one (kana), grade two (readings above the kanji) and the rest.
const reasons: [ReportReason, string, string, string][] = [
  ['answer', 'こたえが ちがう', '｜答《こた》えが ちがう', '答えがちがう'],
  ['text', 'もんだいの ぶんが おかしい', '｜問題《もんだい》の ｜文《ぶん》が おかしい', '問題の文がおかしい'],
  ['figure', 'えや ずが おかしい', '｜絵《え》や ｜図《ず》が おかしい', '絵や図がおかしい'],
  ['other', 'そのほか', 'そのほか', 'そのほか'],
];

export default function ReportQuestion({ grade, send }: {
  grade: string;
  send: (reason: ReportReason, note: string) => Promise<boolean>;
}) {
  const { features } = useAppSettings();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<'form' | 'sending' | 'sent' | 'failed'>('form');
  const [note, setNote] = useState('');
  // Which opening of the window is on screen: a late answer to an earlier one changes nothing.
  const shown = useRef(0);
  const sending = useRef(false);
  const words = grade === 'e1' ? 1 : grade === 'e2' ? 2 : 3;
  const close = () => { shown.current += 1; sending.current = false; setOpen(false); setState('form'); };
  // The thanks go away by themselves, back to the question.
  useEffect(() => {
    if (!open || state !== 'sent') return;
    const timer = setTimeout(close, 2000);
    return () => clearTimeout(timer);
  }, [open, state]);
  async function choose(reason: ReportReason) {
    if (sending.current) return;
    sending.current = true;
    setState('sending');
    const opening = shown.current;
    const sent = await send(reason, note);
    if (opening !== shown.current) return;
    sending.current = false;
    if (sent) setNote('');
    setState(sent ? 'sent' : 'failed');
  }
  if (!features.report) return null;
  return (<>
    <Pressable testID="report-open" accessibilityRole="button" onPress={() => setOpen(true)} style={styles.link}>
      <Text style={styles.linkText}>もんだいが おかしい？</Text>
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.shade}>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.card} keyboardShouldPersistTaps="handled">
          {state === 'sent' || state === 'failed' ? <>
            <Text testID="report-result" accessibilityLiveRegion="polite" style={styles.title}>
              {state === 'sent' ? 'おしえてくれて ありがとう' : words === 1 ? 'おくれませんでした。あとで ためしてね'
                : words === 2 ? ruby('｜送《おく》れませんでした。あとで ためしてね') : '送れませんでした。あとで ためしてね'}
            </Text>
            <Pressable accessibilityRole="button" onPress={close} style={styles.reason}>
              <Text style={styles.reasonText}>もどる</Text>
            </Pressable>
          </> : <>
            <Text accessibilityRole="header" style={styles.title}>どこが おかしい？</Text>
            <Text style={styles.help}>かきたい ことが あれば かいてね（なくても いいよ）</Text>
            <TextInput testID="report-note" accessibilityLabel="かきたい こと" value={note} onChangeText={setNote}
              maxLength={200} multiline editable={state !== 'sending'} style={styles.input}/>
            <Text style={styles.warning}>なまえや じゅうしょは かかないでね</Text>
            <Text style={styles.help}>{state === 'sending' ? 'おくっているよ…' : '下の どれかを おすと おくるよ'}</Text>
            {reasons.map(([id, kana, readings, plain]) => (
              <Pressable key={id} testID={'report-reason-' + id} accessibilityRole="button" disabled={state === 'sending'}
                accessibilityState={{ disabled: state === 'sending' }} onPress={() => void choose(id)}
                style={({ pressed }) => [styles.reason, (pressed || state === 'sending') && styles.dim]}>
                <Text style={styles.reasonText}>{words === 1 ? kana : words === 2 ? ruby(readings) : plain}</Text>
              </Pressable>
            ))}
            <Pressable testID="report-close" accessibilityRole="button" onPress={close} style={styles.cancel}>
              <Text style={styles.cancelText}>やめて もどる</Text>
            </Pressable>
          </>}
        </ScrollView>
      </View>
    </Modal>
  </>);
}

const styles = StyleSheet.create({
  link: { minHeight: 34, paddingHorizontal: 4, justifyContent: 'center', flexShrink: 1 },
  linkText: { color: '#5b6478', fontSize: 12, textDecorationLine: 'underline', textAlign: 'right' },
  shade: { flex: 1, backgroundColor: 'rgba(16,24,48,0.6)', alignItems: 'center', justifyContent: 'center', padding: 12 },
  scroll: { flexGrow: 0, width: '100%', maxWidth: 360, maxHeight: '100%', backgroundColor: '#fffdf7', borderRadius: 18 },
  card: { padding: 16, gap: 8 },
  title: { color: '#1d2a4d', fontSize: 18, fontWeight: '900', textAlign: 'center' },
  help: { color: '#46516b', fontSize: 13 },
  input: { minHeight: 64, borderWidth: 1, borderColor: '#8495b3', borderRadius: 10, padding: 8, fontSize: 16, color: '#1d2a4d', backgroundColor: '#fff', textAlignVertical: 'top' },
  warning: { color: '#a13a1e', fontSize: 13, fontWeight: '800' },
  reason: { minHeight: 44, borderWidth: 2, borderColor: '#3b5bb5', borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, backgroundColor: '#eef2ff' },
  reasonText: { color: '#1d2a4d', fontSize: 16, fontWeight: '800' },
  cancel: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: '#46516b', fontSize: 14, textDecorationLine: 'underline' },
  dim: { opacity: 0.6 },
});
