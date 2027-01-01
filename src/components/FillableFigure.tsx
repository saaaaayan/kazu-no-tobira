import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import type { BankDiagram } from '../domain/questionBank';

type Figure = Extract<BankDiagram, { kind: 'devFigure' }>;

/** DEV drafts only (C37): a figure whose circles the child can fill to try numbers out.
 * It is a scratch board: the answer is still typed below, and nothing is checked here.
 */
export function FillableFigure({ diagram, width, disabled, onChange }: {
  diagram: Figure; width: number; disabled?: boolean;
  /** Given for a figure judged by its lines: the placed numbers once every circle is filled, "" before that. */
  onChange?: (value: string) => void;
}) {
  const [placed, setPlaced] = useState<(number | undefined)[]>([]);
  const [picked, setPicked] = useState<number>();
  const scale = width / diagram.width;
  const size = 44 * scale;
  function put(slot: number) {
    const next = Array.from({ length: diagram.slots!.length }, (_, i) => placed[i] === picked && picked !== undefined ? undefined : placed[i]);
    next[slot] = picked;
    setPlaced(next);
    setPicked(undefined);
    onChange?.(next.every(n => n !== undefined) ? next.join(',') : '');
  }
  return <View style={styles.board}>
    <Text style={styles.guide}>すうじを えらんで、○を タップしてね</Text>
    <View style={{ width, height: diagram.height * scale }}>
      <SvgXml xml={diagram.svg} width={width} height={diagram.height * scale}/>
      {diagram.slots!.map(([x, y], i) => <Pressable key={i} testID={'fill-slot-' + i} accessibilityRole="button"
        accessibilityLabel={placed[i] === undefined ? `${i + 1}ばんめの まる` : `${i + 1}ばんめの まる ${placed[i]}`}
        disabled={disabled} onPress={() => put(i)} style={[styles.slot, { left: x * scale - size / 2, top: y * scale - size / 2, width: size, height: size }]}>
        <Text style={[styles.slotText, { fontSize: 22 * scale }]}>{placed[i] ?? ''}</Text>
      </Pressable>)}
    </View>
    <View style={styles.chips}>
      {diagram.numbers!.map(n => <Pressable key={n} testID={'fill-number-' + n} accessibilityRole="button"
        accessibilityState={{ selected: picked === n }} disabled={disabled} onPress={() => setPicked(picked === n ? undefined : n)}
        style={[styles.chip, placed.includes(n) && styles.used, picked === n && styles.picked]}>
        <Text style={[styles.chipText, picked === n && styles.pickedText]}>{n}</Text>
      </Pressable>)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  board: { alignItems: 'center', alignSelf: 'center', gap: 8, backgroundColor: '#fffdf5', borderRadius: 12, padding: 8 },
  guide: { color: '#29345d', fontSize: 13, fontWeight: '700' },
  slot: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  slotText: { color: '#29345d', fontWeight: '900' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  chip: { width: 40, height: 40, borderRadius: 10, borderWidth: 2, borderColor: '#29345d', alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff' },
  used: { opacity: 0.35 },
  picked: { backgroundColor: '#4a5a96', opacity: 1 },
  chipText: { color: '#29345d', fontSize: 20, fontWeight: '900' },
  pickedText: { color: '#ffffff' },
});
