// The owner's one-question-at-a-time check: look, then press OK or "直し". Built for a phone.
import { useEffect, useRef, useState } from 'react';
import type { BankQuestion } from '../domain/questionBank';
import type { WorldStage } from '../domain/worldCatalog';
import { ReviewQuestionPreview } from '../FullAdventure';
import QuestionAllAtOnce from './QuestionAllAtOnce.web';
import { useStripBottom } from './useStripBottom.web';
import DeviceChoices, { DEVICE_NAMES, type Device, type DeviceResult, type DeviceStates } from './DeviceChoices.web';

type AdminApi = <T>(path: string, body?: unknown, signal?: AbortSignal) => Promise<T>;
type Next = { id: string; stageId: string; review: string; screen: string; sameKind: number; spot: boolean; done: Record<Device, boolean>; state: DeviceStates };
type State = { next: Next | null; remaining: Record<Device, number>; completed?: boolean; state?: DeviceStates; kinds: number; held: number; waiting: number; approved: number };
const REASONS = ['見にくい', 'おかしい', 'むずかしい', 'その他'];
const button = { border: '1px solid #8495b3', borderRadius: 10, background: '#f4f7fc', color: '#172846', minHeight: 48, padding: '8px 12px', cursor: 'pointer', fontSize: 16 };

export default function OwnerCheck({ api, find, record, onClose }: {
  api: AdminApi;
  find: (stageId: string, id: string) => Promise<{ stage: WorldStage; question: BankQuestion } | undefined>;
  record: (stage: WorldStage, question: BankQuestion, result: DeviceResult,
    saved: { completed?: boolean; state: DeviceStates }, note: string) => Promise<void>;
  onClose: () => void;
}) {
  const [state, setState] = useState<State>();
  const [shown, setShown] = useState<{ stage: WorldStage; question: BankQuestion }>();
  const [fixing, setFixing] = useState<Device>();
  // Where the owner is looking now: what is still open there is shown first.
  const [here] = useState<Device>(() => window.innerWidth < 640 ? 'phone' : 'pc');
  const [note, setNote] = useState('');
  const [whole, setWhole] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('読み込んでいます…');
  const since = useRef(Date.now());
  const stripBottom = useStripBottom();

  async function show(value: State) {
    setState(value); setShown(undefined); setFixing(undefined); setNote(''); setWhole(false);
    if (!value.next) { setNotice('いま確認する問題はありません。'); return; }
    const found = await find(value.next.stageId, value.next.id);
    setShown(found); since.current = Date.now();
    setNotice(found ? '' : '問題を読み込めませんでした。開き直してください。');
  }
  const load = () => api<State>('owner-check?device=' + here).then(show).catch((problem: Error) => setNotice(problem.message));
  useEffect(() => { void load(); }, []);

  // The question stays until 次の問題へ, so a wrong press can be taken back.
  async function decide(device: Device, result: DeviceResult, reason?: string) {
    if (!state?.next || !shown) return;
    setBusy(true); setNotice('');
    try {
      const value = await api<State>('owner-check', { id: state.next.id, device, on: here, result, review: state.next.review,
        screen: state.next.screen, seconds: Math.round((Date.now() - since.current) / 1000) });
      // The question maker reads the ordinary check records.
      await record(shown.stage, shown.question, result, { completed: value.completed, state: value.state! },
        result === 'fix' ? '[本人検証・' + DEVICE_NAMES[device] + '：' + reason + '] ' + note.trim() : '');
      setState({ ...state, remaining: value.remaining, kinds: value.kinds, held: value.held, waiting: value.waiting, approved: value.approved,
        next: { ...state.next, state: value.state! } });
      setFixing(undefined); setNote('');
    } catch (problem) {
      setNotice((problem as Error).message);
    } finally { setBusy(false); }
  }

  return <section style={{ position: 'fixed', top: stripBottom, right: 0, bottom: 0, left: 0, zIndex: 1000, display: 'flex', flexDirection: 'column', background: '#fff', color: '#172846' }}>
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: 6, borderBottom: '1px solid #cbd5e1' }}>
      <button type="button" style={{ ...button, minHeight: 40, whiteSpace: 'nowrap', flexShrink: 0 }} onClick={onClose}>閉じる</button>
      <button type="button" style={{ ...button, minHeight: 40, fontSize: 13, whiteSpace: 'nowrap' }} aria-pressed={whole} onClick={() => setWhole(value => !value)}>{whole ? '出題画面' : 'ヒント・解説'}</button>
      <div style={{ marginLeft: 'auto', textAlign: 'right', fontSize: 13, minWidth: 0 }}>
        <strong>残り　スマホ {state?.remaining.phone ?? '…'}・PC {state?.remaining.pc ?? '…'}</strong>
        <small style={{ display: 'block', overflowWrap: 'anywhere' }}>{state?.next?.id}
          {state?.next ? '　' + (state.next.spot ? '抜き取りの確かめ' : '同じ種類 ' + state.next.sameKind + ' 問') : null}</small>
      </div>
    </div>
    <div style={{ flex: '1 1 0', minHeight: 0, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
      {shown && (whole ? <QuestionAllAtOnce key={shown.question.id} question={shown.question} gradeId={shown.stage.gradeId}/>
        : <ReviewQuestionPreview key={shown.question.id} stage={shown.stage} questions={[shown.question]}
          phone={window.innerWidth < 640} detailed onClose={onClose}
          {...(window.innerWidth < 640 ? { asPlayed: { index: 0, total: shown.stage.questions } } : {})}/>)}
    </div>
    <div style={{ borderTop: '3px solid #8495b3', background: '#f1f5f9', padding: 8, paddingBottom: 'max(8px, env(safe-area-inset-bottom))' }}>
      {notice && <p role="status" style={{ margin: '0 0 6px' }}>{notice}{state && !state.next ? `（承認 ${state.approved}問・直し待ち ${state.held}種類・AI内容検証・AI画面検証の合格待ち ${state.waiting}種類）` : ''}</p>}
      {shown && !fixing && state?.next && <div style={{ display: 'grid', gap: 6 }}>
        <DeviceChoices state={state.next.state} busy={busy}
          onPick={(device, result) => { if (result === 'fix') setFixing(device); else void decide(device, result); }}/>
        <button type="button" disabled={busy} style={{ ...button, minHeight: 40, background: '#cadbf9', fontWeight: 700 }} onClick={() => void load()}>次の問題へ</button>
      </div>}
      {shown && fixing && <>
        <p style={{ margin: '0 0 6px', fontWeight: 700 }}>{DEVICE_NAMES[fixing]}の直し</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>{REASONS.map(reason =>
          <button key={reason} type="button" disabled={busy} style={button} onClick={() => void decide(fixing, 'fix', reason)}>{reason}</button>)}</div>
        <input aria-label="ひとこと（書かなくてもよい）" placeholder="ひとこと（書かなくてもよい）。先に書いてから理由を押す" value={note} maxLength={500}
          onChange={event => setNote(event.target.value)} style={{ width: '100%', boxSizing: 'border-box', marginTop: 8, minHeight: 40, fontSize: 16 }}/>
        <button type="button" style={{ ...button, minHeight: 40, marginTop: 6 }} onClick={() => setFixing(undefined)}>戻る</button>
      </>}
    </div>
  </section>;
}
