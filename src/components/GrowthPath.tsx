// The growth path (C72, DD_GROWTH 12): what is shown before a round. No island or stage is
// named here, only the school year and the unit (DD_GROWTH 10).
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { growthHome, growthPreview, type GrowthChecks, type GrowthDaily, type GrowthUnit } from '../domain/playServer';
import { ruby } from './Ruby';

const gradeNames: Record<string, string> = { preschool: 'ようじ', e1: '小1', e2: '小2', e3: '小3', e4: '小4', e5: '小5', e6: '小6',
  j1: '中1', j2: '中2', j3: '中3', h1: '高1', h2: '高2', h3: '高3', sage: '' };

const times = [5, 15, 30, 60];
// Each kind of question in today's study, with why it is there (DD_GROWTH 4.2).
const kinds = [['weak', 'この前 まちがえた 所'], ['retention', '前に できた 問題を、もう一度'], ['strong', 'とくいな 所'],
  ['new', 'あたらしい 問題'], ['basic', 'どだいを たしかめる']] as const;

const later = (days: number) => days === 1 ? 'あした' : days + '日ご';

export function GrowthPath({ busy, onStart, onCheck, onDaily, onBack }: {
  busy: boolean; onStart: (unit: GrowthUnit) => void; onCheck: () => void; onDaily: () => void; onBack: () => void }) {
  const [page, setPage] = useState<'top' | 'weak' | 'checks' | 'daily'>('top');
  const [daily, setDaily] = useState<GrowthDaily>();
  // The time tapped last; without one the remembered time is shown.
  const [minutes, setMinutes] = useState<number>();
  const [units, setUnits] = useState<GrowthUnit[]>();
  const [checks, setChecks] = useState<GrowthChecks>();
  const [failed, setFailed] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setFailed('');
    growthHome().then(home => { if (current) { setUnits(home.weak); setChecks(home.checks); } },
      error => { if (current) setFailed(error instanceof Error ? error.message : 'つながらなかったよ。もういちど おしてね。'); });
    return () => { current = false; };
  }, [attempt]);
  useEffect(() => {
    if (page !== 'daily') return;
    let current = true;
    setDaily(undefined);
    setFailed('');
    growthPreview(minutes).then(next => { if (current) setDaily(next); },
      error => { if (current) setFailed(error instanceof Error ? error.message : 'つながらなかったよ。もういちど おしてね。'); });
    return () => { current = false; };
  }, [page, minutes, attempt]);
  const total = units?.reduce((sum, unit) => sum + unit.count, 0) ?? 0;

  const button = (label: string, press: () => void, options: { main?: boolean; testID?: string; name?: string } = {}) =>
    <Pressable testID={options.testID} accessibilityRole="button" accessibilityLabel={options.name} disabled={busy}
      accessibilityState={{ disabled: busy }} onPress={press}
      style={({ pressed }) => [styles.button, options.main && styles.main, (busy || pressed) && styles.dim]}>
      <Text style={[styles.buttonText, options.main && styles.mainText]}>{ruby(label)}</Text>
    </Pressable>;

  return <View style={styles.panel} testID="growth-path">
    <Pressable accessibilityRole="button" onPress={page === 'top' ? onBack : () => setPage('top')} style={styles.back}>
      <Text style={styles.backText}>{ruby(page === 'top' ? '‹ もどる' : '‹ ｜成長《せいちょう》の ｜道《みち》')}</Text>
    </Pressable>
    <Text accessibilityRole="header" style={styles.title}>{ruby(page === 'top' ? '｜成長《せいちょう》の ｜道《みち》' : page === 'daily' ? '｜今日《きょう》の ｜学習《がくしゅう》' : page === 'weak' ? '｜苦手《にがて》｜克服《こくふく》' : '｜定着《ていちゃく》｜確認《かくにん》')}</Text>
    {!!failed && <>
      <Text accessibilityLiveRegion="polite" style={styles.error}>{failed}</Text>
      {button('もういちど', () => setAttempt(value => value + 1))}
    </>}
    {!failed && !units && <Text accessibilityLiveRegion="polite" style={styles.note}>よみこんでいるよ…</Text>}
    {units && page === 'top' && button('｜今日《きょう》の ｜学習《がくしゅう》', () => setPage('daily'), { main: true, testID: 'growth-daily' })}
    {units && page === 'top' && <Text style={styles.note}>{ruby('じかんを えらぶと、きょうの おすすめの もんだいが でるよ。')}</Text>}
    {page === 'daily' && <View style={styles.times}>{times.map(time => {
      const on = (minutes ?? daily?.minutes) === time;
      return <Pressable key={time} testID={'growth-minutes-' + time} accessibilityRole="button" accessibilityState={{ selected: on, disabled: busy }}
        disabled={busy} onPress={() => setMinutes(time)} style={[styles.time, on && styles.main]}>
        <Text style={[styles.buttonText, on && styles.mainText]}>{time}分</Text>
      </Pressable>;
    })}</View>}
    {page === 'daily' && !daily && !failed && <Text accessibilityLiveRegion="polite" style={styles.note}>よみこんでいるよ…</Text>}
    {page === 'daily' && daily && <>
      {kinds.filter(([kind]) => daily.kinds[kind] > 0).map(([kind, reason]) => <View key={kind} style={styles.unit}>
        <Text style={styles.unitName}>{ruby(reason)}</Text><Text style={styles.count}>{daily.kinds[kind]}もん</Text>
      </View>)}
      <Text style={styles.note}>{'1かい ' + daily.count + 'もん。きょうは ' + daily.rounds + 'かいが めやすで、' + daily.done + 'かい おわったよ。'}</Text>
      {daily.count === 0 && !daily.unfinished ? <Text style={styles.note}>{ruby('きょう だせる もんだいは ぜんぶ おわったよ。')}</Text>
        : button(daily.unfinished ? 'つづきから' : 'はじめる', onDaily, { main: true, testID: 'growth-daily-start' })}
    </>}
    {units && page === 'top' && button('｜苦手《にがて》｜克服《こくふく》　' + total + 'もん', () => setPage('weak'), { main: true, testID: 'growth-weak' })}
    {units && page === 'top' && <Text style={styles.note}>{ruby('まちがえた もんだいを、もう ｜一度《いちど》 とけるよ。')}</Text>}
    {checks && page === 'top' && button('｜定着《ていちゃく》｜確認《かくにん》　' + checks.due + 'もん', () => setPage('checks'), { main: true, testID: 'growth-checks' })}
    {checks && page === 'top' && <Text style={styles.note}>{ruby('できるように なった もんだいを、｜日《ひ》を おいて たしかめるよ。')}</Text>}
    {checks && page === 'checks' && <>
      <Text style={styles.note}>{checks.due > 0 ? 'きょう たしかめる もんだいは ' + checks.due + 'もん あるよ。' : 'きょう たしかめる もんだいは ないよ。'}</Text>
      {checks.due > 0 && button('はじめる', onCheck, { main: true, testID: 'growth-check-start' })}
      {checks.next && <Text style={styles.note}>{'つぎは ' + later(checks.next.days) + '、' + checks.next.count + 'もん。'}</Text>}
      {!checks.next && checks.due === 0 && <Text style={styles.note}>{ruby('｜苦手《にがて》｜克服《こくふく》で せいかいした もんだいが、つぎの ｜日《ひ》から ここに ｜入《はい》るよ。')}</Text>}
    </>}
    {units && page === 'weak' && (units.length === 0
      ? <Text style={styles.note}>{ruby('いまは ときなおす もんだいが ないよ。ぼうけんで まちがえた もんだいが、ここに ｜入《はい》るよ。')}</Text>
      : <>
        <Text style={styles.note}>{ruby('もとの もんだいに せいかいすると、ここから きえるよ。')}</Text>
        {units.map(unit => <View key={unit.unit} style={styles.unit}>
          <Text style={styles.unitName}>{ruby((gradeNames[unit.grade] ? gradeNames[unit.grade] + '　' : '') + unit.name)}</Text>
          <Text style={styles.count}>{unit.count}もん</Text>
          {button('ときなおす', () => onStart(unit), { main: true, testID: 'growth-weak-' + unit.unit, name: unit.name + ' を ときなおす' })}
        </View>)}
      </>)}
  </View>;
}

