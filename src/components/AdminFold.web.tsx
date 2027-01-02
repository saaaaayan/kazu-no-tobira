import { useState, type CSSProperties, type ReactNode } from 'react';

const key = (id: string) => 'kazu.admin.closed.' + id;
const closed = (id: string) => { try { return window.localStorage.getItem(key(id)) === '1'; } catch { return false; } };

// A box of the administrator's page that closes at its heading. The count stays in the heading,
// what is typed inside stays while it is closed, and the browser remembers how it was left.
export default function AdminFold({ id, title, summary, label, style, children }:
  { id: string; title: string; summary?: string; label: string; style: CSSProperties; children: ReactNode }) {
  const [open, setOpen] = useState(() => !closed(id));
  function toggle() {
    try { if (open) window.localStorage.setItem(key(id), '1'); else window.localStorage.removeItem(key(id)); } catch {}
    setOpen(!open);
  }
  return <section style={style} aria-label={label}>
    {/* kazu-plain keeps the theme's button look off the heading. */}
    <h2 className="kazu-plain" style={{ margin: 0 }}>
      <button type="button" aria-expanded={open} onClick={toggle} style={{ background: 'none', border: 0, padding: 0, minHeight: 44, width: 'calc(100% - 1.5em)',
        display: 'inline-flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, font: 'inherit', color: 'inherit', textAlign: 'left', cursor: 'pointer' }}>
        <span>{title}{summary ? '（' + summary + '）' : ''}</span>
        <span style={{ fontSize: '0.7em', whiteSpace: 'nowrap' }}>{open ? '▲ 閉じる' : '▼ 開く'}</span>
      </button>
    </h2>
    <div hidden={!open}>{children}</div>
  </section>;
}
