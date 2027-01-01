// The controls of a midterm or final test (SR-G06): go back, skip, hand in, and look back
// at every answer afterwards. Nothing here says whether an answer is right before that.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MathText } from './MathText';
import { QuestionDiagram } from './QuestionSupport';
import type { BankQuestion } from '../domain/questionBank';
import type { TestReview } from '../domain/playServer';

type Answers = readonly (string | null | undefined)[];

function Choice({ label, onPress, disabled = false, primary = false, testID }: {
  label: string; onPress: () => void; disabled?: boolean; primary?: boolean; testID?: string;
}) {
  return <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
    onPress={onPress} style={({ pressed }) => [styles.button, primary && styles.primary, (disabled || pressed) && styles.dim]}>
    <Text style={[styles.buttonText, primary && styles.primaryText]}>{label}</Text>
  </Pressable>;
}

const answered = (value: string | null | undefined) => typeof value === 'string';

export function TestNav({ index, answers, disabled, message, onMove, onSkip }: {
  index: number; answers: Answers; disabled: boolean; message?: string;
  onMove: (to: number) => void; onSkip: () => void;
}) {
  const now = answers[index];
  return <View testID="test-nav" style={styles.panel}>
    <Text style={styles.note} accessibilityLiveRegion="polite">
      {answered(now) ? 'いまの こたえ：' + now : now === null ? 'とばした もんだいだよ。' : 'まだ こたえていないよ。'}
    </Text>
    <View style={styles.row}>
      <Choice testID="test-back" label="← まえ" disabled={disabled || index === 0} onPress={() => onMove(index - 1)}/>
      <Choice testID="test-skip" label="とばす" disabled={disabled} onPress={onSkip}/>
      <Choice testID="test-next" label={index === answers.length - 1 ? 'みなおす →' : 'つぎ →'} disabled={disabled} onPress={() => onMove(index + 1)}/>
    </View>
    {!!message && <Text accessibilityLiveRegion="polite" style={styles.error}>{message}</Text>}
  </View>;
}

export function TestSubmitPanel({ answers, disabled, message, onMove, onSubmit }: {
  answers: Answers; disabled: boolean; message?: string; onMove: (to: number) => void; onSubmit: () => void;
}) {
  const blank = answers.filter(value => !answered(value)).length;
  return <View testID="test-submit-panel" style={styles.panel}>
    <Text accessibilityRole="header" style={styles.title}>ていしゅつする まえに</Text>
    <Text style={styles.note}>{blank ? 'こたえていない もんだいが ' + blank + 'こ あるよ。こたえていない もんだいは まちがいに なるよ。'
      : 'ぜんぶ こたえたよ。'}</Text>
    <Text style={styles.note}>ばんごうを おすと、もどって なおせるよ。</Text>
    <View style={styles.row}>
      {answers.map((value, i) => <Choice key={i} testID={'test-jump-' + (i + 1)}
        label={(i + 1) + (answered(value) ? ' ✓' : ' －')} disabled={disabled} onPress={() => onMove(i)}/>)}
    </View>
    <Choice testID="test-submit" primary label="ていしゅつする" disabled={disabled} onPress={onSubmit}/>
    {!!message && <Text accessibilityLiveRegion="polite" style={styles.error}>{message}</Text>}
  </View>;
}

export function TestReviewList({ questions, review }: { questions: readonly BankQuestion[]; review: readonly TestReview[] }) {
  return <View testID="test-review" style={styles.panel}>
    <Text accessibilityRole="header" style={styles.title}>こたえを みなおそう</Text>
    {review.map(item => {
      const question = questions[item.seq];
      if (!question) return null;
      return <View key={item.seq} style={styles.card}>
        <Text style={styles.mark}>{item.seq + 1}　{item.correct ? '〇' : '✕'}</Text>
        <MathText style={styles.note} value={question.question}/>
        {question.diagram && <QuestionDiagram diagram={question.diagram} phase="solution" story={question.question}/>}
        <MathText style={styles.note} value={'きみの こたえ：' + (item.input ?? 'こたえていない')}/>
        <MathText style={styles.note} value={'せいかい：' + item.answer}/>
        <MathText style={styles.note} value={item.explanation}/>
      </View>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  panel: { gap: 8, alignSelf: 'stretch', alignItems: 'stretch' },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  button: { minHeight: 44, minWidth: 64, paddingHorizontal: 14, justifyContent: 'center', alignItems: 'center',
    borderRadius: 10, borderWidth: 2, borderColor: '#486a92', backgroundColor: '#ffffff' },
  primary: { backgroundColor: '#486a92' },
  buttonText: { color: '#24405f', fontSize: 16, fontWeight: '800' },
  primaryText: { color: '#ffffff' },
  dim: { opacity: 0.45 },
  title: { color: '#24405f', fontSize: 18, fontWeight: '900', textAlign: 'center' },
  note: { color: '#24405f', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  error: { color: '#a3342c', fontSize: 14, textAlign: 'center' },
  card: { gap: 4, padding: 10, borderRadius: 10, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#c9d3e0' },
  mark: { color: '#24405f', fontSize: 16, fontWeight: '900', textAlign: 'center' },
});
