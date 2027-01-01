import { useState } from 'react';
// React's web root; the project carries no type file for it.
const { createRoot } = require('react-dom/client') as { createRoot: (host: Element) => { render(node: unknown): void; unmount(): void } };
import { inviteCodeOf, newOwnerKey, ownerKeyStorage, screenKind } from '../domain/ownerDevice';
import { joinOwnerDeviceOnServer } from '../domain/playServer';

// Shown over the game when it was opened with #pair=CODE: registers this browser as the owner's.
function Pairing({ code, close }: { code: string; close: () => void }) {
  const [message, setMessage] = useState('');
  const [state, setState] = useState<'ask' | 'busy' | 'done'>('ask');
  async function join() {
    setState('busy'); setMessage('');
    try {
      const key = window.localStorage.getItem(ownerKeyStorage) ?? newOwnerKey();
      window.localStorage.setItem(ownerKeyStorage, key);
      await joinOwnerDeviceOnServer({ code, key, screen: screenKind(window.innerWidth) });
      setState('done'); setMessage('このブラウザを本人の端末にしました。');
    } catch (error) { setState('ask'); setMessage((error as Error).message); }
  }
  const button = { minHeight: 48, padding: '10px 18px', borderRadius: 10, border: '1px solid #334155', background: '#fff', color: '#172846', fontSize: 16, cursor: 'pointer' };
  return <div role="dialog" aria-modal="true" aria-label="本人の端末の登録" style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(7,20,40,.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
    <div style={{ background: '#fff', color: '#172846', borderRadius: 14, padding: 20, maxWidth: 420 }}>
      <h2 style={{ marginTop: 0, fontSize: 20 }}>本人の端末の登録</h2>
      <p>このブラウザで遊んで答えた問題を、本人の確認にします。管理画面でこのアドレスを作った本人だけが押してください。</p>
      {message && <p role="status">{message}</p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        {state !== 'done' && <button type="button" style={button} disabled={state === 'busy'} onClick={() => void join()}>この端末を登録する</button>}
        <button type="button" style={button} onClick={close}>{state === 'done' ? 'ゲームへ' : 'やめる'}</button>
      </div>
    </div>
  </div>;
}

export function showOwnerPairing() {
  const code = inviteCodeOf(window.location.hash);
  if (!code) return;
  // The code is taken out of the address at once, so that it is not kept or shared.
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  root.render(<Pairing code={code} close={() => { root.unmount(); host.remove(); }}/>);
}
