import { useEffect, useState } from 'react';
import { newOwnerKey, ownerKeyStorage } from '../domain/ownerDevice';

type Status = { available: boolean; registered: boolean };
const stored = () => { try { return window.localStorage.getItem(ownerKeyStorage) ?? undefined; } catch { return undefined; } };

// Registers this browser as the owner's own: questions answered in play then count as checked.
export default function OwnerDevicePanel({ api }: { api: <T>(path: string, body?: unknown) => Promise<T> }) {
  const [status, setStatus] = useState<Status>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    let live = true;
    void api<Status>('owner-device', { action: 'status', key: stored() }).then(value => { if (live) setStatus(value); })
      .catch((error: Error) => { if (live) setProblem(error.message); });
    return () => { live = false; };
  }, [api]);
  async function press(action: 'register' | 'remove') {
    setBusy(true); setProblem('');
    try {
      const key = stored() ?? newOwnerKey();
      // Kept first, so that a registered key is never one this browser failed to keep.
      if (action === 'register') window.localStorage.setItem(ownerKeyStorage, key);
      const value = await api<Status>('owner-device', { action, key });
      if (action === 'remove') window.localStorage.removeItem(ownerKeyStorage);
      setStatus(value);
    } catch (error) { setProblem((error as Error).message || 'このブラウザでは登録できませんでした。'); }
    finally { setBusy(false); }
  }
  if (!status?.available) return problem ? <p role="alert">本人の端末の登録を読み込めませんでした：{problem}</p> : null;
  return <div style={{ margin: '8px 0', padding: 12, border: '1px solid #cbd5e1', borderRadius: 10 }}>
    <strong>遊んで本人確認</strong>
    <p style={{ margin: '4px 0', fontSize: 13 }}>{status.registered
      ? 'このブラウザは本人の端末です。ログインせずに遊んで答えた問題は、本人確認「OK（遊び）」になります。'
      : 'このブラウザを登録すると、ログインせずに遊んで答えた問題が本人確認OKになります。自分の端末でだけ押してください。'}</p>
    <button type="button" disabled={busy} onClick={() => void press(status.registered ? 'remove' : 'register')}
      style={{ minHeight: 44, padding: '8px 16px', borderRadius: 8, border: '1px solid #334155', background: '#fff', cursor: 'pointer' }}>
      {status.registered ? 'この端末の登録を解除する' : 'この端末を本人の端末にする'}</button>
    {problem && <p role="alert">{problem}</p>}
  </div>;
}
