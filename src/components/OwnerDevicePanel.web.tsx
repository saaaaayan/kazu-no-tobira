import { useEffect, useState } from 'react';
import AdminFold from './AdminFold.web';
import { browserNumber, keyOfThisBrowser, ownerKeyStorage } from '../domain/ownerDevice';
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
  // Another browser than this one is chosen by typing its number, read on that device: a press on
  // the wrong row would count a child's play as the owner's check.
  function switchOn(target: { learner?: string; device?: string; number: string }) {
    if (target.number === here) {
      if (!window.confirm('このブラウザ（番号 ' + target.number + '）を「問題検証担当」にしますか？')) return;
    } else {
      const typed = window.prompt('その端末のゲームで、ログインせずに「せってい」を開くと、下の方（「保護者の方へ」のすぐ上）に「この たんまつの ばんごう」が出ます。その番号を入れてください。\n番号が出ないときは、画面を読み込み直してから開いてください。ログインして遊ぶ人は、番号ではなく上の利用者の一覧で選びます。');
      if (typed === null) return;
      if (typed.trim().toUpperCase() !== target.number) { setProblem('番号が合わないため、オンにしていません。'); return; }
    }
    void ask({ action: 'set', learner: target.learner, device: target.device, on: true });
  }
  async function switchOnHere() {
    if (!window.confirm('このブラウザを「問題検証担当」にしますか？このブラウザで、ログインせずに遊んだ問題が本人の確認になります。')) return;
    let key: string;
    const refused = 'このブラウザは記録を残せないため、オンにできません。';
    try { key = keyOfThisBrowser(window.localStorage); } catch { setProblem(refused); return; }
    if (!await ask({ action: 'here', key, agent: window.navigator.userAgent })) return;
    // Kept only once the server has it, so that a failure leaves no number that is not listed.
    try { window.localStorage.setItem(ownerKeyStorage, key); setHere(await browserNumber(window.localStorage)); }
    catch { setProblem(refused); }
  }
  function switchOff(device: Device) {
    if (!window.confirm('番号 ' + device.number + ' の端末の「問題検証担当」を切りますか？')) return;
    // A lost or lent browser may have been played by somebody else.
    const forget = window.confirm('この端末で付いた「OK（遊び）」も取り消しますか？\n自分の端末を使わなくなるだけなら「キャンセル」（残します）。ほかの人が使ったかもしれないなら「OK」（取り消します）。');
    void ask({ action: 'set', device: device.id, on: false, forget });
  }
  const mine = (number: string) => number === here ? '　このブラウザ' : '';
  const playersOn = players.players?.filter(player => player.player_id && !player.deleted_at && player.question_check).length;
  return <AdminFold id="checkers" title="問題検証担当" label="問題検証担当" style={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: 12, padding: 18, margin: '14px 0', color: '#172846' }}
    summary={playersOn === undefined || !view ? undefined : '利用者 オン' + playersOn + '人・端末 オン' + view.devices.filter(device => device.on).length + '台'}>
    <PlayerChoices {...players}/>
    <h3>ゲストの端末（ログインしないで遊ぶとき）</h3>
    <p style={{ fontSize: 13 }}>オンにした端末で、ログインせずに遊んで答えた問題は、本人の確認「OK（遊び）」になります。番号は、ゲームの「せってい」に出る「たんまつの ばんごう」と同じです。1問答えると、ここに出ます。オンにする前の遊びは数えません。遊んだ端末の一覧は7日分です。PCで遊ぶとPC、スマホで遊ぶとスマホがOKになります（タブレットはPC）。違うときは「〜として数える」で直せます。</p>
    <button type="button" style={button} disabled={busy} onClick={() => void ask({ action: 'list' })}>更新</button>
    {problem && <p role="alert">{problem}</p>}
    {view && (view.devices.some(device => device.on && device.number === here)
      ? <p><strong>このブラウザ（番号 {here}）はオンです。</strong></p>
      : <p><button type="button" style={button} disabled={busy} onClick={() => void switchOnHere()}>このブラウザをオンにする</button></p>)}
    <p style={{ fontSize: 13 }}>別の端末は、下の一覧でオンにします（番号を入れます）。一覧に無いときは、その端末で1問答えてから「更新」を押してください。</p>
    <div style={scroll}>
    {view?.devices.map(device => <div key={device.id} style={row}>
      <span><strong>{device.number}</strong>　{kindName(device.kind)}・{device.browser ?? '—'}　{device.on ? 'オン' : 'オフ'}{mine(device.number)}
        <small style={{ display: 'block', color: '#526382' }}>最後に使った日 {day(device.lastUsedAt)}・オンにした日 {day(device.registeredAt)}</small></span>
      <button type="button" style={button} disabled={busy} onClick={() => void ask({ action: 'kind', device: device.id, kind: device.kind === 'phone' ? 'pc' : 'phone' })}>{device.kind === 'phone' ? 'PCとして数える' : 'スマホとして数える'}</button>
      <button type="button" style={button} disabled={busy} onClick={() => device.on ? switchOff(device) : switchOn({ device: device.id, number: device.number })}>{device.on ? 'オフにする' : 'オンにする'}</button></div>)}
    {view && <h4>最近遊んだ端末（{view.guests.length}件）</h4>}
    {view?.guests.map(guest => <div key={guest.learner} style={row}>
      <span><strong>{guest.number}</strong>　{kindName(guest.kind)}・{guest.browser ?? '—'}{mine(guest.number)}
        <small style={{ display: 'block', color: '#526382' }}>最後に遊んだ時刻 {day(guest.lastPlayedAt)}・答えた問題 {guest.answered}問・{guest.stages.map(stageName).join('、')}</small></span>
      <button type="button" style={button} disabled={busy} onClick={() => switchOn({ learner: guest.learner, number: guest.number })}>オンにする</button></div>)}
    </div>
    {view && !view.devices.length && !view.guests.length && <p>まだ遊んだ端末がありません。</p>}
  </AdminFold>;
}
