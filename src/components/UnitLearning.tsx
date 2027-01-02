import { PlayerNameTag } from './PlayerName';
import { useState, useRef } from 'react';
import { createTapGuard } from '../domain/tapGuard';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useGameViewport } from './ScreenSizeFrame';
import Svg, { Circle, Path } from 'react-native-svg';
import { MathText } from './MathText';
import FitBox from './FitBox';
import { QuestionDiagram, TenFrame } from './QuestionSupport';
import { CompanionMoment } from './AdventureCompanion';
import { SparkleBurst } from './AdventureJuice';
import {
  advanceLesson, answerLessonCheck, lessonCheckStart, lessonEnd,
  type LessonDiagram, type LessonProgress, type PictureName, type UnitLesson,
} from '../domain/unitLessons';

const pictureLabels: Record<PictureName, string> = { bell: 'すず', berry: 'きのみ', star: 'ほし' };
function Picture({ name, faded = false }: { name: PictureName; faded?: boolean }) {
  return <Svg width={28} height={28} viewBox="0 0 32 32" accessible={false} opacity={faded ? 0.5 : 1}>
    {name === 'bell' && <>
      <Path d="M6 23h20c-4-3-3-5-4-10a6 6 0 0 0-12 0c-1 5 0 7-4 10Z" fill="#ffcf62" stroke="#825027" strokeWidth={2}/>
      <Circle cx={16} cy={6} r={2} fill="#825027"/><Circle cx={16} cy={26} r={2.4} fill="#af6133"/>
    </>}
    {name === 'berry' && <>
      <Path d="M16 10q3-8 11-7-1 8-11 9" fill="#34846c"/>
      <Circle cx={15} cy={18} r={10} fill="#c64863" stroke="#833958" strokeWidth={2}/>
      <Circle cx={12} cy={15} r={2.4} fill="#ffacb0"/>
    </>}
    {name === 'star' && <Path d="m16 3 4 8 9 1-6 7 1 9-8-4-8 4 1-9-6-7 9-1Z" fill="#f4c458" stroke="#8f5c26" strokeWidth={2}/>}
  </Svg>;
}

const tableHeadings = ['ひだり,みぎ', 'しるし,よみかた', 'しき,こたえ'];

function Action({ label, onPress, disabled, secondary }: { label: string; onPress: () => void; disabled?: boolean; secondary?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled}
    style={({ pressed }) => [styles.button, secondary && styles.secondary, disabled && styles.disabled, pressed && styles.pressed]}
    onPress={onPress}>
    <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{label}</Text>
  </Pressable>;
}

