import { Component, useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { ReviewQuestionPreview } from '../FullAdventure';
import { QuestionDiagram } from './QuestionSupport';
import QuestionAllAtOnce from './QuestionAllAtOnce.web';

const tell = (message: object) => window.parent.postMessage(message, window.location.origin);

// An error while drawing would take the whole frame down and leave it white on every later question.
// It is reported instead, and the check screen makes the frame again.
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { tell({ kazuFrameError: String((error as Error)?.message ?? error).slice(0, 200) }); }
  render() { return this.state.failed ? null : this.props.children; }
}

// Says that the question reached the screen.
function Shown({ id }: { id: string }) {
  useEffect(() => { tell({ kazuFrameShown: id }); }, [id]);
  return null;
}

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
    tell({ kazuFrameReady: true });
    return () => window.removeEventListener('message', receive);
  }, []);
  const done = () => tell({ kazuFrameDone: true });
  return <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', overflow: 'auto', background: '#fff' }}>
    {/* A phone's scroll bar takes no width, so the frame draws none. */}
    <style>{'*{scrollbar-width:none}*::-webkit-scrollbar{display:none}'}</style>
    {data && <Guard key={data.question.id + data.run + data.allAtOnce}>
      {data.figure ? <View testID={'figure-root-' + data.run} style={{ width: data.figure.width }}><QuestionDiagram {...data.figure}/></View> :
      data.allAtOnce ? <QuestionAllAtOnce key={data.question.id} question={data.question} gradeId={data.stage.gradeId}/> :
        <ReviewQuestionPreview key={data.question.id + data.run} stage={data.stage} questions={[data.question]}
          phone detailed onClose={done} asPlayed={data.asPlayed} onDone={done}/>}
      <Shown id={data.question.id}/>
    </Guard>}
  </div>;
}
