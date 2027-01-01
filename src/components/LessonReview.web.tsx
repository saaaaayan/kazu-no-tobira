import { useEffect, useMemo, useRef, useState } from 'react';
import { stageLessonMarks, stageLessons } from '../domain/stageLessons';
import { lessonState, type LessonDevice, type LessonReview as Review, type LessonState } from '../domain/lessonReview';
import { lessonEnd } from '../domain/unitLessons';
import { rubyBase } from '../domain/ruby';

type AdminApi = <T>(path: string, body?: unknown, signal?: AbortSignal) => Promise<T>;
const devices: { id: LessonDevice; label: string; width: number; height: number }[] = [
  { id: 'phone', label: 'スマホ', width: 360, height: 620 }, { id: 'pc', label: 'PC', width: 1280, height: 720 },
];
const words: Record<LessonState, string> = { unchecked: '未確認', ok: 'OK', fix: '直し', changed: '直した（もう一度）' };
const colors: Record<LessonState, string> = { unchecked: '#e2e8f0', ok: '#c8ecd5', fix: '#ffd4cc', changed: '#ffe9b0' };
const chip = (state: LessonState) => ({ background: colors[state], color: '#172846', borderRadius: 6, padding: '2px 8px', whiteSpace: 'nowrap' as const, fontSize: 13 });
const panel = { background: '#fff', color: '#172846', border: '1px solid #cbd5e1', borderRadius: 12, padding: 14, margin: '12px 0' };
const btn = { border: '1px solid #8495b3', borderRadius: 8, background: '#f4f7fc', color: '#172846', minHeight: 42, padding: '8px 14px', cursor: 'pointer' };
const row = { display: 'flex', flexWrap: 'wrap' as const, gap: 8, alignItems: 'center' };

// The game's own screen at the size of the device, made smaller when the admin page is narrower.
function Screen({ lessonId, page, device, onPage }: { lessonId: string; page: number; device: LessonDevice; onPage: (page: number) => void }) {
  const { width, height, label } = devices.find(item => item.id === device)!;
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [room, setRoom] = useState(width);
  useEffect(() => {
    const measure = () => setRoom(box.current?.clientWidth || width);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [width]);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.kazuLessonId === lessonId) onPage(event.data.kazuLessonPage);
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [lessonId, onPage]);
  const scale = Math.min(1, room / width);
  return <div ref={box} style={{ width: '100%' }}>
    <div style={{ width: width * scale, height: height * scale, margin: '0 auto', overflow: 'hidden', border: '1px solid #475569' }}>
      <iframe ref={frame} title={label + 'の大きさの学習ページ'} src={window.location.pathname + '?kazuLesson=' + encodeURIComponent(lessonId) + '&page=' + page}
        style={{ width, height, border: 0, background: '#fff', transform: `scale(${scale})`, transformOrigin: '0 0' }}/>
    </div>
    <p style={{ textAlign: 'center', fontSize: 12, margin: '4px 0' }}>{label} {width}×{height}{scale < 1 ? `（${Math.round(scale * 100)}% に縮めて表示）` : ''}</p>
  </div>;
}