function Diagram({ diagram, action, revealed }: { diagram: LessonDiagram; action?: 'count' | 'pair'; revealed: number }) {
  const [counted, setCounted] = useState<number[]>([]);
  const [paired, setPaired] = useState(0);
  if (diagram.kind === 'table') {
    const headed = tableHeadings.includes(diagram.cells[0]?.join() ?? '');
    return <View style={styles.chart}>
      {diagram.cells.map((row, index) => <View key={index} style={styles.route}>
        {row.map((cell, i) => <View key={i} style={[styles.tableCell, headed && index === 0 && styles.tableHead]}>
          <MathText style={[styles.tableText, headed && index === 0 && styles.tableHeadText]} value={cell}/>
        </View>)}
      </View>)}
    </View>;
  }
  // No story is passed: a lesson shows what was taken away with its marks, as its text says.
  // It is shrunk, as on a question's screen, when the page would not fit.
  if (diagram.kind === 'figure') return <FitBox active smallest={0.6} when={String(revealed)}>
    <View style={styles.chart}><QuestionDiagram diagram={diagram.figure} phase="question"/></View>
  </FitBox>;
  if (diagram.kind === 'frame') return <View style={styles.chart}><TenFrame first={diagram.count} second={0}/></View>;
  if (diagram.kind === 'row') return <View style={styles.chart}>
    <View style={styles.line} accessible accessibilityLabel={diagram.left + 'から ' + diagram.right + 'まで ' + diagram.count + 'にん。いろと わの ついた こ：' + diagram.left + 'から ' + diagram.marked.join('、') + 'ばんめ'}>
      <Text style={styles.lineEnd}>{diagram.left}</Text>
      {Array.from({ length: diagram.count }, (_, i) => {
        const marked = diagram.marked.includes(i + 1);
        return <View key={i} style={[styles.place, marked && styles.placeMarked]}>
          <View style={[styles.child, marked && styles.childMarked]}/>
        </View>;
      })}
      <Text style={styles.lineEnd}>{diagram.right}</Text>
    </View>
  </View>;
  if (diagram.kind === 'boxes') return <View style={styles.chart}>
    <Text style={styles.boxTotal}>ぜんぶで {diagram.hidden === 'total' ? '？' : diagram.left + diagram.right}こ</Text>
    {/* Every marble in one row, to count before looking at the two boxes (owner's request, 2026-12-31). */}
    {diagram.hidden !== 'total' && <View style={styles.marbleRow} accessible={false}>
      {Array.from({ length: diagram.left + diagram.right }, (_, i) => <View key={i} style={styles.marble}/>)}
    </View>}
    <View style={styles.boxes}>
      {([[diagram.labels?.[0] ?? 'ひだりの はこ', diagram.left, false], [diagram.labels?.[1] ?? 'みぎの はこ', diagram.right, diagram.hidden === 'right']] as const).map(([name, count, hidden], side) =>
        <View key={side} style={styles.boxColumn} accessible accessibilityLabel={name + (hidden ? ' ？' : ' ' + count + 'こ')}>
          <Text style={styles.boxName}>{name}</Text>
          <View style={styles.box}>
            {hidden ? <Text style={styles.boxUnknown}>？</Text>
              : Array.from({ length: count }, (_, i) => <View key={i} style={styles.marble}/>)}
          </View>
        </View>)}
    </View>
  </View>;
  if (diagram.kind === 'path') {
    const numbers = Array.from({ length: diagram.last - diagram.first + 1 }, (_, i) => diagram.first + i);
    return <View style={styles.chart}>
      <View style={styles.route}>
        {numbers.map(value => {
          const visited = diagram.start !== undefined && diagram.end !== undefined &&
            value >= diagram.start && (value === diagram.start ? revealed >= 1 : value <= diagram.end && revealed >= 2);
          return <View key={value} style={[styles.numberTile, visited && styles.visited]}>
            <Text style={styles.number}>{value === diagram.hidden ? '？' : value}</Text>
          </View>;
        })}
      </View>
      {/* Each word under its own end of the line of numbers. */}
      <View style={styles.ends}><Text style={styles.small}>← ちいさい</Text><Text style={styles.small}>おおきい →</Text></View>
    </View>;
  }
  if (diagram.kind === 'pairs') {
    const columns = Math.max(diagram.left, diagram.right);
    const pairs = Math.min(diagram.left, diagram.right);
    return <View style={styles.chart}>
      <Text style={styles.small}>うえ</Text>
      <View style={styles.route}>{Array.from({length:columns}, (_, i) =>
        <View key={i} style={styles.pairColumn}>
          <View accessible={i < diagram.left} accessibilityLabel={i < diagram.left ? 'うえの きのみ' : undefined} style={styles.pairSlot}>{i < diagram.left && <Picture name="berry" />}</View>
          <View style={[styles.pairLink, i < paired && styles.pairLinkOn]} />
          <View accessible={i < diagram.right} accessibilityLabel={i < diagram.right ? 'したの きのみ' : undefined} style={styles.pairSlot}>{i < diagram.right && <Picture name="berry" />}</View>
        </View>)}</View>
      <Text style={styles.small}>した</Text>
      {action === 'pair' && <>
        {paired < pairs
          ? <Action secondary label="ひとくみ つくる" onPress={() => setPaired(paired + 1)} />
          : <Text accessibilityLiveRegion="polite" style={styles.activityFeedback}>{diagram.left === diagram.right ? 'のこりは ないね。おなじ かずだよ。' : 'ペアに なれない きのみが ある ほうが おおいね。'}</Text>}
      </>}
    </View>;
  }
  return <View style={styles.chart}>
    {diagram.count === 0
      ? <View accessible accessibilityLabel="なにも はいっていない かご" style={styles.basket}>
          <Svg width={92} height={60} viewBox="0 0 92 60" accessible={false}>
            <Path d="M21 28C21 1 71 1 71 28" fill="none" stroke="#a46d45" strokeWidth={5}/>
            <Path d="M12 24h68l-9 28H21Z" fill="#e2a361" stroke="#a46d45" strokeWidth={3}/>
            <Path d="M22 36h48m-45 8h42" stroke="#fff0bb" strokeWidth={2}/>
          </Svg>
        </View>
      : <View style={styles.objects}>{Array.from({ length: diagram.count }, (_, i) => {
          if (action !== 'count') return <View key={i} accessible accessibilityLabel={pictureLabels[diagram.picture]} style={styles.token}><Picture name={diagram.picture}/></View>;
          const position = counted.indexOf(i);
          return <Pressable key={i} accessibilityRole="button" accessibilityLabel={pictureLabels[diagram.picture] + 'の え ' + (i + 1)}
            accessibilityState={{ selected: position >= 0 }} style={[styles.token, position >= 0 && styles.visited]}
            onPress={() => setCounted(current => current.includes(i) ? current : [...current, i])}>
            <Picture name={diagram.picture} faded={position >= 0} />
            {position >= 0 && <Text style={styles.tokenNumber}>{position + 1}</Text>}
          </Pressable>;
        })}</View>}
    {action === 'count' && <Text accessibilityLiveRegion="polite" style={styles.activityFeedback}>
      {counted.length === diagram.count ? 'ぜんぶで ' + counted.length + 'こ！' : counted.length ? counted.length + 'こ かぞえたよ。' : 'ひとつずつ さわろう。'}
    </Text>}
  </View>;
}

