import { useEffect, useState } from 'react';
import { ReviewQuestionPreview } from '../FullAdventure';
import QuestionAllAtOnce from './QuestionAllAtOnce.web';

// The question of the check screen inside a frame of its own: the game lays itself out by
// the window's size, so only a real 360 by 620 window shows what a small phone shows.
// The check screen sends what to draw; this page reads nothing from the server.
export default function QuestionFrame() {
  const [data, setData] = useState<any>();
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.source === window.parent && event.data?.kazuFrame) setData(event.data.kazuFrame);
    };
    window.addEventListener('message', receive);
    window.parent.postMessage({ kazuFrameReady: true }, window.location.origin);
    return () => window.removeEventListener('message', receive);
  }, []);
  const done = () => window.parent.postMessage({ kazuFrameDone: true }, window.location.origin);
  return <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', overflow: 'auto', background: '#fff' }}>
    {/* A phone's scroll bar takes no width, so the frame draws none. */}
    <style>{'*{scrollbar-width:none}*::-webkit-scrollbar{display:none}'}</style>
    {data && (data.allAtOnce ? <QuestionAllAtOnce key={data.question.id} question={data.question} gradeId={data.stage.gradeId}/> :
      <ReviewQuestionPreview key={data.question.id + data.run} stage={data.stage} questions={[data.question]}
        phone detailed onClose={done} asPlayed={data.asPlayed} onDone={done}/>)}
  </div>;
}
