import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// 화면 안에서 바로 펼쳐지는 선택 상자 (휴대폰 기본 선택창 대신 사용)
// options: [{ value, label }], styleFor(value) → { bg, color } | null
export default function Dropdown({
  value, options, onChange, placeholder = '선택', styleFor, height = 32,
  ariaLabel, clearLabel, fontSize = 13,
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const current = options.find(o => o.value === value);
  const st = current && styleFor ? styleFor(current.value) : null;

  const place = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const itemH = 40;
    const count = options.length + (clearLabel ? 1 : 0);
    const menuH = Math.min(count * itemH + 8, 320);
    const below = window.innerHeight - r.bottom;
    const up = below < menuH + 12 && r.top > below;
    const width = Math.max(r.width, 120);
    const left = Math.min(Math.max(8, r.left), window.innerWidth - width - 8);
    setPos({ left, width, top: up ? undefined : r.bottom + 4, bottom: up ? window.innerHeight - r.top + 4 : undefined, maxHeight: menuH });
  };

  useLayoutEffect(() => { if (open) place(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (menuRef.current?.contains(e.target) || btnRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onScroll = (e) => { if (!menuRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    const onResize = () => setOpen(false);
    document.addEventListener('pointerdown', close, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', close, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const stop = (e) => e.stopPropagation();
  const pick = (v) => { setOpen(false); if (v !== value) onChange(v); };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setOpen(o => !o); }}
        className="dd-trigger"
        style={{
          width: '100%', minWidth: 0, height, padding: '0 8px 0 10px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4,
          fontSize, fontWeight: 700, borderRadius: 8,
          background: st ? st.bg : 'var(--bg)',
          color: st ? st.color : 'var(--text-3)',
          border: st ? `1.5px solid ${st.color}` : '1.5px dashed var(--border)',
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{current ? current.label : placeholder}</span>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true" style={{ flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transitionProperty: 'transform', transitionDuration: '150ms' }}>
          <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && pos && createPortal(
        <div
          ref={menuRef}
          role="listbox"
          className="dd-menu"
          onClick={stop}
          onPointerDown={stop}
          onTouchStart={stop}
          onTouchMove={stop}
          onTouchEnd={stop}
          style={{
            position: 'fixed', left: pos.left, top: pos.top, bottom: pos.bottom, width: pos.width,
            maxHeight: pos.maxHeight, overflowY: 'auto', zIndex: 5000,
            background: 'var(--surface)', borderRadius: 12, padding: 4,
            boxShadow: '0 0 0 1px var(--border), 0 8px 24px rgba(0,0,0,0.14)',
          }}
        >
          {clearLabel && (
            <button type="button" role="option" aria-selected={!current} onClick={() => pick('')} className="dd-item" style={{ color: 'var(--text-3)' }}>
              {clearLabel}
            </button>
          )}
          {options.map(o => {
            const s = styleFor ? styleFor(o.value) : null;
            const selected = o.value === value;
            return (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => pick(o.value)}
                className="dd-item"
                style={{ background: selected ? (s?.bg || 'var(--bg)') : undefined }}
              >
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: s?.color || 'var(--text-4)', flexShrink: 0 }} />
                <span style={{ flex: 1, color: selected ? (s?.color || 'var(--text-1)') : 'var(--text-1)' }}>{o.label}</span>
                {selected && (
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3 7.5L5.8 10L11 4" stroke={s?.color || 'currentColor'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                )}
              </button>
            );
          })}
        </div>,
        document.body,
      )}
    </>
  );
}