type LessonProps = {
  lesson: UnitLesson;
  progress: LessonProgress;
  busy: boolean;
  error: string;
  practice: boolean;
  onChange: (next: LessonProgress) => void;
  onBack: () => void;
  onChallenge?: () => void;
};

// A phone that cannot show a whole page at the usual sizes tightens the heading and the gaps
// (owner, 2026-12-31: fit the screen).
const useLowPhone = () => { const { width, height } = useGameViewport(); return width < 600 && height < 700; };

export function UnitLearning(props: LessonProps) {
  const low = useLowPhone();
  const { lesson, progress, busy, error, onBack } = props;
  const end = lessonEnd(lesson);
  return <View style={[styles.panel, low && styles.lowGap]}>
    <View style={[styles.hero, low && styles.lowHero]}>
      <View style={styles.top}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onBack} style={styles.back}>
          <Text style={styles.backText}>{lesson.grade==='e1'?'‹ しまの マップへ':'‹ 島の マップへ'}</Text>
        </Pressable>
        <PlayerNameTag/>
      </View>
      {!low && <Text style={styles.eyebrow}>✦ オイラーの まなびの とびら</Text>}
      <Text accessibilityRole="header" style={[styles.title, low && styles.lowTitle]}>{lesson.title}</Text>
      <Text style={styles.progressText}>{props.practice ? 'おためし・きろくなし　' : ''}{Math.min(progress.page + 1, end + 1)} / {end + 1}</Text>
      <View style={styles.meter} accessible={false}><View style={[styles.meterFill, { width: ((progress.page + 1) / (end + 1) * 100) + '%' as `${number}%` }]} /></View>
    </View>
    <LessonContent key={progress.page} {...props} />
    {progress.page >= end - 1 && (
      <Action label={lesson.grade==='e1'?'しまの マップへ もどる':'島の マップへ もどる'} disabled={busy} secondary onPress={onBack} />
    )}
    {error ? <Text accessibilityLiveRegion="polite" style={styles.problem}>{error}</Text> : null}
  </View>;
}

