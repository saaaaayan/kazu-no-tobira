import { useEffect, useRef } from 'react';

// The smallest phone the question screen is made for.
const WIDTH = 360, HEIGHT = 620;

export default function SmallScreenPreview({ data, onDone }: { data: object; onDone: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef({ data, onDone });
  latest.current = { data, onDone };
  const send = () => frame.current?.contentWindow?.postMessage({ kazuFrame: latest.current.data }, window.location.origin);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.kazuFrameReady) send();
      if (event.data?.kazuFrameDone) latest.current.onDone();
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);
  const key = JSON.stringify(data);
  useEffect(send, [key]);
  return <div style={{ flex: '1 0 auto', background: '#475569', padding: '4px 0', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
    <iframe ref={frame} title="小さい画面（360×620）" src={window.location.pathname + '?kazuFrame=1'}
      style={{ width: WIDTH, height: HEIGHT, flex: '0 0 auto', border: 0, background: '#fff' }}/>
    <small style={{ color: '#fff', fontSize: 11 }}>360×620</small>
  </div>;
}
