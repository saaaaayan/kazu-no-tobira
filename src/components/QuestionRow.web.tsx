// One question per row in the check list (owner approved this shape). Wide: aligned columns. Phone: a card.
import { useEffect, useRef, useState, type ReactNode } from 'react';

export type Mark = { ok: boolean; text: string; color: string };
export type RowData = { id: string; shortId: string; difficulty?: number; text: ReactNode; plain: string; stage?: ReactNode;
  comment?: string; content: Mark; pc: Mark; phone: Mark; ai: Mark; registered: string; edited: string };

const COLUMNS = '86px minmax(0,1fr) 48px 84px 84px 76px 76px 76px 76px';
const muted = { color: '#526382' };
const frame = { border: '1px solid #8495b3', borderRadius: 8, background: '#fff', color: '#172846', cursor: 'pointer', width: '100%', textAlign: 'left' as const, marginBottom: 4, font: 'inherit', fontSize: 13 };
const grid = { display: 'grid', gridTemplateColumns: COLUMNS, columnGap: 8, alignItems: 'center', boxSizing: 'border-box' as const, padding: '6px 10px' };
const oneLine = { whiteSpace: 'nowrap' as const, overflow: 'hidden', textOverflow: 'ellipsis' };
const center = { textAlign: 'center' as const };
const end = { textAlign: 'right' as const, fontVariantNumeric: 'tabular-nums' as const };

// OK is only a small green mark; anything else stands out with its words.
const badge = (mark: Mark, label?: string) => mark.ok
  ? <span title={(label ?? '') + mark.text} aria-label={(label ?? '') + mark.text} style={{ color: '#1d7a46', fontWeight: 700, whiteSpace: 'nowrap' }}>{label}✓</span>
  : <span style={{ background: mark.color, borderRadius: 6, padding: '1px 6px', fontWeight: 700, whiteSpace: 'nowrap' }}>{label}{mark.text}</span>;

// The headings stay at the top while the list is scrolled. CSS sticky only works while the element that
// scrolls is the one it expects, so the row is pinned from its position on the screen instead: this holds
// whether <main> or the whole page moves. The environment strip may cover the top of the window.
export function QuestionRowHeader() {
  const bar = useRef<HTMLDivElement>(null);
  const [pin, setPin] = useState<{ top: number; left: number; width: number; height: number }>();
  useEffect(() => {
    const place = () => {
      const box = bar.current, list = box?.parentElement;
      if (!box || !list) return;
      const strip = document.querySelector<HTMLElement>('[data-environment-strip]')?.getBoundingClientRect().bottom ?? 0;
      const line = Math.max(0, strip, box.closest('main')?.getBoundingClientRect().top ?? 0);
      const at = box.getBoundingClientRect();
      // Leaves with the end of the list.
      setPin(at.top < line ? { top: Math.min(line, list.getBoundingClientRect().bottom - at.height), left: at.left, width: at.width, height: at.height } : undefined);
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, []);
  return <div ref={bar} style={{ height: pin?.height }}><div style={{ background: '#fff', paddingBottom: 4, ...(pin ? { position: 'fixed', top: pin.top, left: pin.left, width: pin.width, zIndex: 2 } : {}) }}><div style={{ ...grid, border: '1px solid transparent', fontSize: 12, fontWeight: 700, color: '#172846', background: '#edf2fa', borderRadius: 8 }}>
    <span>ID</span><span>問題文</span><span style={end}>難易度</span><span style={center}>AI内容検証</span><span style={center}>AI画面検証</span><span style={center}>本人検証<br/>PC</span><span style={center}>本人検証<br/>スマホ</span><span style={end}>登録日時</span><span style={end}>更新日時</span>
  </div></div></div>;
}

export function QuestionRow({ row, wide, onOpen }: { row: RowData; wide: boolean; onOpen: () => void }) {
  const comment = row.comment ? <span style={{ display: 'block', color: '#8a3a2f', ...(wide ? oneLine : {}) }}>{row.comment}</span> : null;
  if (wide) return <button type="button" onClick={onOpen} title={row.id} style={{ ...frame, ...grid }}>
    <span style={{ ...muted, ...oneLine }}>{row.shortId}</span>
    <span style={{ minWidth: 0 }}><span style={{ display: 'block', ...oneLine }} title={row.plain}>{row.plain}</span>{comment}</span>
    <span style={end}>{row.difficulty}</span>
    <span style={center}>{badge(row.content)}</span><span style={center}>{badge(row.ai)}</span><span style={center}>{badge(row.pc)}</span><span style={center}>{badge(row.phone)}</span>
    <span style={{ ...end, ...muted, whiteSpace: 'nowrap' }}>{row.registered}</span><span style={{ ...end, ...muted, whiteSpace: 'nowrap' }}>{row.edited}</span>
  </button>;
  return <button type="button" onClick={onOpen} style={{ ...frame, display: 'block', padding: '8px 10px' }}>
    {row.stage ? <small style={{ display: 'block', ...muted }}>{row.stage}</small> : null}
    <span style={{ display: 'block', fontSize: 14 }}>{row.text}</span>
    <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginTop: 4, fontSize: 11 }}>
      {badge(row.content, 'AI内容検証')}{badge(row.ai, 'AI画面検証')}{badge(row.pc, '本人検証PC ')}{badge(row.phone, '本人検証スマホ ')}</span>
    <small style={{ display: 'block', ...muted, marginTop: 2 }}>{row.shortId}　難易度 {row.difficulty}{row.registered ? '　登録日時 ' + row.registered : ''}{row.edited ? '　更新日時 ' + row.edited : ''}</small>
    {comment}
  </button>;
}
