import { useEffect, useState, type FormEvent } from 'react';
import { loginLevel, type MfaEnrollment, type MfaTokens } from '../domain/adminMfa';
import { adminMfa, adminMfaToken } from '../domain/onlineReview.web';
import { environmentOf } from '../domain/questionChecks';

const button = { padding:'8px 14px', minHeight:42, borderRadius:6, border:'1px solid #8495b3', background:'#f4f7fc', color:'#172846' };

// Registers an authenticator app and takes its 6 digits: as the second step of the login,
// or from the admin menu (settings). Removing a registration is offered only where the 6 digits are not required:
// without one, whoever knows the password could register their own app.
export default function AdminMfa({ settings, removable, onVerified }: { settings?: boolean; removable?: boolean;
  onVerified: (tokens: MfaTokens) => Promise<void> }) {
  // undefined while loading, '' when no authenticator app is registered yet.
  const [factorId, setFactorId] = useState<string>();
  const [verified, setVerified] = useState(false);
  const [enrollment, setEnrollment] = useState<MfaEnrollment>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [message, setMessage] = useState('');

  async function load() {
    const token = await adminMfaToken();
    if (!token) throw new Error('ログインが切れました。ログインし直してください。');
    const factor = (await adminMfa.factors(token)).find(item => item.status === 'verified');
    setFactorId(factor?.id ?? '');
    setVerified(loginLevel(token) === 'aal2');
  }
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try { await work(); }
    catch (problem) { setMessage(String(problem instanceof Error ? problem.message : problem)); }
    finally { setBusy(false); }
  }
  useEffect(() => { void run(load); }, []);

  const start = () => run(async () => {
    const here = environmentOf(window.location.hostname);
    setEnrollment(await adminMfa.enroll((await adminMfaToken()) ?? '', `数のトビラ ${here.label}`));
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const target = enrollment?.factorId || factorId;
    if (!target) return;
    void run(async () => {
      const tokens = await adminMfa.verify((await adminMfaToken()) ?? '', target, code);
      setCode('');
      setEnrollment(undefined);
      try { await onVerified(tokens); }
      catch (problem) { await load().catch(() => {}); throw problem; }
      if (settings) { await load(); setMessage('6桁を確認しました。'); }
    });
  };
  const remove = () => run(async () => {
    await adminMfa.remove((await adminMfaToken()) ?? '', factorId ?? '');
    setRemoving(false);
    await load();
    setMessage('登録を消しました。認証アプリに残る項目も消してください。');
  });

  const done = settings && !!factorId && verified;
  return <div>
    {factorId === undefined && !message && <p>読み込み中…</p>}
    {settings && factorId !== undefined && <p>認証アプリ：<strong>{factorId ? '登録済み' : '未登録'}</strong>
      {factorId ? `／このログイン：${verified ? '6桁確認済み' : '6桁をまだ入れていない'}` : ''}</p>}
    {settings && factorId !== undefined && !done && <p role="note">6桁を確認すると、この管理者のほかのログイン（別の端末、別のブラウザー、AIの確認作業）は切れます。作業していない時に行ってください。</p>}
    {factorId === '' && !enrollment && <button type="button" style={button} disabled={busy} onClick={() => void start()}>認証アプリを登録する</button>}
    {enrollment && <div>
      <p>認証アプリ（Microsoft Authenticator）で、このQRコードを読み取ってください。QRコードは人に見せたり、画面を撮ったりしないでください。</p>
      <div style={{ background:'#fff', display:'inline-block', padding:12 }}>
        <img src={enrollment.qr} alt="認証アプリに読み取らせるQRコード" width={200} height={200}/>
      </div>
      <details><summary>読み取れないとき（鍵を手で入れる）</summary><code style={{ wordBreak:'break-all' }}>{enrollment.secret}</code></details>
    </div>}
    {(enrollment || (factorId && !done)) && <form onSubmit={submit} style={{ display:'flex', flexWrap:'wrap', alignItems:'end', gap:12, marginTop:12 }}>
      <label style={{ display:'grid', gap:4 }}>認証アプリの6桁
        <input inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required value={code}
          onChange={event => setCode(event.target.value.replace(/\D/g, ''))}/>
      </label>
      <button type="submit" style={button} disabled={busy || code.length !== 6}>{busy ? '確認中…' : '6桁を確認する'}</button>
    </form>}
    {done && removable && (removing
      ? <p>登録を消しますか？ <button type="button" style={button} disabled={busy} onClick={() => void remove()}>消す</button>{' '}
        <button type="button" style={button} onClick={() => setRemoving(false)}>やめる</button></p>
      : <p><button type="button" style={button} onClick={() => setRemoving(true)}>登録を消す</button></p>)}
    <p role="status">{message}</p>
  </div>;
}
