import { useEffect, useState } from 'react';
import { browserNumber } from '../domain/ownerDevice';
import { worldIslands } from '../domain/worldCatalog';

type Kind = 'phone' | 'pc' | null;
type Device = { id: string; number: string; name: string | null; on: boolean; kind: Kind; browser: string | null; registeredAt: string; lastUsedAt: string | null };
type Guest = { learner: string; number: string; kind: Kind; browser: string | null; lastPlayedAt: string; answered: number; stages: string[] };
type View = { devices: Device[]; guests: Guest[] };
const day = (value: string | null) => value ? new Date(value).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const button = { minHeight: 44, padding: '8px 14px', borderRadius: 8, border: '1px solid #334155', background: '#fff', color: '#172846', cursor: 'pointer' };
const row = { display: 'flex', flexWrap: 'wrap' as const, gap: 8, alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderTop: '1px solid #e2e8f0' };
const kindName = (kind: Kind) => kind === 'phone' ? 'スマホ' : kind === 'pc' ? 'PC' : '画面の種類は不明';
// A bank name such as toc.e1.n01 as the map calls it.
const stageName = (id: string) => {
  const [, gradeId, road, number] = /^toc\.(\w+)\.([nts])(\d\d)$/.exec(id) ?? [];
  const order = Number(number) + (road === 'n' ? -1 : road === 't' ? 49 : 69);
  const stage = worldIslands.find(item => item.id === gradeId)?.stages[order];
  return stage ? stage.title : id.replace(/^toc\./, '');
};

// The owner's own browsers, chosen from those that played: what is answered there counts as checked.
export default function OwnerDevicePanel({ api }: { api: <T>(path: string, body?: unknown) => Promise<T> }) {
  const [view, setView] = useState<View>();
  const [here, setHere] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  async function ask(body: Record<string, unknown>) {
    setBusy(true); setProblem('');
    try { setView(await api<View>('owner-device', body)); }
    catch (error) { setProblem((error as Error).message); }
    finally { setBusy(false); }
  }
  useEffect(() => { void ask({ action: 'list' }); void browserNumber(window.localStorage).then(setHere); }, [api]);
  // Another browser than this one is chosen by typing its number, read on that device: a press on
  // the wrong row would count a child's play as the owner's check.
  function switchOn(target: { learner?: string; device?: string; number: string }) {
    if (target.number === here) {
      if (!window.confirm('このブラウザ（番号 ' + target.number + '）を「問題検証担当」にしますか？')) return;
    } else {
      const typed = window.prompt('自分の端末のゲームで「せってい」を開き、「たんまつの ばんごう」を入れてください。');
      if (typed === null) return;
      if (typed.trim().toUpperCase() !== target.number) { setProblem('番号が合わないため、オンにしていません。'); return; }
    }
    void ask({ action: 'set', learner: target.learner, device: target.device, on: true });
  }
  function switchOff(device: Device) {
    if (!window.confirm('番号 ' + device.number + ' の端末の「問題検証担当」を切りますか？')) return;
    // A lost or lent browser may have been played by somebody else.
    const forget = window.confirm('この端末で付いた「OK（遊び）」も取り消しますか？\n自分の端末を使わなくなるだけなら「キャンセル」（残します）。ほかの人が使ったかもしれないなら「OK」（取り消します）。');
    void ask({ action: 'set', device: device.id, on: false, forget });
  }
  const mine = (number: string) => number === here ? '　このブラウザ' : '';
  return <section style={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: 12, padding: 18, margin: '14px 0', color: '#172846' }} aria-label="問題検証担当の端末">
    <h2 style={{ marginTop: 0 }}>問題検証担当の端末（ゲスト）</h2>
    <p style={{ fontSize: 13 }}>オンにした端末で、ログインせずに遊んで答えた問題は、本人の確認「OK（遊び）」になります。番号は、ゲームの「せってい」に出る「たんまつの ばんごう」と同じです。1問答えると、ここに出ます。オンにする前の遊びは数えません。遊んだ端末の一覧は7日分です。PCで遊ぶとPC、スマホで遊ぶとスマホがOKになります（タブレットはPC）。違うときは「〜として数える」で直せます。</p>
    <button type="button" style={button} disabled={busy} onClick={() => void ask({ action: 'list' })}>更新</button>
    {problem && <p role="alert">{problem}</p>}
    {view?.devices.map(device => <div key={device.id} style={row}>
      <span><strong>{device.number}</strong>　{kindName(device.kind)}・{device.browser ?? '—'}　{device.on ? 'オン' : 'オフ'}{mine(device.number)}
        <small style={{ display: 'block', color: '#526382' }}>最後に使った日 {day(device.lastUsedAt)}・オンにした日 {day(device.registeredAt)}</small></span>
      <button type="button" style={button} disabled={busy} onClick={() => void ask({ action: 'kind', device: device.id, kind: device.kind === 'phone' ? 'pc' : 'phone' })}>{device.kind === 'phone' ? 'PCとして数える' : 'スマホとして数える'}</button>
      <button type="button" style={button} disabled={busy} onClick={() => device.on ? switchOff(device) : switchOn({ device: device.id, number: device.number })}>{device.on ? 'オフにする' : 'オンにする'}</button></div>)}
    {view && <h3>最近遊んだ端末（{view.guests.length}件）</h3>}
    {view?.guests.map(guest => <div key={guest.learner} style={row}>
      <span><strong>{guest.number}</strong>　{kindName(guest.kind)}・{guest.browser ?? '—'}{mine(guest.number)}
        <small style={{ display: 'block', color: '#526382' }}>最後に遊んだ時刻 {day(guest.lastPlayedAt)}・答えた問題 {guest.answered}問・{guest.stages.map(stageName).join('、')}</small></span>
      <button type="button" style={button} disabled={busy} onClick={() => switchOn({ learner: guest.learner, number: guest.number })}>オンにする</button></div>)}
    {view && !view.devices.length && !view.guests.length && <p>まだ遊んだ端末がありません。</p>}
  </section>;
}
