import { ruby } from './Ruby';
import { useEffect, useRef, useState } from 'react';
import type { BankQuestion } from '../domain/questionBank';
import type { WorldStage } from '../domain/worldCatalog';
import { bundles, isApproved, pickSample, reviewLabels, reviewStatus, type Approval, type ReviewFile, type ReviewStatus } from '../domain/approvals';
import { ReviewQuestionPreview } from '../FullAdventure';

type AdminApi = <T>(path: string, body?: unknown, signal?: AbortSignal) => Promise<T>;
type Versions = BankQuestion & { reviewVersion?: string; screenVersion?: string };
type Target = { id: string; stageId: string; figure: boolean; review: string; screen: string; status: ReviewStatus; stage: WorldStage; question: Versions };
type Run = { trial: boolean; label: string; targets: Target[]; left: { id: string; reason: string }[]; sample: Target[] };
const panel = { background: '#fff', color: '#172846', border: '1px solid #cbd5e1', borderRadius: 12, padding: 14, margin: '12px 0' };
const button = { border: '1px solid #8495b3', borderRadius: 8, background: '#f4f7fc', color: '#172846', minHeight: 42, padding: '8px 14px', cursor: 'pointer' };
const primary = { ...button, background: '#cadbf9', fontWeight: 700 };
const IDLE = 120_000;
const minutes = (seconds: number) => `${Math.floor(seconds / 60)}分${seconds % 60}秒`;
const emptyReviews: ReviewFile = { schema: 1, reviews: [], responses: [] };

