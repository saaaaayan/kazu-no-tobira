// The head of 「問題の確認」: two main buttons, two rows of filters, and the stage counts.
import { useEffect, useState, type ReactNode } from 'react';

const main = { border: '1px solid #8495b3', borderRadius: 8, minHeight: 46, padding: '8px 18px', fontWeight: 700, fontSize: 15, cursor: 'pointer', background: '#cadbf9', color: '#172846' };
const row = { display: 'flex', flexWrap: 'wrap' as const, gap: 10, alignItems: 'end', marginTop: 10 };

/** The stage name without its number. */
export const shortStage = (label: string) => label.replace(/^段階\d+ /, '').replace('この環境に反映', '反映済み');

export function CheckToolbar({ ownerLeft, onOwner, fixedCount, onFixed, onRandom, randomRange, busy, onClear, first, second }: {
  ownerLeft?: { phone: number; pc: number }; onOwner: (device?: 'phone' | 'pc') => void; fixedCount: number; onFixed: () => void; onRandom: () => void; randomRange: string; busy: boolean;
  onClear: () => void; first: ReactNode; second: ReactNode;
}) {
  const narrow = () => window.innerWidth < 640;
  const [phone, setPhone] = useState(narrow);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const resize = () => setPhone(narrow());
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  return <>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      <h2 style={{ margin: 0, marginRight: 'auto' }}>問題の確認</h2>
      <div style={{ display: 'flex', gap: 8, ...(phone ? { width: '100%' } : {}) }}>
      {phone ? <button type="button" style={{ ...main, background: '#c8ecd5', flex: '3 1 0', padding: '8px 6px' }} onClick={() => onOwner()}>本人の確認{ownerLeft === undefined ? '' : '　残り スマホ' + ownerLeft.phone + '・PC' + ownerLeft.pc}</button>
        // A wide screen chooses which to check.
        : (['pc', 'phone'] as const).map(device => <button key={device} type="button" style={{ ...main, background: '#c8ecd5' }} onClick={() => onOwner(device)}>
          本人の確認（{device === 'pc' ? 'PC' : 'スマホ'}）{ownerLeft === undefined ? '' : '　残り' + ownerLeft[device]}</button>)}
      <button type="button" style={{ ...main, ...(phone ? { flex: '2 1 0', padding: '8px 6px' } : {}) }} disabled={busy} title={randomRange} onClick={onRandom}>ランダムで出題</button>
      </div>
    </div>
    {fixedCount > 0 && <button type="button" style={{ ...main, background: '#ffe7b0', marginTop: 10, ...(phone ? { width: '100%' } : {}) }}
      disabled={busy} onClick={onFixed}>直し済み（見直し待ち）{fixedCount}件</button>}
    {phone && <button type="button" style={{ ...main, width: '100%', marginTop: 10 }} aria-expanded={open} onClick={() => setOpen(value => !value)}>絞り込み{open ? '▲' : '▼'}</button>}
    {(!phone || open) && <>
      <div style={row}>{first}</div>
      <div style={row}>{second}<button type="button" style={{ ...main, minHeight: 34, padding: '4px 12px', fontSize: 13, fontWeight: 400 }} onClick={onClear}>条件を消す</button></div>
    </>}
  </>;
}

export function StageButtons({ counts, selected, onSelect }: { counts: [string, number][]; selected: string; onSelect: (value: string) => void }) {
  return <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{counts.map(([label, count]) =>
    <button key={label} type="button" aria-pressed={selected === label} onClick={() => onSelect(selected === label ? '' : label)}
      style={{ border: (selected === label ? '3px solid #172846' : '1px solid #8495b3'), borderRadius: 999, padding: '4px 12px', cursor: 'pointer', fontWeight: selected === label ? 700 : 400, background: selected === label ? '#cadbf9' : '#f4f7fc', color: '#172846' }}>
      {shortStage(label)} {count}問</button>)}</div>;
}
