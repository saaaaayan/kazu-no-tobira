// The departure door (DD_QUIZ 6, DD_PROGRESS 4). The server picks and judges; this screen asks
// five questions at a time, shows what was right only at the end, and has the start chosen once.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { departureOnServer, type DepartureView } from '../domain/playServer';
import { ownIsland, startChoices } from '../domain/departure';
import { worldIslands, type WorldStage } from '../domain/worldCatalog';
import { trialGradeOptions, islandHasQuestions } from '../domain/trialEntry';
import type { BankQuestion } from '../domain/questionBank';
import { MathText } from './MathText';
import { PlayerNameTag } from './PlayerName';

export type DepartureQuestion = { turn: number; stage: WorldStage; question: BankQuestion; index: number; total: number;
  title: string; pending: boolean; error: string; onAnswer: (answer: string) => void; onStop: () => void; onPrevious?: () => void };

const islandName = (id: string) => trialGradeOptions.find(item => item.grade.id === id)?.label ?? id;

export function DepartureDoor({ grade, signedIn = false, renderQuestion, renderFigure, onDone, onClose, onHome }: {
  grade?: string; signedIn?: boolean;
  renderQuestion: (question: DepartureQuestion) => ReactNode; renderFigure: (question: BankQuestion) => ReactNode;
  onDone: (island: string) => void; onClose?: () => void; onHome?: () => void;
}) {
  const [view, setView] = useState<DepartureView>();
  const [answers, setAnswers] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [turn, setTurn] = useState(1);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [chosen, setChosen] = useState<string>();
  const busy = useRef(false);

  // A new block starts at its first question.
  function show(next: DepartureView) {
    if (next.state === 'confirmed') { onDone(next.island!); return; }
    setView(next);
    setAnswers([]);
    setIndex(0);
    setTurn(value => value + 1);
  }
  async function send(op: Parameters<typeof departureOnServer>[0], fields: Parameters<typeof departureOnServer>[1] = {}) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      const next = await departureOnServer(op, fields, signedIn);
      if (next.state === 'void') { setError(next.error ?? ''); setView({ state: 'none', grade: view?.grade ?? grade }); }
      else show(next);
      return next;
    } catch (failure) {
      const unread = failure as Error & { index?: number };
      setError(unread.message);
      if (typeof unread.index === 'number') { setIndex(unread.index); setTurn(value => value + 1); }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  // A guest comes here from the title having just chosen to take the door.
  async function open() {
    const status = await send('status');
    if (status?.state === 'none') await send('start', { grade: status.grade ?? grade });
  }
  useEffect(() => { void open(); }, []);

  async function stop() {
    if (typeof window !== 'undefined' && !window.confirm('たびだちの トビラを やめる？ここまでの こたえは のこらないよ。')) return;
    const next = await send('abandon');
    if (next && onClose) onClose();
    else if (next) setView({ state: 'none', grade: view?.grade ?? grade });
  }

  const current = view?.state === 'open' ? view.questions?.[index] : undefined;
  if (view?.state === 'open' && current) {
    const island = worldIslands.find(item => item.id === view.blockGrade);
    const stage = island?.stages[Number(current.stageId.slice(-2)) - 1];
    if (stage) {
      return <>{renderQuestion({ turn, stage, question: current, index, total: 5, pending, error,
        title: 'たびだちの トビラ（' + (view.block! + 1) + 'かいめ）',
        onAnswer: answer => {
          if (busy.current) return;
          const next = [...answers.slice(0, index), answer, ...answers.slice(index + 1)];
          setAnswers(next);
          setError('');
          if (index < 4) { setIndex(index + 1); setTurn(value => value + 1); }
          else void send('submit', { block: view.block, answers: next });
        },
        onStop: () => void stop(),
        onPrevious: index > 0 ? () => { setError(''); setIndex(index - 1); setTurn(value => value + 1); } : undefined,
      })}</>;
    }
  }

  const own = view?.own ?? ownIsland(view?.grade ?? grade ?? 'preschool');
  const recommended = view?.state === 'result' ? view.recommended : undefined;
  // The islands in order, from the present grade's to the recommended one.
  const choices = startChoices(own, recommended).map(id => ({ id,
    label: id === recommended ? (id === own ? 'おすすめで、いまの がくねんの しま：' : 'おすすめの しま：')
      : id === own ? 'いまの がくねんの しま：' : 'しま：' }));
  const button = (label: string, press: () => void, plain = false) => <Pressable accessibilityRole="button" disabled={pending}
    onPress={press} style={[styles.button, plain && styles.plain, pending && styles.dim]}>
    <Text style={styles.buttonText}>{label}</Text>
  </Pressable>;

  return <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.scroll}><View style={styles.panel} testID="departure-door">
    <View style={styles.top}>
      {onHome && <Pressable accessibilityRole="button" onPress={onHome} style={styles.back}><Text style={styles.note}>‹ トップへ もどる</Text></Pressable>}
      <PlayerNameTag/>
    </View>
    <Text accessibilityRole="header" style={styles.title}>たびだちの トビラ</Text>
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    {chosen ? <>
      <Text style={styles.text}>{islandName(chosen)}の しまから はじめるよ。あとから かえられないよ。</Text>
      {!islandHasQuestions(chosen) && <Text style={styles.text}>この しまの もんだいは じゅんびちゅうだよ。できるまでは、まえの しまで あそべるよ。</Text>}
      {button('▶ はじめる', () => void send('confirm', { island: chosen }))}
      {button('もどる', () => setChosen(undefined), true)}
    </> : !view ? <>
      <Text style={styles.text}>{error ? 'つながらなかったよ。' : 'じゅんびを しているよ…'}</Text>
      {!!error && button('もういちど', () => void open())}
      {onClose && button('もどる', onClose, true)}
    </> : <>
      {view.state === 'result' && <>
        <Text style={styles.text}>おつかれさま！ おすすめは「{islandName(view.recommended!)}」の しまだよ。</Text>
        <Text style={styles.note}>おすすめは、はじめる ばしょの めやすだよ。</Text>
      </>}
      {view.state === 'none' && <>
        <Text style={styles.text}>もんだいを 5もんずつ といて、はじめる しまを さがすよ。おおくて 5かい。こたえは さいごに まとめて わかるよ。</Text>
        {button('▶ トビラを うける', () => void send('start', { grade: view.grade ?? grade }))}
      </>}
      <Text style={styles.heading}>どの しまから はじめる？</Text>
      {choices.map(choice => <View key={choice.id}>{button(choice.label + islandName(choice.id), () => setChosen(choice.id), choice.id !== recommended)}</View>)}
      {onClose && button('あとで きめる', onClose, true)}
      {view.state === 'result' && <>
        <Text style={styles.heading}>こたえあわせ</Text>
        {view.review!.map((item, number) => <View key={number} style={styles.item}>
          <Text style={[styles.mark, !item.correct && styles.wrong]}>{(number + 1) + '. ' + (item.correct ? '〇 せいかい' : '✕ ちがうよ')}</Text>
          <MathText style={styles.text} value={item.question.question}/>
          {renderFigure(item.question)}
          <MathText style={styles.text} prefix="きみの こたえ：" value={item.input}/>
          {!item.correct && <MathText style={styles.text} prefix="ただしい こたえ：" value={item.answer}/>}
          <MathText style={styles.note} value={item.explanation}/>
        </View>)}
      </>}
    </>}
  </View></ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f0edf6' },
  scroll: { padding: 12, alignItems: 'center' },
  panel: { width: '100%', maxWidth: 560, backgroundColor: '#fffdf6', borderRadius: 14, padding: 14, gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  back: { minHeight: 40, justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: '#10253f', textAlign: 'center' },
  heading: { fontSize: 17, fontWeight: '800', color: '#10253f', marginTop: 6 },
  text: { fontSize: 15, color: '#1f2d45' },
  note: { fontSize: 13, color: '#4a5670' },
  error: { fontSize: 14, color: '#a3261f' },
  button: { backgroundColor: '#f2c14e', borderRadius: 10, paddingVertical: 12, paddingHorizontal: 10, alignItems: 'center' },
  plain: { backgroundColor: '#e4e0ee' },
  dim: { opacity: 0.5 },
  buttonText: { fontSize: 15, fontWeight: '800', color: '#10253f' },
  item: { borderTopWidth: 1, borderColor: '#ddd6c4', paddingTop: 8, gap: 4 },
  mark: { fontSize: 14, fontWeight: '800', color: '#1c6b3a' },
  wrong: { color: '#a3261f' },
});
