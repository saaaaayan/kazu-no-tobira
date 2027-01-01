import { useEffect, useState } from 'react';
import { newOwnerKey, ownerKeyStorage, screenKind } from '../domain/ownerDevice';

type Device = { id: string; name: string; kind: 'phone' | 'pc'; registeredAt: string; lastUsedAt: string | null; current: boolean };
type View = { devices: Device[]; invite?: { code: string; minutes: number } };
const stored = () => { try { return window.localStorage.getItem(ownerKeyStorage) ?? undefined; } catch { return undefined; } };
const day = (value: string | null) => value ? new Date(value).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const button = { minHeight: 44, padding: '8px 14px', borderRadius: 8, border: '1px solid #334155', background: '#fff', color: '#172846', cursor: 'pointer' };
// The game's address, from the address of this administrator screen.
const gameLink = (code: string) => window.location.origin + window.location.pathname.replace(/admin\/?$/, '') + '#pair=' + code;

// The owner's own browsers: what is answered there in play counts as checked.
export default function OwnerDevicePanel({ api }: { api: <T>(path: string, body?: unknown) => Promise<T> }) {
  const [view, setView] = useState<View>();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  async function ask(body: Record<string, unknown>) {
    setBusy(true); setProblem('');
    try { setView(await api<View>('owner-device', { key: stored(), ...body })); return true; }
    catch (error) { setProblem((error as Error).message); return false; }
    finally { setBusy(false); }
  }
  useEffect(() => { void ask({ action: 'list' }); }, [api]);
  async function addThis() {
    let key: string;
    const had = stored();
    // Kept first, so that a registered key is never one this browser failed to keep.
    try { key = had ?? newOwnerKey(); window.localStorage.setItem(ownerKeyStorage, key); }
    catch { setProblem('このブラウザでは登録できません（保存が使えません）。'); return; }
    const added = await ask({ action: 'register', key, name: name.trim() || undefined, screen: screenKind(window.innerWidth) });
    if (!added && !had) window.localStorage.removeItem(ownerKeyStorage);
  }
  async function remove(device: Device) {
    if (!window.confirm(device.name + ' の登録を解除しますか？')) return;
    // A lost or lent device may have been played by somebody else.
    const forget = window.confirm('この端末で付いた「OK（遊び）」も取り消しますか？\n自分の端末を使わなくなるだけなら「キャンセル」（残します）。ほかの人が使ったかもしれないなら「OK」（取り消します）。');
    if (await ask({ action: 'remove', id: device.id, forget }) && device.current) window.localStorage.removeItem(ownerKeyStorage);
  }
  const here = view?.devices.some(device => device.current);
  return <details style={{ margin: '8px 0', padding: 12, border: '1px solid #cbd5e1', borderRadius: 10 }} open={Boolean(view && !here)}>
    <summary style={{ cursor: 'pointer', fontWeight: 700 }}>本人の端末（遊んで本人確認）{view ? '　' + view.devices.length + '台' + (here ? '・このブラウザは登録済み' : '') : ''}</summary>
    <p style={{ margin: '6px 0', fontSize: 13 }}>登録したブラウザで、ログインせずに遊んで答えた問題は、本人確認「OK（遊び）」になります。自分の端末だけを登録してください。</p>
    {problem && <p role="alert">{problem}</p>}
    {view?.devices.map(device => <div key={device.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between', padding: '6px 0', borderTop: '1px solid #e2e8f0' }}>
      <span>{device.name}（{device.kind === 'phone' ? 'スマホ' : 'PC'}）{device.current ? '　このブラウザ' : ''}<small style={{ display: 'block', color: '#526382' }}>登録 {day(device.registeredAt)}・最後に使った日 {day(device.lastUsedAt)}</small></span>
      <button type="button" style={button} disabled={busy} onClick={() => void remove(device)}>解除</button></div>)}
    {view && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'end', marginTop: 8 }}>
      <label style={{ fontSize: 13 }}>端末の名前（なくてもよい）<br/><input value={name} maxLength={40} onChange={event => setName(event.target.value)} style={{ minHeight: 40 }}/></label>
      {!here && <button type="button" style={button} disabled={busy} onClick={() => void addThis()}>このブラウザを追加</button>}
      <button type="button" style={button} disabled={busy} onClick={() => void ask({ action: 'invite', name: name.trim() || undefined })}>別の端末を追加する</button>
    </div>}
    {view?.invite && <div role="status" style={{ marginTop: 8, padding: 10, background: '#eef4ff', borderRadius: 8 }}>
      追加する端末のブラウザで、{view.invite.minutes}分以内に次のアドレスを開いてください（1回だけ使えます）。
      <div style={{ fontWeight: 700, wordBreak: 'break-all', margin: '6px 0' }}>{gameLink(view.invite.code)}</div>
      <button type="button" style={button} onClick={() => void navigator.clipboard.writeText(gameLink(view.invite!.code))}>アドレスをコピー</button>
    </div>}
  </details>;
}
