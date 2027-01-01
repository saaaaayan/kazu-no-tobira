import { useMemo } from 'react';
import { LessonLookPreview } from '../FullAdventure';
import { stageLessons } from '../domain/stageLessons';

// A study page of the admin screen inside a frame of its own: the game lays itself out by the
// window's size, so the frame has the size of a phone or a PC (C63). It reads nothing from the server.
export default function LessonFrame() {
  const { lesson, page } = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const lesson = stageLessons().find(item => item.id === params.get('kazuLesson'));
    return { lesson, page: Math.max(0, Number(params.get('page')) - 1 || 0) };
  }, []);
  if (!lesson) return <p>この学習ページはありません。</p>;
  return <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: '#fff' }}>
    {/* A phone's scroll bar takes no width, so the frame draws none. */}
    <style>{'*{scrollbar-width:none}*::-webkit-scrollbar{display:none}'}</style>
    <LessonLookPreview lesson={lesson} page={page}
      onPage={shown => window.parent.postMessage({ kazuLessonPage: shown + 1, kazuLessonId: lesson.id }, window.location.origin)}/>
  </div>;
}