function LessonContent({ lesson, progress, busy, onChange, onChallenge }: LessonProps) {
  const low = useLowPhone();
  const [revealed, setRevealed] = useState(0);
  const [tapGuard] = useState(createTapGuard);
  const goNext = () => { if (tapGuard.blocks()) return; tapGuard.mark(); onChange(advanceLesson(lesson, progress)); };
  const page = progress.page;
  const chapter = lesson.steps[page - 1];
  const example = lesson.workedExamples[page - 1 - lesson.steps.length];
  const check = lesson.checks[page - lessonCheckStart(lesson)];
  if (page >= lessonEnd(lesson)) return <View style={[styles.card, styles.completeCard]}>
    <SparkleBurst />
    <Text accessibilityRole="header" style={[styles.heading, low && styles.lowHeading]}>がくしゅう クリア！</Text>
    <Text style={styles.text}>たしかめ もんだいに ぜんぶ せいかいしたね。</Text>
    <CompanionMoment mood="clear" speech={lesson.completionMessage} />
    {onChallenge && <Action label="ステージもんだいに チャレンジ" disabled={busy} onPress={onChallenge} />}
  </View>;
  return <View style={[styles.card, low && styles.lowCard]}>
    {page === 0 && <>
      <Text accessibilityRole="header" style={[styles.heading, low && styles.lowHeading]}>きょうの めあて</Text>
      {lesson.goals.map(goal => <MathText key={goal} style={[styles.text, low && styles.lowText]} value={goal}/>)}
      <CompanionMoment mood="ready" variation={page} />
      <Text style={styles.text}>{lesson.readiness}</Text>
      <Action label="いっしょに はじめる" disabled={busy} onPress={goNext} />
    </>}
    {chapter && <>
      <Text accessibilityRole="header" style={[styles.heading, low && styles.lowHeading]}>{chapter.title}</Text>
      <MathText style={[styles.text, low && styles.lowText]} value={chapter.text}/>
      {chapter.diagram && <Diagram diagram={chapter.diagram} revealed={0} action={chapter.action} />}
      <Action label="つぎへ" disabled={busy} onPress={goNext} />
    </>}
    {example && <>
      <Text accessibilityRole="header" style={[styles.heading, low && styles.lowHeading]}>{example.title}</Text>
      <MathText style={[styles.text, low && styles.lowText]} value={example.text}/>
      <Diagram diagram={example.diagram} revealed={revealed} />
      {example.reveal.slice(0, revealed).map((text, i) => <View key={i} style={[styles.reveal, low && styles.lowReveal]}><MathText style={[styles.text, low && styles.lowText]} value={text} prefix={(i + 1) + '. '}/></View>)}
      {revealed < example.reveal.length
        ? <Action secondary label={revealed ? 'つぎの かんがえかたを みる' : 'かんがえかたを みる'} disabled={busy} onPress={() => setRevealed(revealed + 1)} />
        : <Action label={page + 1 === lessonCheckStart(lesson) ? 'たしかめ もんだいへ' : 'つぎへ'} disabled={busy} onPress={goNext} />}
    </>}
    {check && <>
      <Text accessibilityRole="header" style={[styles.heading, low && styles.lowHeading]}>たしかめ {page - lessonCheckStart(lesson) + 1} / {lesson.checks.length}</Text>
      <MathText style={[styles.text, low && styles.lowText]} value={check.prompt}/>
      {check.diagram && <Diagram diagram={check.diagram} revealed={0} />}
      <View style={styles.options}>{check.choices.map(choice => <Pressable key={choice} accessibilityRole="button"
        accessibilityLabel={choice + ' を えらぶ'} disabled={busy || progress.checks[check.id]?.correct}
        style={[styles.choice, progress.checks[check.id]?.lastAnswer === choice && styles.visited]}
        onPress={() => { if (tapGuard.blocks()) return; tapGuard.mark(); onChange(answerLessonCheck(lesson, progress, choice, new Date().toISOString())); }}>
        <Text style={styles.choiceText}>{choice}</Text>
      </Pressable>)}</View>
      {progress.checks[check.id] && (progress.checks[check.id].correct
        ? <View style={styles.right}><Text accessibilityLiveRegion="polite" style={styles.text}>せいかい！ {check.explanation}</Text></View>
        : <View style={styles.retry}><Text accessibilityLiveRegion="polite" style={styles.text}>もういちど。 {check.retryHint}</Text></View>)}
      {progress.checks[check.id]?.correct && <Action label={page + 1 === lessonEnd(lesson) ? 'がくしゅうの けっかを みる' : 'つぎの もんだいへ'} disabled={busy} onPress={goNext} />}
    </>}
  </View>;
}

