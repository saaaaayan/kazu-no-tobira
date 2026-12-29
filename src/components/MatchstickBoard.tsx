import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { digitSlots, movedSticks, moveStick, readCells, signSlots, toCells } from '../domain/matchstick';

// Where each stick lies inside one character (width 56, height 100): left, top, width, height.
const digitPlace: Record<string, [number, number, number, number]> = {
  a: [10, 0, 36, 12], b: [44, 9, 12, 38], c: [44, 53, 12, 38], d: [10, 88, 36, 12],
  e: [0, 53, 12, 38], f: [0, 9, 12, 38], g: [10, 44, 36, 12],
};
const signPlace: Record<string, [number, number, number, number]> = {
  m: [8, 44, 40, 12], v: [22, 24, 12, 52], l: [8, 66, 40, 12],
};

/** Tap a stick, then tap where it goes. The value is the equation once exactly
 * `moves` sticks sit elsewhere: "?" when a shape is no character, "" before that.
 */
export function MatchstickBoard({ equation, moves, disabled, onChange }: {
  equation: string; moves: number; disabled?: boolean; onChange: (value: string) => void;
}) {
  const [cells, setCells] = useState(() => toCells(equation));
  const [picked, setPicked] = useState<[number, string]>();
  const [width, setWidth] = useState(0);
  const scale = width ? Math.min(1, width / (equation.length * 68)) : 0.6;

  const update = (next: typeof cells) => {
    setCells(next);
    setPicked(undefined);
    onChange(movedSticks(toCells(equation), next) === moves ? readCells(next) ?? '?' : '');
  };
  const tap = (cell: number, slot: string, filled: boolean) => {
    if (filled) setPicked(picked?.[0] === cell && picked[1] === slot ? undefined : [cell, slot]);
    else if (picked) update(moveStick(cells, picked, [cell, slot]));
  };

  return <View style={styles.board} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
    <Text style={styles.guide}>{picked ? 'おきたい ところを タップしてね' : 'うごかす ぼうを タップしてね'}</Text>
    <View style={styles.row}>
      {cells.map((cell, i) => <View key={i} style={{ width: 56 * scale, height: 100 * scale }}>
        {(cell.sign ? signSlots : digitSlots).map(slot => {
          const filled = cell.on.includes(slot);
          if (!filled && !picked) return null;
          const [left, top, w, h] = (cell.sign ? signPlace : digitPlace)[slot];
          const selected = picked?.[0] === i && picked[1] === slot;
          return <Pressable key={slot} disabled={disabled} onPress={() => tap(i, slot, filled)}
            accessibilityRole="button" testID={'stick-' + i + '-' + slot}
            accessibilityLabel={(i + 1) + 'もじめの ' + (filled ? 'ぼう' : 'あいている ところ') + ' ' + slot}
            accessibilityState={{ selected }}
            style={[styles.stick, filled ? styles.on : styles.empty, selected && styles.selected,
              { left: left * scale, top: top * scale, width: w * scale, height: h * scale,
                zIndex: filled ? 2 : 1 }]} />;
        })}
      </View>)}
    </View>
    <Pressable accessibilityRole="button" disabled={disabled} onPress={() => update(toCells(equation))} style={styles.reset}>
      <Text style={styles.resetText}>はじめの かたちに もどす</Text>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  board: { alignSelf: 'stretch', gap: 10, alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: '#fff' },
  guide: { color: '#29345d', fontWeight: '900', fontSize: 15, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  stick: { position: 'absolute', borderRadius: 6 },
  on: { backgroundColor: '#d9822b' },
  empty: { backgroundColor: '#eef0f8', borderWidth: 1, borderStyle: 'dashed', borderColor: '#8e9abc' },
  selected: { backgroundColor: '#c8452f', borderWidth: 2, borderColor: '#29345d' },
  reset: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 9, backgroundColor: '#e9e4f6' },
  resetText: { color: '#4d4e79', fontWeight: '800' },
});