export default function BatchApproval({ api, gradeId, roads, load, stageName, saveCheck, onPlaying, reviewsUrl, onClose }: {
  api: AdminApi; gradeId: string; roads: { label: string; stages: WorldStage[]; perStage: number }[];
  load: (stage: WorldStage) => Promise<BankQuestion[]>; stageName: (stage: WorldStage) => string;
  saveCheck: (stage: WorldStage, question: BankQuestion, result: 'ok' | 'fix', comment: string) => Promise<void>;
  onPlaying: (playing: boolean) => void; reviewsUrl: URL; onClose: () => void;
}) {
  const [road, setRoad] = useState(0);
  const [at, setAt] = useState(0);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [ready, setReady] = useState<boolean>();
  const [reviews, setReviews] = useState<ReviewFile>(emptyReviews);
  const [targets, setTargets] = useState<Target[]>();
  const [run, setRun] = useState<Run>();
  const [results, setResults] = useState<Record<string, 'ok' | 'fix'>>({});
  const [excluded, setExcluded] = useState<Record<string, boolean>>({});
  const [playing, setPlaying] = useState<number>();
  const [comment, setComment] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const spent = useRef(0), lastInput = useRef(Date.now()), approvalId = useRef('');

  const selected = roads[road] ?? roads[0];
  const sets = selected ? bundles(selected.stages, () => selected.perStage) : [];
  const set = sets[at] ?? [];
  const setLabel = (list: WorldStage[]) => !list.length ? '' : selected.label + ' ' + stageName(list[0]).split(' ')[0] + '〜' + stageName(list[list.length - 1]).split(' ')[0];

  useEffect(() => onPlaying(playing !== undefined), [playing !== undefined]);
  useEffect(() => {
    void api<Approval[]>('approvals').then(rows => { setApprovals(rows); setReady(true); }).catch(() => setReady(false));
    void fetch(reviewsUrl, { cache: 'no-cache' }).then(response => response.ok ? response.json() : emptyReviews)
      .then((file: ReviewFile) => setReviews(file)).catch(() => setReviews(emptyReviews));
  }, [api]);
  useEffect(() => { setAt(0); }, [road, gradeId]);
  // Read the chosen bundle. Only draft questions carry the two version marks.
  useEffect(() => {
    let live = true;
    setTargets(undefined);
    void Promise.all(set.map(async stage => ({ stage, list: await load(stage).catch(() => [] as BankQuestion[]) }))).then(parts => {
      if (!live) return;
      setTargets(parts.flatMap(({ stage, list }) => (list as Versions[]).filter(question => question.reviewVersion && question.screenVersion)
        .map(question => ({ id: question.id, stageId: stage.id, stage, question, figure: Boolean(question.diagram),
          review: question.reviewVersion!, screen: question.screenVersion!,
          status: reviewStatus(question.id, question.reviewVersion!, reviews) }))));
    });
    return () => { live = false; };
  }, [road, at, gradeId, reviews, roads.length]);

  const done = Boolean(run && run.sample.every(item => results[item.id]));

  // Working time: counted while the page is shown and something was touched in the last two minutes.
  useEffect(() => {
    if (!run || done) return;
    const touched = () => { lastInput.current = Date.now(); };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'pointermove'];
    events.forEach(name => window.addEventListener(name, touched, true));
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || Date.now() - lastInput.current > IDLE) return;
      spent.current += 1; setSeconds(spent.current);
    }, 1000);
    return () => { window.clearInterval(timer); events.forEach(name => window.removeEventListener(name, touched, true)); };
  }, [run, done]);

  const waiting = (targets ?? []).filter(item => !isApproved(item, approvals));
  const passed = waiting.filter(item => item.status === 'passed');

  function start(trial: boolean) {
    const list = trial ? waiting.filter(item => item.status !== 'dropped') : passed;
    const left = waiting.filter(item => !list.includes(item)).map(item => ({ id: item.id, reason: item.status }));
    spent.current = 0; lastInput.current = Date.now(); approvalId.current = window.crypto.randomUUID();
    setSeconds(0); setResults({}); setExcluded({}); setNotice(''); setComment('');
    setRun({ trial, label: setLabel(set), targets: list, left, sample: pickSample(list) });
    setPlaying(0);
  }

  async function judge(result: 'ok' | 'fix') {
    if (!run || playing === undefined || busy) return;
    const item = run.sample[playing];
    if (result === 'fix' && !comment.trim()) { setNotice('要修正のときは、直してほしいことを書いてください。'); return; }
    setBusy(true); setNotice('');
    try {
      await saveCheck(item.stage, item.question, result, comment);
      setResults(current => ({ ...current, [item.id]: result }));
      setComment('');
      const next = { ...results, [item.id]: result };
      const following = run.sample.findIndex(value => !next[value.id]);
      setPlaying(following < 0 ? undefined : following);
      if (following < 0 && run.trial) await record(run, next, {});
    } catch (problem) { setNotice((problem as Error).message); } finally { setBusy(false); }
  }

  const restOf = (current: Run, marks: Record<string, 'ok' | 'fix'>, left: Record<string, boolean>) =>
    current.targets.filter(item => !left[item.id] && marks[item.id] !== 'fix');
  const rest = run ? restOf(run, results, excluded) : [];

  async function approve() {
    if (!run || !done || !rest.length) return;
    setBusy(true); setNotice('');
    try { await record(run, results, excluded); }
    catch (problem) { setNotice((problem as Error).message); } finally { setBusy(false); }
  }

  async function record(run: Run, results: Record<string, 'ok' | 'fix'>, excluded: Record<string, boolean>) {
      const rest = restOf(run, results, excluded);
      const saved = await api<Approval>('approvals', {
        id: approvalId.current, trial: run.trial, gradeId, label: run.label, seconds: spent.current,
        items: rest.map(({ id, review, screen }) => ({ id, review, screen })),
        excluded: [...run.left, ...run.targets.filter(item => !rest.includes(item))
          .map(item => ({ id: item.id, reason: results[item.id] === 'fix' ? 'fix' : 'owner' }))],
        sample: run.sample.map(item => ({ id: item.id, result: results[item.id] })),
      } satisfies Approval);
      setApprovals(current => [saved, ...current]);
      setRun(undefined);
      setNotice(run.trial ? `抜き取り${run.sample.length}問の確認にかかった時間：${minutes(saved.seconds)}。試しとして記録しました（承認ではありません）。`
        : `承認を記録しました：${saved.items.length}問、${minutes(saved.seconds)}。`);
  }

  if (run && playing !== undefined) {
    const item = run.sample[playing];
    const wide = window.innerWidth >= 900;
    return <section style={{ position: 'fixed', top: document.getElementById('kazu-staging-banner')?.offsetHeight ?? 0, right: 0, bottom: 0, left: 0, zIndex: 1000, display: 'flex', flexDirection: wide ? 'row' : 'column', background: '#fff' }}>
      <div style={{ flex: '1 1 0', minHeight: 0, minWidth: 0, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
        <ReviewQuestionPreview key={item.id} stage={item.stage} questions={[item.question]} phone={window.innerWidth < 640} detailed onClose={() => comment.trim() ? setNotice('コメントがあります。要修正 か OK を押してください。') : void judge('ok')}
          onDone={() => comment.trim() ? setNotice('コメントがあります。要修正 か OK を押してください。') : void judge('ok')}/>
      </div>
      <div style={{ flex: wide ? '0 0 320px' : '0 0 auto', maxHeight: wide ? undefined : '45%', overflowY: 'auto', [wide ? 'borderLeft' : 'borderTop']: '3px solid #8495b3', background: '#f1f5f9', color: '#172846', padding: 8, fontSize: 13, boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <strong>抜き取り {playing + 1} / {run.sample.length}</strong><span>{run.trial ? '時間を測る試し' : '正式な承認'}・{minutes(seconds)}</span>
          <small>{item.id}</small><span>正しい答え：{ruby(String(item.question.answer))}</span><span>{reviewLabels[item.status]}</span>
        </div>
        <p style={{ margin: '8px 0 0', fontWeight: 700, fontSize: 14 }}>下の OK、解いた後の「つぎの もんだいへ」、「審査に戻る」のどれでも、OK にして次の問題へ進みます。直したいときだけ、書いてから 要修正 を押します。</p>
        <textarea aria-label="直してほしいこと" placeholder="要修正のときは、直してほしいことを書く" value={comment} maxLength={2000} rows={wide ? 5 : 2}
          onChange={event => setComment(event.target.value)} style={{ width: '100%', font: 'inherit', boxSizing: 'border-box', margin: '8px 0' }}/>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" style={{ ...button, background: '#c8ecd5', fontWeight: 700, minWidth: 90 }} disabled={busy} onClick={() => void judge('ok')}>OK</button>
          <button type="button" style={{ ...button, background: '#ffd4cc', minWidth: 90 }} disabled={busy} onClick={() => void judge('fix')}>要修正</button>
          <button type="button" style={button} onClick={() => setPlaying(undefined)}>一覧へ</button>
        </div>
        <p role="status" style={{ color: '#8a3a2f', margin: '8px 0 0' }}>{notice}</p>
      </div>
    </section>;
  }

  if (run) return <section>
    <div style={panel}>
      <h2 style={{ marginTop: 0 }}>{run.trial ? '時間を測る試し' : 'まとめて承認'}：{run.label}</h2>
      <p>対象 {run.targets.length}問。抜き取り {run.sample.filter(item => results[item.id]).length} / {run.sample.length}問を確認。対象外 {run.left.length}問。かかった時間 {minutes(seconds)}{done ? '（抜き取りを終えて計測終了）' : ''}。</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button type="button" style={primary} disabled={busy || !done || !rest.length || !ready} onClick={() => void approve()}>
          {run.trial ? `残り${rest.length}問で試しを終える` : `残り${rest.length}問を承認する`}</button>
        {!done && <button type="button" style={button} onClick={() => setPlaying(Math.max(0, run.sample.findIndex(item => !results[item.id])))}>抜き取りの確認を続ける（{run.sample.findIndex(item => !results[item.id]) + 1}問目）</button>}
        <button type="button" style={button} onClick={() => { setRun(undefined); setNotice(''); }}>やめる</button>
      </div>
      {!done && <p>抜き取りをすべて確認すると押せます。</p>}
      <p role="status" style={{ color: '#8a3a2f' }}>{notice}</p>
    </div>
    <div className="kazu-plain" style={panel}>
      <p style={{ marginTop: 0 }}>外したい問題にチェックを入れてください。「要修正」にした問題は、はじめから外れます。</p>
      {run.targets.map(item => <label key={item.id} style={{ display: 'flex', gap: 10, padding: '6px 0', borderBottom: '1px solid #e2e8f0', alignItems: 'flex-start' }}>
        <input type="checkbox" aria-label={'除外 ' + item.id} checked={Boolean(excluded[item.id]) || results[item.id] === 'fix'} disabled={results[item.id] === 'fix'}
          onChange={event => setExcluded(current => ({ ...current, [item.id]: event.target.checked }))}/>
        <span style={{ whiteSpace: 'nowrap', fontSize: 12 }}>{results[item.id] === 'fix' ? '要修正' : results[item.id] === 'ok' ? '確認OK' : reviewLabels[item.status]}</span>
        <span><small style={{ display: 'block', color: '#526382' }}>{ruby(stageName(item.stage))}</small>{ruby(item.question.question)}
          <small style={{ display: 'block', color: '#526382' }}>答え：{ruby(String(item.question.answer))}</small></span>
      </label>)}
    </div>
  </section>;

  const count = (status: ReviewStatus) => waiting.filter(item => item.status === status).length;
  return <section>
    <div style={panel}>
      <h2 style={{ marginTop: 0 }}>まとめて承認</h2>
      {ready === false && <p role="alert">この環境のデータベースは準備前です。記録できません。</p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <label>道<br/><select value={road} onChange={event => setRoad(Number(event.target.value))}>
          {roads.map((item, index) => <option key={item.label} value={index}>{item.label}</option>)}</select></label>
        <label>束（約100問）<br/><select value={at} onChange={event => setAt(Number(event.target.value))}>
          {sets.map((list, index) => <option key={list[0].id} value={index}>{setLabel(list)}</option>)}</select></label>
      </div>
      <p>{targets === undefined ? '読み込み中' : `${targets.length}問（承認済み ${targets.length - waiting.length}、審査合格 ${count('passed')}、不合格 ${count('failed')}、未審査 ${count('unreviewed')}、使わない ${count('dropped')}）`}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button type="button" style={primary} disabled={!passed.length || !ready} onClick={() => start(false)}>正式な承認を始める（審査合格の{passed.length}問）</button>
        <button type="button" style={button} disabled={!waiting.length || !ready} onClick={() => start(true)}>時間を測る試しを始める</button>
        <button type="button" style={button} onClick={onClose}>問題の確認へ戻る</button>
      </div>
      {!passed.length && targets !== undefined && <p>3つのAIの審査がそろった問題がないので、正式な承認はできません。試しは承認の記録に数えません。</p>}
      <p role="status">{notice}</p>
    </div>
    <div style={panel}>
      <h3 style={{ marginTop: 0 }}>記録</h3>
      {approvals.map(item => <p key={item.id} style={{ margin: '4px 0' }}>
        {new Date(item.approvedAt!).toLocaleString('ja-JP')}　{item.trial ? '試し' : '承認'}　{item.label}　{item.items.length}問　{minutes(item.seconds)}</p>)}
      {!approvals.length && <p>まだありません。</p>}
      <button type="button" style={button} disabled={!approvals.length}
        onClick={() => void navigator.clipboard.writeText(JSON.stringify(approvals)).then(() => setNotice('記録をコピーしました。'))}>記録を書き出す（コピー）</button>
    </div>
  </section>;
}