const styles = StyleSheet.create({
  panel: { alignSelf: 'center', width: '100%', maxWidth: 720, gap: 12 },
  hero: { backgroundColor: '#29355f', padding: 16, borderRadius: 20, gap: 6 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch' },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { color: '#dbe5ff', fontWeight: '800', fontSize: 15 },
  eyebrow: { color: '#ffdc92', fontWeight: '900', fontSize: 14 },
  // Break a long stage title at its spaces, never inside a word.
  title: { color: '#fff8e7', fontSize: 28, fontWeight: '900', ...(Platform.OS === 'web' ? { wordBreak: 'keep-all' } as object : {}) },
  progressText: { color: '#e0e9ff', fontSize: 14 },
  meter: { height: 6, borderRadius: 6, backgroundColor: '#56638d', overflow: 'hidden' },
  meterFill: { height: 6, borderRadius: 6, backgroundColor: '#ffce77' },
  card: { backgroundColor: '#fffaf0', padding: 16, gap: 14, borderRadius: 20, borderWidth: 1, borderColor: '#e6d9b4' },
  lowGap: { gap: 6 },
  lowHero: { padding: 8, gap: 2, borderRadius: 14 },
  lowTitle: { fontSize: 21 },
  lowCard: { padding: 10, gap: 6 },
  lowHeading: { fontSize: 19, lineHeight: 26 },
  lowText: { fontSize: 16, lineHeight: 22 },
  completeCard: { position: 'relative', overflow: 'hidden', backgroundColor: '#fff3cd' },
  heading: { fontWeight: '900', fontSize: 23, lineHeight: 32, color: '#273558' },
  text: { fontSize: 17, lineHeight: 27, color: '#283750', fontWeight: '600' },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  small: { fontSize: 13, color: '#37486b', fontWeight: '700' },
  problem: { color: '#943e3e', fontSize: 16, padding: 10, backgroundColor: '#fff0e8', borderRadius: 10 },
  chart: { borderRadius: 16, backgroundColor: '#e8efff', padding: 10, alignItems: 'stretch', gap: 8 },
  objects: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 8 },
  token: { height: 58, width: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderColor: '#a9b8db', borderWidth: 1, backgroundColor: '#fffcf3' },
  tokenNumber: { fontWeight: '900', color: '#233c5d', fontSize: 16 },
  route: { flexDirection: 'row', gap: 2 },
  numberTile: { flex: 1, borderRadius: 6, minHeight: 40, backgroundColor: '#fffaf0', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#b8c7e3' },
  number: { color: '#243653', fontSize: 14, fontWeight: '900' },
  visited: { backgroundColor: '#ffe6a0', borderColor: '#ab7733' },
  tableCell: { flex: 1, minWidth: 0, backgroundColor: '#fffaf0', borderRadius: 6, padding: 4, justifyContent: 'center', alignItems: 'center' },
  tableText: { fontSize: 17, lineHeight: 24, color: '#283750', fontWeight: '700' },
  tableHead: { backgroundColor: '#3e5597' },
  tableHeadText: { color: '#fff', fontWeight: '900' },
  boxTotal: { fontSize: 17, fontWeight: '900', color: '#283750', textAlign: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  lineEnd: { fontSize: 15, fontWeight: '900', color: '#37486b', marginHorizontal: 2 },
  place: { width: 28, height: 28, borderRadius: 14, borderWidth: 3, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  placeMarked: { borderColor: '#8a3d12' },
  child: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#8d9bbd' },
  childMarked: { backgroundColor: '#f08a24' },
  marbleRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  boxes: { flexDirection: 'row', gap: 10 },
  boxColumn: { flex: 1, minWidth: 0, alignItems: 'stretch', gap: 4 },
  boxName: { fontSize: 15, fontWeight: '900', color: '#37486b', textAlign: 'center' },
  box: { minHeight: 76, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center', justifyContent: 'center', alignItems: 'center', gap: 6, padding: 8, borderWidth: 3, borderColor: '#a46d45', borderRadius: 10, backgroundColor: '#fffaf0' },
  marble: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#3e6fc0' },
  boxUnknown: { fontSize: 32, fontWeight: '900', color: '#283658' },
  pairColumn: { flex: 1, alignItems: 'center', borderRadius: 8, backgroundColor: '#fffaf0' },
  pairSlot: { height: 34, justifyContent: 'center' },
  pairLink: { width: 3, height: 15 },
  pairLinkOn: { backgroundColor: '#397b74', borderRadius: 3 },
  basket: { alignSelf: 'center', padding: 5 },
  activityFeedback: { color: '#2f4c62', fontWeight: '800', textAlign: 'center', fontSize: 16 },
  options: { flexDirection: 'row', gap: 9 },
  choice: { minHeight: 56, borderRadius: 12, flex: 1, backgroundColor: '#f0edf9', borderWidth: 2, borderColor: '#a5add3', justifyContent: 'center', alignItems: 'center' },
  choiceText: { fontSize: 26, fontWeight: '900', color: '#283658' },
  reveal: { fontSize: 16, lineHeight: 26, color: '#283750', backgroundColor: '#f6ebcc', borderRadius: 9, padding: 10 },
  right: { backgroundColor: '#e0f3de', borderRadius: 9, padding: 10 },
  lowReveal: { padding: 5 },
  retry: { backgroundColor: '#fff0cd', borderRadius: 9, padding: 10 },
  button: { backgroundColor: '#3e5597', minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 12, padding: 10 },
  secondary: { backgroundColor: '#fff2cc', borderWidth: 1, borderColor: '#d6b56b' },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.82 },
  buttonText: { fontSize: 17, fontWeight: '900', textAlign: 'center', color: '#fff' },
  secondaryText: { color: '#344164' },
});
