import { useEffect, useRef, useState } from 'react';

// The smallest phone the question screen is made for.
const WIDTH = 360, HEIGHT = 620;
// A frame that has said nothing by then did not load, or has stopped drawing.
const LOAD_WAIT = 10000, SHOW_WAIT = 5000, TRIES = 3;

export default function SmallScreenPreview({ data, onDone }: { data: object; onDone: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef({ data, onDone });
  latest.current = { data, onDone };
  const key = JSON.stringify(data);
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState('');
  // The frame is made again when it fails; the count starts over with each question.
  const [made, setMade] = useState(0);
  const [failures, setFailures] = useState(0);
  const [reason, setReason] = useState('');
  const send = () => frame.current?.contentWindow?.postMessage({ kazuFrame: latest.current.data }, window.location.origin);
  const again = () => { setReady(false); setShown(''); setMade(value => value + 1); setFailures(value => value + 1); };
  const question = (data as { question?: { id?: string } }).question?.id ?? '';
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.kazuFrameReady) { setReady(true); send(); }
      if (event.data?.kazuFrameShown) setShown(event.data.kazuFrameShown);
      if (event.data?.kazuFrameError) { setReason(question + '：' + event.data.kazuFrameError); again(); }
      if (event.data?.kazuFrameDone) latest.current.onDone();
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [question]);
  useEffect(() => { setFailures(0); }, [key]);
  useEffect(send, [key]);
  const drawn = ready && shown === question;
  // Never leave a white box: a frame that does not answer is made again.
  useEffect(() => {
    if (drawn || failures >= TRIES) return;
    const timer = setTimeout(again, ready ? SHOW_WAIT : LOAD_WAIT);
    return () => clearTimeout(timer);
  }, [drawn, ready, failures, made, question]);
  return <div style={{ flex: '1 0 auto', background: '#475569', padding: '4px 0', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
    {!drawn && <div role="status" style={{ color: '#fff', fontSize: 13, padding: 6 }}>{failures < TRIES ? '読み込み中…' : '表示できません。ページを読み込み直してください。'}</div>}
    <iframe key={made} ref={frame} title="小さい画面（360×620）" src={window.location.pathname + '?kazuFrame=1' + (made ? '&again=' + made : '')}
      style={{ width: WIDTH, height: HEIGHT, flex: '0 0 auto', border: 0, background: '#fff' }}/>
    <small style={{ color: '#fff', fontSize: 11 }}>360×620</small>
    {reason && <small style={{ color: '#ffd866', fontSize: 11, maxWidth: WIDTH }}>枠を作り直しました（{reason}）</small>}
  </div>;
}
