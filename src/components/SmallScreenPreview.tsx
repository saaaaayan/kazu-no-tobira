import { useEffect, useRef, useState } from 'react';

// The smallest phone the question screen is made for.
const WIDTH = 360, HEIGHT = 620;
// A frame that has said nothing by then did not load (a release being put out, a lost connection).
const LOAD_WAIT = 10000, TRIES = 3;

export default function SmallScreenPreview({ data, onDone }: { data: object; onDone: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef({ data, onDone });
  latest.current = { data, onDone };
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const send = () => frame.current?.contentWindow?.postMessage({ kazuFrame: latest.current.data }, window.location.origin);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.kazuFrameReady) { setReady(true); send(); }
      if (event.data?.kazuFrameDone) latest.current.onDone();
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);
  const key = JSON.stringify(data);
  useEffect(send, [key]);
  // Load the frame again instead of leaving a white box on every question.
  useEffect(() => {
    if (ready || attempt >= TRIES) return;
    const timer = setTimeout(() => setAttempt(value => value + 1), LOAD_WAIT);
    return () => clearTimeout(timer);
  }, [ready, attempt]);
  return <div style={{ flex: '1 0 auto', background: '#475569', padding: '4px 0', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
    {!ready && <div role="status" style={{ color: '#fff', fontSize: 13, padding: 6 }}>{attempt < TRIES ? '読み込み中…' : '表示できません。ページを読み込み直してください。'}</div>}
    <iframe key={attempt} ref={frame} title="小さい画面（360×620）" src={window.location.pathname + '?kazuFrame=1' + (attempt ? '&again=' + attempt : '')}
      style={{ width: WIDTH, height: HEIGHT, flex: '0 0 auto', border: 0, background: '#fff' }}/>
    <small style={{ color: '#fff', fontSize: 11 }}>360×620</small>
  </div>;
}