const styles = StyleSheet.create({
  panel: { backgroundColor: '#fffdf7', borderRadius: 22, padding: 14, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  back: { alignSelf: 'flex-start', paddingVertical: 6, paddingRight: 12 },
  backText: { color: '#465a9a', fontWeight: '900', fontSize: 14 },
  title: { color: '#29345d', fontWeight: '900', fontSize: 22, textAlign: 'center' },
  note: { color: '#3c4b61', lineHeight: 24, fontSize: 14, textAlign: 'center' },
  error: { color: '#a33a3a', fontSize: 14, textAlign: 'center' },
  unit: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: '#d9d3ea', borderRadius: 14, padding: 10 },
  unitName: { flex: 1, color: '#29345d', fontWeight: '700', fontSize: 15, lineHeight: 24 },
  count: { color: '#3c4b61', fontSize: 13 },
  times: { flexDirection: 'row', gap: 8 },
  time: { flex: 1, minHeight: 48, borderRadius: 13, backgroundColor: '#e8e2f3', justifyContent: 'center', alignItems: 'center' },
  button: { minHeight: 50, borderRadius: 13, backgroundColor: '#e8e2f3', justifyContent: 'center', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 14 },
  main: { backgroundColor: '#465a9a' },
  buttonText: { fontWeight: '900', color: '#29345d', fontSize: 16, textAlign: 'center' },
  mainText: { color: 'white' },
  dim: { opacity: 0.6 },
});
