import { useEffect, useState } from 'react';
import AdminFold from './AdminFold.web';
import { browserNumber } from '../domain/ownerDevice';

type Kind = 'phone' | 'pc' | null;
type Device = { id: string; number: string; name: string | null; on: boolean; kind: Kind; browser: string | null; registeredAt: string; lastUsedAt: string | null };
type View = { devices: Device[] };
const day = (value: string | null) => value ? new Date(value).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const button = { minHeight: 44, padding: '8px 14px', borderRadius: 8, border: '1px solid #334155', background: '#fff', color: '#172846', cursor: 'pointer' };
const row = { display: 'flex', flexWrap: 'wrap' as const, gap: 8, alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderTop: '1px solid #e2e8f0' };
const kindName = (kind: Kind) => kind === 'phone' ? 'スマホ' : kind === 'pc' ? 'PC' : '画面の種類は不明';
export type CheckPlayer = { player_id: string | null; email: string; nickname: string | null; question_check?: boolean; deleted_at?: string | null };
// Long lists scroll inside their own box, like the table of users.
const scroll = { overflow: 'auto', maxHeight: '60vh' };

// Signed-in players, whether they have played or not. Only the names needed to tell who is who.
function PlayerChoices({ players, saving, notice, onToggle }: Props) {
  const [query, setQuery] = useState('');
  // A user booked for removal cannot be chosen.
  const all = (players ?? []).filter(player => player.player_id && !player.deleted_at);
  const word = query.trim().toLowerCase();
  const found = all.filter(player => !word || (player.nickname ?? '').toLowerCase().includes(word) || player.email.toLowerCase().includes(word));
  // Those switched on come first.
  const on = found.filter(player => player.question_check);
  const shown = [...on, ...found.filter(player => !player.question_check)];
  const count = all.filter(player => player.question_check).length;
  return <>
    <h3>ログインしている利用者（プレイヤー）{players ? '　オン ' + count + '人' : ''}</h3>
    <p style={{ fontSize: 13 }}>オンにしたプレイヤーがログインして遊び、答えた問題は、本人の確認「OK（遊び）」になります。問題の確認に使うプレイヤーだけをオンにしてください。オンにする前の遊びは数えません。</p>
    {notice && <p role="alert">{notice}</p>}
    {!players && !notice && <p>読み込み中…</p>}
    {all.length > 5 && <input type="search" value={query} onChange={event => setQuery(event.target.value)}
      placeholder="ニックネームかアカウントで絞り込み" aria-label="利用者を絞り込む" style={{ minHeight: 44, padding: '8px 10px', width: '100%', maxWidth: 360, boxSizing: 'border-box' }}/>}
    <div style={scroll}>{shown.map(player => <div key={player.player_id} style={row}>
      <span><strong>{player.question_check ? '● オン' : '○ オフ'}　{player.nickname}</strong>
        <small style={{ display: 'block', opacity: 0.8 }}>アカウント {player.email}</small></span>
      <button type="button" style={button} disabled={saving} aria-pressed={!!player.question_check}
        onClick={() => onToggle(player, !player.question_check)}>{player.question_check ? 'オフにする' : 'オンにする'}</button></div>)}</div>
    {players && !found.length && <p>{word ? '当てはまる利用者がいません。' : '登録したプレイヤーはまだいません。'}</p>}
  </>;
}

type Props = { players?: CheckPlayer[]; saving: boolean; notice: string; onToggle: (player: CheckPlayer, wanted: boolean) => void };

// The players and browsers whose play counts as the owner's check.
export default function OwnerDevicePanel({ api, ...players }: Props & { api: <T>(path: string, body?: unknown) => Promise<T> }) {
  const [view, setView] = useState<View>();
  const [here, setHere] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  async function ask(body: Record<string, unknown>) {
    setBusy(true); setProblem('');
    try { setView(await api<View>('owner-device', body)); return true; }
    catch (error) { setProblem((error as Error).message); return false; }
    finally { setBusy(false); }
  }
  useEffect(() => { void ask({ action: 'list' }); void browserNumber(window.localStorage).then(setHere); }, [api]);
  const [number, setNumber] = useState('');
  async function switchOn() {
    if (await ask({ action: 'number', number })) setNumber('');
  }
  function switchOff(device: Device) {
    if (!window.confirm('番号 ' + device.number + ' の端末の「問題検証担当」を切りますか？')) return;
    // A lost or lent browser may have been played by somebody else.
    const forget = window.confirm('この端末で付いた「OK（遊び）」も取り消しますか？\n自分の端末を使わなくなるだけなら「キャンセル」（残します）。ほかの人が使ったかもしれないなら「OK」（取り消します）。');
    void ask({ action: 'set', device: device.id, on: false, forget });
  }
  const mine = (number: string) => number === here ? '　このブラウザ' : '';
  const on = view?.devices.filter(device => device.on) ?? [];
  const playersOn = players.players?.filter(player => player.player_id && !player.deleted_at && player.question_check).length;
  return <AdminFold id="checkers" title="問題検証担当" label="問題検証担当" style={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: 12, padding: 18, margin: '14px 0', color: '#172846' }}
    summary={playersOn === undefined || !view ? undefined : '利用者 オン' + playersOn + '人・端末 オン' + on.length + '台'}>
    <PlayerChoices {...players}/>
    <h3>ゲストの端末（ログインしないで遊ぶとき）</h3>
    <p style={{ fontSize: 13 }}>遊ぶブラウザで、ログインせずにゲームの「せってい」を開き、「たんまつの ばんごう」の「コピー」を押して、下の欄に貼り付けます。オンにした端末で、ログインせずに遊んで答えた問題は、本人の確認「OK（遊び）」になります。オンにする前の遊びは数えません。PCで遊ぶとPC、スマホで遊ぶとスマホがOKになります（タブレットはPC）。違うときは「〜として数える」で直せます。</p>
    <form onSubmit={event => { event.preventDefault(); void switchOn(); }} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      <input value={number} onChange={event => setNumber(event.target.value)} aria-label="たんまつの ばんごう" placeholder="たんまつの ばんごう（6文字）" autoComplete="off"
        style={{ minHeight: 44, padding: '8px 10px', width: 260, maxWidth: '100%', boxSizing: 'border-box' }}/>
      <button type="submit" style={button} disabled={busy || !number.trim()}>オンにする</button>
      <button type="button" style={button} disabled={busy} onClick={() => void ask({ action: 'list' })}>更新</button>
    </form>
    {problem && <p role="alert">{problem}</p>}
    <h4>オンの端末（{on.length}台）</h4>
    <div style={scroll}>
    {on.map(device => <div key={device.id} style={row}>
      <span><strong>{device.number}</strong>　{device.kind ? kindName(device.kind) + '・' + (device.browser ?? '—') : '種類は、遊ぶと出ます'}{mine(device.number)}
        <small style={{ display: 'block', color: '#526382' }}>最後に使った日 {day(device.lastUsedAt)}・オンにした日 {day(device.registeredAt)}</small></span>
      <button type="button" style={button} disabled={busy} onClick={() => void ask({ action: 'kind', device: device.id, kind: device.kind === 'phone' ? 'pc' : 'phone' })}>{device.kind === 'phone' ? 'PCとして数える' : 'スマホとして数える'}</button>
      <button type="button" style={button} disabled={busy} onClick={() => switchOff(device)}>オフにする</button></div>)}
    </div>
    {view && !on.length && <p>オンの端末はありません。</p>}
  </AdminFold>;
}