export default function LessonReview({ api }: { api: AdminApi }) {
  const lessons = useMemo(() => stageLessons(), []);
  const marks = useMemo(() => stageLessonMarks(), []);
  const [reviews, setReviews] = useState<Review[]>();
  const [openId, setOpenId] = useState<string>();
  const [device, setDevice] = useState<LessonDevice>('phone');
  // The page asked of the frame, and the page the frame says it shows.
  const [asked, setAsked] = useState({ page: 1, run: 0 });
  const [shown, setShown] = useState(1);
  const [note, setNote] = useState('');
  const [history, setHistory] = useState<Review[]>([]);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [epoch, setEpoch] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setNotice('');
    void api<{ rows: Review[] }>('lesson-reviews', undefined, c.signal).then(({ rows }) => { if (!c.signal.aborted) setReviews(rows); })
      .catch(() => { if (!c.signal.aborted) setNotice('記録を読み込めませんでした。「読み直す」を押してください。'); });
    return () => c.abort();
  }, [api, epoch]);
  useEffect(() => {
    setHistory([]);
    if (!openId) return;
    const c = new AbortController();
    void api<{ rows: Review[] }>('lesson-reviews?id=' + encodeURIComponent(openId), undefined, c.signal)
      .then(({ rows }) => { if (!c.signal.aborted) setHistory(rows); }).catch(() => {});
    return () => c.abort();
  }, [api, openId, epoch]);

  const latest = (id: string, which: LessonDevice) => reviews?.find(item => item.lessonId === id && item.device === which);
  const state = (id: string, which: LessonDevice) => lessonState(latest(id, which), marks[id]);
  const open = (id: string | undefined) => { setOpenId(id); setAsked(value => ({ page: 1, run: value.run + 1 })); setShown(1); setNote(''); setNotice(''); };
  const goto = (page: number) => { setAsked(value => ({ page, run: value.run + 1 })); setShown(page); };

  async function press(result: Review['result']) {
    const lessonId = openId!;
    setBusy(true); setNotice('');
    try {
      const { row: saved } = await api<{ row: Review }>('lesson-review', { lessonId, mark: marks[lessonId], device, result, page: shown, note: result === 'none' ? '' : note });
      setReviews(list => [saved, ...(list ?? []).filter(item => item.lessonId !== saved.lessonId || item.device !== saved.device)]);
      setHistory(list => [saved, ...list]);
      setNote('');
      setNotice(`${devices.find(item => item.id === device)!.label}：${result === 'ok' ? 'OK' : result === 'fix' ? '直し' : '取り消し'} を記録しました。`);
    } catch (problem) {
      setNotice(String(problem instanceof Error ? problem.message : problem));
    } finally { setBusy(false); }
  }

  if (!lessons.length) return <section style={panel}><p>この環境には、学習ページがありません。</p></section>;
  const index = lessons.findIndex(item => item.id === openId);
  const lesson = lessons[index];
  const title = (at: number) => `ステージ${at + 1}　${rubyBase(lessons[at].title)}`;
  if (!lesson) return <section style={panel}>
    <div style={{ ...row, justifyContent: 'space-between' }}><h2 style={{ margin: 0 }}>がくしゅう（小1　{lessons.length}ステージ）</h2>
      <button type="button" style={btn} onClick={() => setEpoch(value => value + 1)}>読み直す</button></div>
    {notice && <p role="alert">{notice}</p>}
    {!reviews && !notice && <p>読み込み中…</p>}
    {reviews && <>
      <p>{devices.map(item => `${item.label}：` + (Object.keys(words) as LessonState[]).map(key => `${words[key]} ${lessons.filter(entry => state(entry.id, item.id) === key).length}`).join('、')).join('　／　')}</p>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{lessons.map((item, at) =>
        <li key={item.id} style={{ ...row, justifyContent: 'space-between', borderTop: '1px solid #e2e8f0', padding: '8px 0' }}>
          <button type="button" style={{ ...btn, flex: '1 1 220px', textAlign: 'left' }} onClick={() => open(item.id)}>{title(at)}</button>
          <span style={row}>{devices.map(which => <span key={which.id} style={chip(state(item.id, which.id))}>{which.label} {words[state(item.id, which.id)]}</span>)}</span>
          {devices.map(which => state(item.id, which.id) === 'fix' && <p key={which.id} style={{ flexBasis: '100%', margin: 0, fontSize: 13 }}>
            {which.label}の要望（{latest(item.id, which.id)!.page}ページ）：{latest(item.id, which.id)!.note || '（文章なし）'}</p>)}
        </li>)}</ul>
    </>}
  </section>;
  const pages = lessonEnd(lesson) + 1;
  return <section style={panel}>
    <div style={row}>
      <button type="button" style={btn} onClick={() => open(undefined)}>‹ 一覧へ</button>
      <button type="button" style={btn} disabled={index === 0} onClick={() => open(lessons[index - 1].id)}>前のステージ</button>
      <button type="button" style={btn} disabled={index === lessons.length - 1} onClick={() => open(lessons[index + 1].id)}>次のステージ</button>
    </div>
    <h2 style={{ margin: '10px 0' }}>{title(index)}</h2>
    <div style={row} role="group" aria-label="画面の大きさ">{devices.map(item => <button key={item.id} type="button" aria-pressed={device === item.id}
      style={{ ...btn, background: device === item.id ? '#cadbf9' : '#f4f7fc' }} onClick={() => { setDevice(item.id); goto(shown); setNotice(''); }}>
      {item.label}で見る　<span style={chip(state(lesson.id, item.id))}>{words[state(lesson.id, item.id)]}</span></button>)}</div>
    <div style={{ ...row, margin: '10px 0' }}>
      <button type="button" style={btn} disabled={shown <= 1} onClick={() => goto(shown - 1)}>前のページ</button>
      <label>ページ <select value={shown} style={{ minHeight: 42 }} onChange={event => goto(Number(event.target.value))}>
        {Array.from({ length: pages }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select> / {pages}</label>
      <button type="button" style={btn} disabled={shown >= pages} onClick={() => goto(shown + 1)}>次のページ</button>
    </div>
    <Screen key={lesson.id + device + asked.run} lessonId={lesson.id} page={asked.page} device={device} onPage={setShown}/>
    <label style={{ display: 'grid', gap: 4, marginTop: 10 }}>要望（直してほしいこと。{shown}ページとして記録します）
      <textarea value={note} maxLength={1000} rows={3} style={{ width: '100%', boxSizing: 'border-box', fontSize: 16 }} onChange={event => setNote(event.target.value)}/></label>
    <div style={{ ...row, marginTop: 8 }}>
      <button type="button" style={{ ...btn, background: '#c8ecd5' }} disabled={busy} onClick={() => void press('ok')}>OK</button>
      <button type="button" style={{ ...btn, background: '#ffd4cc' }} disabled={busy} onClick={() => void press('fix')}>直し</button>
      <button type="button" style={btn} disabled={busy || state(lesson.id, device) === 'unchecked'} onClick={() => void press('none')}>取り消す</button>
      <span>いま見ている大きさ（{devices.find(item => item.id === device)!.label}）の記録になります。</span>
    </div>
    <p role="status">{notice}</p>
    {history.length > 0 && <><h3 style={{ marginBottom: 4 }}>このステージの記録（新しい順）</h3>
      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7, overflowWrap: 'anywhere' }}>{history.map((item, at) =>
        <li key={at}>{item.at}　{item.device === 'pc' ? 'PC' : 'スマホ'}　{item.result === 'ok' ? 'OK' : item.result === 'fix' ? '直し' : '取り消し'}
          {item.result === 'none' ? '' : `　${item.page}ページ`}{item.note ? '：' + item.note : ''}{item.mark === marks[lesson.id] ? '' : '（直す前の内容）'}</li>)}</ul></>}
  </section>;
}
