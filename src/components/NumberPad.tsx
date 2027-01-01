import { ruby } from './Ruby';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const rows = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['けす', '0', '全部消す']];

// Two rows on phones, so the question and the pad are on screen together.
const lowRows = [['1', '2', '3', '4', '5', 'けす'], ['6', '7', '8', '9', '0', '全部消す']];

export default function NumberPad({ disabled, onChange, kana = false, secondGrade = false, compact = false, low = false }: {
  // A low phone: the keys give up a little height so the figure above them can be seen.
  low?: boolean;
  compact?: boolean;
  disabled: boolean;
  kana?: boolean;
  secondGrade?: boolean;
  onChange: (key: string) => void;
}) {
  return (
    <View style={styles.pad}>
      {(compact ? lowRows : rows).map(row => (
        <View key={row[0]} style={styles.row}>
          {row.map(key => {
            const digit = key.length === 1;
            return (
              <Pressable key={key} accessibilityRole="button" disabled={disabled}
                accessibilityState={{ disabled }}
                accessibilityLabel={key === 'けす' ? (kana ? '1もじ けす' : '1文字削除') : digit ? key : kana ? 'こたえを ぜんぶ けす' : 'こたえを全部消す'}
                onPress={() => onChange(key)}
                style={({ pressed }) => [styles.key, low && styles.lowKey, !digit && styles.edit, (pressed || disabled) && styles.dim]}>
                <Text style={[styles.label, !digit && styles.editLabel]}>{kana && key === '全部消す' ? compact ? 'ぜんぶ\nけす' : 'ぜんぶ けす' : secondGrade && key === '全部消す' ? ruby('｜全部《ぜんぶ》｜消《け》す') : key}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { gap: 6 },
  row: { flexDirection: 'row', gap: 6 },
  key: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#e8ecfa' },
  lowKey: { minHeight: 39 },
  edit: { backgroundColor: '#eeebf7' },
  label: { color: '#232b56', fontSize: 22, fontWeight: '700' },
  editLabel: { fontSize: 11, textAlign: 'center' },
  dim: { opacity: 0.6 },
});
