import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import SwipeableModal from '../components/SwipeableModal';
import { useData } from '../context/DataContext';
import PullToRefresh from '../components/PullToRefresh';
import SwipeableItem from '../components/SwipeableItem';
import { fmtDate, fmtDateTime } from '../utils/date';

// ─── Status config ────────────────────────────────────────────────────────────
export const STATUS_OPTIONS = ['실측예정', '실측완료', '견적완료', '시공예정', '시공완료', '수금완료'];

const STATUS_STYLE = {
  '실측예정': { bg: '#EFF6FF', color: '#3B82F6' },
  '실측완료': { bg: '#E0F2FE', color: '#0EA5E9' },
  '견적완료': { bg: '#F5F3FF', color: '#A78BFA' },
  '시공예정': { bg: '#FFF7ED', color: '#FB923C' },
  '시공완료': { bg: '#CCFBF1', color: '#0D9488' },
  '수금완료': { bg: '#FEF3C7', color: '#D97706' },
  // legacy (old data)
  '수금예정': { bg: '#FEF2F2', color: '#F87171' },
  '대기':     { bg: '#F2F4F6', color: '#8B95A1' },
  '실측':     { bg: '#EBF3FF', color: '#3182F6' },
  '시공':     { bg: '#FFF4E6', color: '#FF9500' },
  '보류':     { bg: '#F3EFFE', color: '#8B5CF6' },
  '진행중':   { bg: '#EBF3FF', color: '#3182F6' },
  '완료':     { bg: '#E6FAF2', color: '#00C073' },
  '취소':     { bg: '#FFF0EF', color: '#FF3B30' },
};

export function StatusBadge({ status, style }) {
  const s = STATUS_STYLE[status] || STATUS_STYLE['대기'];
  return (
    <span style={{ fontSize: 13, fontWeight: 700, padding: '2px 7px', borderRadius: 5, background: s.bg, color: s.color, whiteSpace: 'nowrap', flexShrink: 0, ...style }}>
      {status}
    </span>
  );
}

export function isCompletedSite(site) {
  return site.status === '수금완료' || site.status === '완료';
}

function formatAmount(n) {
  const num = Number(n) || 0;
  if (num >= 100000000) return `${(num / 100000000).toFixed(1)}억`;
  if (num >= 10000) return `${Math.floor(num / 10000).toLocaleString()}만`;
  return num.toLocaleString();
}

// ─── Image Viewer ─────────────────────────────────────────────────────────────
export function ImageViewer({ images, startIndex, onClose }) {
  const [idx, setIdx] = useState(startIndex);
  const imgRef = useRef(null);
  const overlayRef = useRef(null);
  const baseSize = useRef({ w: 0, h: 0 });
  const live = useRef({ scale: 1, offset: { x: 0, y: 0 } });
  const rafRef = useRef(null);
  const gRef = useRef({
    isPinching: false, startDist: 0, startScale: 1, startOffset: { x: 0, y: 0 },
    isPanning: false, panStartX: 0, panStartY: 0, panStartOffset: { x: 0, y: 0 },
    swipeStartY: null, lastTap: 0, swipeCloseActive: false,
  });
  const mouseRef = useRef({ down: false, startX: 0, startY: 0, startOffset: { x: 0, y: 0 } });
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    live.current = { scale: 1, offset: { x: 0, y: 0 } };
  }, [idx]);

  const clamp = (tx, ty, s) => {
    const { w, h } = baseSize.current;
    if (!w) return { x: tx, y: ty };
    const mx = Math.max(0, (w * s - window.innerWidth) / 2);
    const my = Math.max(0, (h * s - window.innerHeight) / 2);
    return { x: Math.max(-mx, Math.min(mx, tx)), y: Math.max(-my, Math.min(my, ty)) };
  };

  const applyImg = (s, o, animate = false) => {
    live.current = { scale: s, offset: o };
    if (!imgRef.current) return;
    imgRef.current.style.transition = animate ? 'transform 0.25s cubic-bezier(0.25, 0.46, 0.45, 0.94)' : 'none';
    imgRef.current.style.transform = `translate(${o.x}px, ${o.y}px) scale(${s})`;
    imgRef.current.style.cursor = s > 1 ? 'grab' : 'default';
    if (animate) setTimeout(() => { if (imgRef.current) imgRef.current.style.transition = 'none'; }, 260);
  };

  const resetView = (s, o, animate = false) => {
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
    applyImg(s, o, animate);
  };

  const onImgLoad = (e) => {
    const el = e.currentTarget;
    const maxW = window.innerWidth * 0.95;
    const maxH = window.innerHeight * 0.9;
    const ratio = el.naturalWidth / el.naturalHeight;
    let w = maxW, h = maxW / ratio;
    if (h > maxH) { h = maxH; w = maxH * ratio; }
    baseSize.current = { w, h };
  };

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const g = gRef.current;

    const onTouchStart = (e) => {
      if (e.target.closest?.('[data-close-btn]')) return;
      e.preventDefault();
      if (e.touches.length >= 2) {
        g.isPinching = true;
        g.isPanning = false;
        g.swipeStartY = null;
        g.startDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        g.startScale = live.current.scale;
        g.startOffset = { ...live.current.offset };
      } else {
        g.isPinching = false;
        const now = Date.now();
        const isDoubleTap = now - g.lastTap < 300;
        g.lastTap = isDoubleTap ? 0 : now;
        if (isDoubleTap) {
          const ns = live.current.scale > 1 ? 1 : 2.5;
          resetView(ns, ns === 1 ? { x: 0, y: 0 } : clamp(0, 0, ns), true);
          g.swipeStartY = null;
          return;
        }
        if (live.current.scale > 1) {
          g.isPanning = true;
          g.panStartX = e.touches[0].clientX;
          g.panStartY = e.touches[0].clientY;
          g.panStartOffset = { ...live.current.offset };
          g.swipeStartY = null;
        } else {
          g.isPanning = false;
          g.swipeStartY = e.touches[0].clientY;
          g.swipeCloseActive = false;
        }
      }
    };

    const onTouchMove = (e) => {
      e.preventDefault();
      if (g.isPinching && e.touches.length >= 2) {
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const ns = Math.min(5, Math.max(1, g.startScale * (dist / g.startDist)));
        const no = ns <= 1 ? { x: 0, y: 0 } : clamp(g.startOffset.x, g.startOffset.y, ns);
        live.current = { scale: ns, offset: no };
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(() => {
          if (imgRef.current) {
            imgRef.current.style.transition = 'none';
            imgRef.current.style.transform = `translate(${no.x}px, ${no.y}px) scale(${ns})`;
          }
          rafRef.current = null;
        });
      } else if (g.isPanning && e.touches.length === 1) {
        const dx = e.touches[0].clientX - g.panStartX;
        const dy = e.touches[0].clientY - g.panStartY;
        const no = clamp(g.panStartOffset.x + dx, g.panStartOffset.y + dy, live.current.scale);
        live.current = { ...live.current, offset: no };
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(() => {
          if (imgRef.current) {
            imgRef.current.style.transition = 'none';
            imgRef.current.style.transform = `translate(${no.x}px, ${no.y}px) scale(${live.current.scale})`;
          }
          rafRef.current = null;
        });
      } else if (!g.isPinching && !g.isPanning && e.touches.length === 1 && g.swipeStartY !== null) {
        const dy = e.touches[0].clientY - g.swipeStartY;
        if (!g.swipeCloseActive && dy > 10) g.swipeCloseActive = true;
        if (g.swipeCloseActive) {
          const clampedDy = Math.max(0, dy);
          if (overlayRef.current) {
            overlayRef.current.style.transform = `translateY(${clampedDy}px)`;
            overlayRef.current.style.opacity = `${Math.max(0.1, 1 - clampedDy / 300)}`;
          }
        }
      }
    };

    const onTouchEnd = (e) => {
      if (e.target.closest?.('[data-close-btn]')) return;
      e.preventDefault();
      if (g.isPinching) {
        g.isPinching = false;
        const fs = live.current.scale < 1.08 ? 1 : live.current.scale;
        const fo = fs <= 1 ? { x: 0, y: 0 } : clamp(live.current.offset.x, live.current.offset.y, fs);
        resetView(fs, fo, fs !== live.current.scale);
        return;
      }
      if (g.isPanning) {
        g.isPanning = false;
        return;
      }
      if (g.swipeCloseActive) {
        const dy = e.changedTouches[0].clientY - g.swipeStartY;
        g.swipeCloseActive = false;
        g.swipeStartY = null;
        if (dy > 100) {
          if (overlayRef.current) {
            overlayRef.current.style.transition = 'transform 0.25s ease, opacity 0.25s ease';
            overlayRef.current.style.transform = `translateY(100vh)`;
            overlayRef.current.style.opacity = '0';
          }
          setTimeout(() => onCloseRef.current(), 250);
        } else {
          if (overlayRef.current) {
            overlayRef.current.style.transition = 'transform 0.2s ease, opacity 0.2s ease';
            overlayRef.current.style.transform = '';
            overlayRef.current.style.opacity = '';
            setTimeout(() => { if (overlayRef.current) overlayRef.current.style.transition = ''; }, 220);
          }
        }
        return;
      }
      g.swipeStartY = null;
    };

    overlay.addEventListener('touchstart', onTouchStart, { passive: false });
    overlay.addEventListener('touchmove', onTouchMove, { passive: false });
    overlay.addEventListener('touchend', onTouchEnd, { passive: false });
    return () => {
      overlay.removeEventListener('touchstart', onTouchStart);
      overlay.removeEventListener('touchmove', onTouchMove);
      overlay.removeEventListener('touchend', onTouchEnd);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onMouseDown = (e) => {
    if (live.current.scale <= 1) return;
    e.preventDefault();
    mouseRef.current = { down: true, startX: e.clientX, startY: e.clientY, startOffset: { ...live.current.offset } };
    if (imgRef.current) imgRef.current.style.cursor = 'grabbing';
  };

  const onMouseMove = (e) => {
    if (!mouseRef.current.down) return;
    const dx = e.clientX - mouseRef.current.startX;
    const dy = e.clientY - mouseRef.current.startY;
    const no = clamp(mouseRef.current.startOffset.x + dx, mouseRef.current.startOffset.y + dy, live.current.scale);
    live.current = { ...live.current, offset: no };
    if (imgRef.current) {
      imgRef.current.style.transition = 'none';
      imgRef.current.style.transform = `translate(${no.x}px, ${no.y}px) scale(${live.current.scale})`;
    }
  };

  const onMouseUp = () => {
    if (!mouseRef.current.down) return;
    mouseRef.current.down = false;
    if (imgRef.current) imgRef.current.style.cursor = live.current.scale > 1 ? 'grab' : 'default';
  };

  return createPortal(
    <div
      ref={overlayRef}
      style={{ position: 'fixed', inset: 0, zIndex: 1100, background: 'rgba(0,0,0,0.92)', overflow: 'hidden', touchAction: 'none' }}
      onClick={e => e.target === e.currentTarget && live.current.scale <= 1 && onClose()}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onMouseLeave={onMouseUp}
    >
      {/* X button */}
      <button
        data-close-btn="true"
        onClick={onClose}
        style={{ position: 'absolute', top: 16, right: 16, zIndex: 2000, width: 44, height: 44, borderRadius: '50%', background: 'rgba(255,255,255,0.2)', color: '#fff', fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'all', touchAction: 'manipulation' }}
      >✕</button>

      {/* Tab buttons */}
      {images.length > 1 && (
        <div
          data-close-btn="true"
          style={{ position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 6, zIndex: 2000, pointerEvents: 'all', touchAction: 'manipulation' }}
        >
          {images.map((img, i) => (
            <button
              key={i}
              data-close-btn="true"
              onClick={() => setIdx(i)}
              style={{
                padding: '7px 20px', borderRadius: 22, fontSize: 14, fontWeight: 600, border: 'none', cursor: 'pointer', touchAction: 'manipulation',
                background: i === idx ? '#fff' : 'rgba(255,255,255,0.2)',
                color: i === idx ? '#111' : '#fff',
              }}
            >{img.label}</button>
          ))}
        </div>
      )}

      {/* Image */}
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <img
          ref={imgRef}
          src={images[idx].url}
          alt={images[idx].label}
          onLoad={onImgLoad}
          onMouseDown={onMouseDown}
          onDoubleClick={() => { const ns = live.current.scale > 1 ? 1 : 2.5; resetView(ns, { x: 0, y: 0 }, true); }}
          style={{
            maxWidth: '95vw', maxHeight: '90vh', objectFit: 'contain',
            transformOrigin: 'center center',
            willChange: 'transform',
            backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden',
            userSelect: 'none', touchAction: 'none',
          }}
        />
      </div>
    </div>,
    document.body
  );
}

// ─── File upload helper ───────────────────────────────────────────────────────
function FileUploadField({ label, value, onChange, onClear, onView, isUploading }) {
  return (
    <div className="form-group">
      <label className="form-label">{label}</label>
      <label style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        gap: 6, padding: '10px', background: 'var(--bg)', borderRadius: 8,
        cursor: isUploading ? 'not-allowed' : 'pointer',
        color: isUploading ? 'var(--primary)' : 'var(--text-3)',
        fontSize: 13, fontWeight: 600,
        border: `1.5px dashed ${isUploading ? 'var(--primary)' : 'var(--border)'}`,
        opacity: isUploading ? 0.8 : 1,
      }}>
        {isUploading ? '⏳ 업로드 중...' : value ? '📷 사진 변경' : '📷 사진 첨부'}
        <input type="file" accept="image/*" style={{ display: 'none' }} onChange={onChange} disabled={isUploading} />
      </label>
      {!isUploading && (
        <div style={{ position: 'relative', marginTop: 8, borderRadius: 8, border: '1.5px solid var(--border)', background: 'var(--bg)', minHeight: 120, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          {value ? (
            <>
              <img
                src={value}
                alt={label}
                style={{ width: '100%', maxHeight: 180, objectFit: 'contain', display: 'block', cursor: 'zoom-in' }}
                onClick={onView}
              />
              <button
                type="button"
                onClick={onClear}
                style={{ position: 'absolute', top: 6, right: 6, background: 'rgba(0,0,0,0.55)', color: '#fff', borderRadius: 20, padding: '2px 8px', fontSize: 12, fontWeight: 700 }}
              >
                ✕
              </button>
            </>
          ) : (
            <span style={{ fontSize: 13, color: 'var(--text-4)' }}>이미지 없음</span>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Calendar Date/Time Picker ────────────────────────────────────────────────
function TimeDrum({ values, selected, onChange }) {
  const ref = useRef(null);
  const timerRef = useRef(null);
  const ITEM_H = 44;
  const PADCOUNT = 2;
  const allItems = [...Array(PADCOUNT).fill(null), ...values, ...Array(PADCOUNT).fill(null)];

  useEffect(() => {
    const idx = values.indexOf(selected);
    if (ref.current && idx >= 0) ref.current.scrollTop = idx * ITEM_H;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleScroll = () => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (!ref.current) return;
      const idx = Math.round(ref.current.scrollTop / ITEM_H);
      const clamped = Math.min(values.length - 1, Math.max(0, idx));
      if (values[clamped] !== selected) onChange(values[clamped]);
    }, 100);
  };

  return (
    <div style={{ position: 'relative', width: 72, height: ITEM_H * (PADCOUNT * 2 + 1), overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: 4, right: 4, top: ITEM_H * PADCOUNT, height: ITEM_H, background: 'var(--primary-light)', border: '1.5px solid var(--primary)', borderRadius: 8, pointerEvents: 'none', zIndex: 1 }} />
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: ITEM_H * PADCOUNT, background: 'linear-gradient(to bottom, var(--surface) 30%, transparent)', pointerEvents: 'none', zIndex: 2 }} />
      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: ITEM_H * PADCOUNT, background: 'linear-gradient(to top, var(--surface) 30%, transparent)', pointerEvents: 'none', zIndex: 2 }} />
      <div ref={ref} onScroll={handleScroll} style={{ height: '100%', overflowY: 'scroll', scrollSnapType: 'y mandatory', scrollPaddingTop: ITEM_H * PADCOUNT }}>
        {allItems.map((v, i) => (
          <div key={i} style={{ height: ITEM_H, display: 'flex', alignItems: 'center', justifyContent: 'center', scrollSnapAlign: 'start', fontSize: 20, fontWeight: v === selected ? 700 : 400, color: v === selected ? 'var(--primary)' : 'var(--text-3)', userSelect: 'none' }}>
            {v !== null ? String(v).padStart(2, '0') : ''}
          </div>
        ))}
      </div>
    </div>
  );
}

function CalendarPicker({ date, time, showTime, onClose, onConfirm }) {
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  const initYear = date ? parseInt(date.slice(0,4)) : today.getFullYear();
  const initMonth = date ? parseInt(date.slice(5,7)) - 1 : today.getMonth();
  const initH = time ? parseInt(time.slice(0,2)) : 9;
  const initMin = time ? Math.round(parseInt(time.slice(3,5)) / 5) * 5 % 60 : 0;
  const [viewYear, setViewYear] = useState(initYear);
  const [viewMonth, setViewMonth] = useState(initMonth);
  const [selDate, setSelDate] = useState(date || '');
  const [selHour, setSelHour] = useState(initH);
  const [selMinute, setSelMinute] = useState(initMin);
  const WD = ['일','월','화','수','목','금','토'];
  const MO = ['1월','2월','3월','4월','5월','6월','7월','8월','9월','10월','11월','12월'];
  const hours = Array.from({length: 24}, (_, i) => i);
  const minutes = Array.from({length: 12}, (_, i) => i * 5);
  const prevMonth = () => { if (viewMonth === 0) { setViewYear(y => y-1); setViewMonth(11); } else setViewMonth(m => m-1); };
  const nextMonth = () => { if (viewMonth === 11) { setViewYear(y => y+1); setViewMonth(0); } else setViewMonth(m => m+1); };
  const firstDow = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth+1, 0).getDate();
  const cells = [...Array(firstDow).fill(null), ...Array.from({length: daysInMonth}, (_, i) => i+1)];
  const handleDayClick = (d) => setSelDate(`${viewYear}-${String(viewMonth+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`);
  const handleConfirm = () => {
    if (!selDate) return;
    onConfirm(selDate, showTime ? `${String(selHour).padStart(2,'0')}:${String(selMinute).padStart(2,'0')}` : '');
  };
  const fmtSel = () => {
    if (!selDate) return '날짜를 선택하세요';
    const [y, m, d] = selDate.split('-').map(Number);
    return `${y}년 ${m}월 ${d}일 (${WD[new Date(y, m-1, d).getDay()]})`;
  };
  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'flex-end' }} onClick={onClose}>
      <div style={{ width: '100%', background: 'var(--surface)', borderRadius: '20px 20px 0 0', paddingBottom: 'env(safe-area-inset-bottom,16px)', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
          <button onClick={onClose} style={{ fontSize: 16, color: 'var(--text-3)', background: 'none', border: 'none', cursor: 'pointer', padding: '4px 8px' }}>취소</button>
          <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-1)' }}>날짜{showTime ? '/시간' : ''} 선택</span>
          <button onClick={handleConfirm} style={{ fontSize: 16, color: selDate ? 'var(--primary)' : 'var(--text-4)', fontWeight: 700, background: 'none', border: 'none', cursor: selDate ? 'pointer' : 'default', padding: '4px 8px' }}>확인</button>
        </div>
        <div style={{ overflowY: 'auto', flex: 1 }}>
          <div style={{ padding: '14px 20px', background: 'var(--primary-light)', borderBottom: '1px solid var(--border)', textAlign: 'center' }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: selDate ? 'var(--primary)' : 'var(--text-4)' }}>{fmtSel()}</div>
            {showTime && <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--text-1)', marginTop: 4 }}>{String(selHour).padStart(2,'0')} : {String(selMinute).padStart(2,'0')}</div>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px' }}>
            <button onClick={prevMonth} style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--bg)', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--text-2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>‹</button>
            <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-1)' }}>{viewYear}년 {MO[viewMonth]}</span>
            <button onClick={nextMonth} style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--bg)', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--text-2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>›</button>
          </div>
          <div style={{ padding: '0 12px 16px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', marginBottom: 4 }}>
              {WD.map((wd, i) => <div key={wd} style={{ textAlign: 'center', fontSize: 12, fontWeight: 600, padding: '4px 0', color: i === 0 ? '#EF4444' : i === 6 ? '#3B82F6' : 'var(--text-3)' }}>{wd}</div>)}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 2 }}>
              {cells.map((d, i) => {
                if (!d) return <div key={`e${i}`} />;
                const dStr = `${viewYear}-${String(viewMonth+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
                const isSel = dStr === selDate;
                const isToday = dStr === todayStr;
                const dow = (firstDow + d - 1) % 7;
                return (
                  <div key={d} onClick={() => handleDayClick(d)} style={{ aspectRatio: '1', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', fontSize: 14, fontWeight: isSel || isToday ? 700 : 400, cursor: 'pointer', background: isSel ? 'var(--primary)' : isToday ? 'var(--primary-light)' : 'transparent', color: isSel ? '#fff' : isToday ? 'var(--primary)' : dow === 0 ? '#EF4444' : dow === 6 ? '#3B82F6' : 'var(--text-1)' }}>
                    {d}
                  </div>
                );
              })}
            </div>
          </div>
          {showTime && (
            <div style={{ borderTop: '1px solid var(--border)', padding: '16px 20px' }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-3)', textAlign: 'center', marginBottom: 12 }}>시간 선택</div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
                <TimeDrum values={hours} selected={selHour} onChange={setSelHour} />
                <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--text-2)' }}>:</div>
                <TimeDrum values={minutes} selected={selMinute} onChange={setSelMinute} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

function DateTimeField({ date, time, onDateChange, onTimeChange }) {
  const [open, setOpen] = useState(false);
  const fmtDisplay = () => {
    if (!date) return '날짜/시간 선택';
    const [y, m, d] = date.split('-').map(Number);
    const wd = ['일','월','화','수','목','금','토'][new Date(y, m-1, d).getDay()];
    return `${m}/${d}(${wd}) ${time || '09:00'}`;
  };
  return (
    <>
      <div className="form-input" onClick={() => setOpen(true)} style={{ cursor: 'pointer', color: date ? 'var(--text-1)' : 'var(--text-4)', minHeight: 42, display: 'flex', alignItems: 'center' }}>{fmtDisplay()}</div>
      {open && <CalendarPicker date={date} time={time} showTime onClose={() => setOpen(false)} onConfirm={(d, t) => { onDateChange(d); onTimeChange(t); setOpen(false); }} />}
    </>
  );
}

function DateOnlyField({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const fmtDisplay = () => {
    if (!value) return '날짜 선택';
    const [y, m, d] = value.split('-').map(Number);
    const wd = ['일','월','화','수','목','금','토'][new Date(y, m-1, d).getDay()];
    return `${y}.${String(m).padStart(2,'0')}.${String(d).padStart(2,'0')} (${wd})`;
  };
  return (
    <>
      <div className="form-input" onClick={() => setOpen(true)} style={{ cursor: 'pointer', color: value ? 'var(--text-1)' : 'var(--text-4)', minHeight: 42, display: 'flex', alignItems: 'center' }}>{fmtDisplay()}</div>
      {open && <CalendarPicker date={value} showTime={false} onClose={() => setOpen(false)} onConfirm={(d) => { onChange(d); setOpen(false); }} />}
    </>
  );
}

// ─── Site Modal (edit / add) ─────────────────────────────────────────────────
function SiteModal({ site, companies, defaultCompany, onClose, onSave }) {
  const { uploadSiteImage } = useData();
  const defaultStatus = STATUS_OPTIONS[0];
  const [form, setForm] = useState(site ? {
    ...site,
    measureTime: site.measureTime || '09:00',
    constructTime: site.constructTime || '09:00',
    notifyMeasureDayBefore:   site.notifyMeasureDayBefore   ?? true,
    notifyMeasureHourBefore:  site.notifyMeasureHourBefore  ?? false,
    notifyConstructDayBefore: site.notifyConstructDayBefore ?? true,
    notifyConstructHourBefore:site.notifyConstructHourBefore ?? false,
  } : {
    companyName: defaultCompany || (companies[0]?.name || ''),
    siteName: '', address: '',
    measureDate: '', constructDate: '', collectDate: '',
    measureTime: '09:00', constructTime: '09:00',
    contractAmount: '', collectedAmount: '',
    status: defaultStatus, memo: '',
    measureImageUrl: '', quoteImageUrl: '',
    notifyMeasureDayBefore: true, notifyMeasureHourBefore: false,
    notifyConstructDayBefore: true, notifyConstructHourBefore: false,
  });
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const [uploading, setUploading] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [viewer, setViewer] = useState(null);

  const openViewer = (url) => {
    const images = [
      form.measureImageUrl && { url: form.measureImageUrl, label: '실측지' },
      form.quoteImageUrl && { url: form.quoteImageUrl, label: '견적서' },
    ].filter(Boolean);
    const startIndex = Math.max(0, images.findIndex(img => img.url === url));
    setViewer({ images, startIndex });
  };

  const siteIdRef = useRef(site?.id || `new_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

  const handleFile = async (e, field) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';
    setUploadError('');
    setUploading(n => n + 1);
    try {
      const url = await uploadSiteImage(siteIdRef.current, field, file);
      set(field, url);
    } catch {
      setUploadError('파일 업로드에 실패했습니다. 다시 시도해주세요.');
    } finally {
      setUploading(n => n - 1);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (uploading > 0) return;
    if (!form.companyName) return alert('업체를 선택하세요');
    if (!form.siteName.trim()) return alert('현장명을 입력하세요');
    const payload = {
      ...form,
      contractAmount: Number(form.contractAmount) || 0,
      collectedAmount: Number(form.collectedAmount) || 0,
    };
    if (!site) payload._siteId = siteIdRef.current;
    onSave(payload);
  };

  return (
    <>
      <SwipeableModal onClose={onClose}>
        <div className="modal-header">
          <span className="modal-title">{site ? '현장 수정' : '현장 추가'}</span>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="form-group">
              <label className="form-label">업체 *</label>
              <select className="form-input" value={form.companyName} onChange={e => set('companyName', e.target.value)}>
                {companies.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">현장명 *</label>
              <input className="form-input" value={form.siteName} onChange={e => set('siteName', e.target.value)} placeholder="현장명 입력" />
            </div>
            <div className="form-group">
              <label className="form-label">상태</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                {STATUS_OPTIONS.map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => set('status', s)}
                    style={{
                      padding: '8px 4px', borderRadius: 8, fontSize: 13, fontWeight: 600,
                      background: form.status === s ? (STATUS_STYLE[s]?.bg || 'var(--primary-light)') : 'var(--bg)',
                      color: form.status === s ? (STATUS_STYLE[s]?.color || 'var(--primary)') : 'var(--text-3)',
                      border: `2px solid ${form.status === s ? (STATUS_STYLE[s]?.color || 'var(--primary)') : 'transparent'}`,
                      transition: 'all 0.15s',
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">주소</label>
              <input className="form-input" value={form.address} onChange={e => set('address', e.target.value)} placeholder="현장 주소" />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">실측일</label>
                <DateTimeField date={form.measureDate} time={form.measureTime} onDateChange={v => set('measureDate', v)} onTimeChange={v => set('measureTime', v)} />
              </div>
              <div className="form-group">
                <label className="form-label">시공일</label>
                <DateTimeField date={form.constructDate} time={form.constructTime} onDateChange={v => set('constructDate', v)} onTimeChange={v => set('constructTime', v)} />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">수금 예정일</label>
              <DateOnlyField value={form.collectDate} onChange={v => set('collectDate', v)} />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">계약금액 (원)</label>
                <input className="form-input" type="number" value={form.contractAmount} onChange={e => set('contractAmount', e.target.value)} placeholder="0" />
              </div>
              <div className="form-group">
                <label className="form-label">수금액 (원)</label>
                <input className="form-input" type="number" value={form.collectedAmount} onChange={e => set('collectedAmount', e.target.value)} placeholder="0" />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">메모</label>
              <textarea className="form-input" value={form.memo} onChange={e => set('memo', e.target.value)} placeholder="메모" rows={2} style={{ resize: 'none' }} />
            </div>
            <div className="form-group">
              <label className="form-label">알림 설정</label>
              <div style={{ background: 'var(--bg)', borderRadius: 10, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-3)', marginBottom: 6 }}>실측일</div>
                  <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13, color: 'var(--text-2)' }}>
                      <input type="checkbox" checked={!!form.notifyMeasureDayBefore} onChange={e => set('notifyMeasureDayBefore', e.target.checked)} style={{ width: 16, height: 16, accentColor: 'var(--primary)', cursor: 'pointer' }} />
                      하루 전 오후 9시
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13, color: 'var(--text-2)' }}>
                      <input type="checkbox" checked={!!form.notifyMeasureHourBefore} onChange={e => set('notifyMeasureHourBefore', e.target.checked)} style={{ width: 16, height: 16, accentColor: 'var(--primary)', cursor: 'pointer' }} />
                      1시간 전
                    </label>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-3)', marginBottom: 6 }}>시공일</div>
                  <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13, color: 'var(--text-2)' }}>
                      <input type="checkbox" checked={!!form.notifyConstructDayBefore} onChange={e => set('notifyConstructDayBefore', e.target.checked)} style={{ width: 16, height: 16, accentColor: 'var(--primary)', cursor: 'pointer' }} />
                      하루 전 오후 9시
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13, color: 'var(--text-2)' }}>
                      <input type="checkbox" checked={!!form.notifyConstructHourBefore} onChange={e => set('notifyConstructHourBefore', e.target.checked)} style={{ width: 16, height: 16, accentColor: 'var(--primary)', cursor: 'pointer' }} />
                      1시간 전
                    </label>
                  </div>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <div style={{ flex: 1 }}>
                <FileUploadField
                  label="실측지"
                  value={form.measureImageUrl}
                  onChange={e => handleFile(e, 'measureImageUrl')}
                  onClear={() => set('measureImageUrl', '')}
                  onView={() => openViewer(form.measureImageUrl)}
                  isUploading={uploading > 0}
                />
              </div>
              <div style={{ flex: 1 }}>
                <FileUploadField
                  label="견적서"
                  value={form.quoteImageUrl}
                  onChange={e => handleFile(e, 'quoteImageUrl')}
                  onClear={() => set('quoteImageUrl', '')}
                  onView={() => openViewer(form.quoteImageUrl)}
                  isUploading={uploading > 0}
                />
              </div>
            </div>
            {uploadError && (
              <div style={{ fontSize: 13, color: 'var(--red)', marginTop: -8 }}>{uploadError}</div>
            )}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={onClose}>취소</button>
            <button
              type="submit"
              className="btn btn-primary"
              style={{ flex: 2, opacity: uploading > 0 ? 0.6 : 1 }}
              disabled={uploading > 0}
            >
              {uploading > 0 ? '업로드 중...' : '저장'}
            </button>
          </div>
        </form>
      </SwipeableModal>
      {viewer && (
        <ImageViewer
          images={viewer.images}
          startIndex={viewer.startIndex}
          onClose={() => setViewer(null)}
        />
      )}
    </>
  );
}

// ─── Company Modal ────────────────────────────────────────────────────────────
function CompanyModal({ company, onClose, onSave }) {
  const [form, setForm] = useState(company || { name: '', contact: '', phone: '', address: '', memo: '' });
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return alert('업체명을 입력하세요');
    onSave(form);
  };
  return (
    <SwipeableModal onClose={onClose}>
      <div className="modal-header">
        <span className="modal-title">{company ? '업체 수정' : '업체 추가'}</span>
        <button className="modal-close" onClick={onClose}>✕</button>
      </div>
      <form onSubmit={handleSubmit}>
        <div className="modal-body">
          <div className="form-group">
            <label className="form-label">업체명 *</label>
            <input className="form-input" value={form.name} onChange={e => set('name', e.target.value)} placeholder="업체명 입력" />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">담당자</label>
              <input className="form-input" value={form.contact} onChange={e => set('contact', e.target.value)} placeholder="이름" />
            </div>
            <div className="form-group">
              <label className="form-label">연락처</label>
              <input className="form-input" value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="010-0000-0000" type="tel" />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">주소</label>
            <input className="form-input" value={form.address} onChange={e => set('address', e.target.value)} placeholder="주소 입력" />
          </div>
          <div className="form-group">
            <label className="form-label">메모</label>
            <textarea className="form-input" value={form.memo} onChange={e => set('memo', e.target.value)} placeholder="메모" rows={3} style={{ resize: 'none' }} />
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={onClose}>취소</button>
          <button type="submit" className="btn btn-primary" style={{ flex: 2 }}>저장</button>
        </div>
      </form>
    </SwipeableModal>
  );
}

function DeleteConfirmModal({ text, onClose, onConfirm }) {
  return (
    <SwipeableModal onClose={onClose}>
      <div className="delete-confirm">
        <div className="delete-confirm-icon">🗑</div>
        <div className="delete-confirm-text">정말 삭제하시겠어요?</div>
        <div className="delete-confirm-sub" style={{ margin: '6px 0 20px' }}>{text}</div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-secondary" style={{ flex: 1 }} onClick={onClose}>취소</button>
          <button className="btn btn-danger" style={{ flex: 1 }} onClick={onConfirm}>삭제</button>
        </div>
      </div>
    </SwipeableModal>
  );
}

// ─── Site Detail Modal ────────────────────────────────────────────────────────
function SiteDetailModal({ site, onClose, onEdit }) {
  const [viewer, setViewer] = useState(null);

  const openViewer = (startUrl) => {
    const images = [
      site.measureImageUrl && { url: site.measureImageUrl, label: '실측지' },
      site.quoteImageUrl   && { url: site.quoteImageUrl,   label: '견적서' },
    ].filter(Boolean);
    const startIndex = Math.max(0, images.findIndex(img => img.url === startUrl));
    setViewer({ images, startIndex });
  };

  return (
    <>
      <SwipeableModal onClose={onClose}>
        <div className="modal-header">
          <span className="modal-title">현장 상세</span>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <span style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-1)' }}>{site.siteName}</span>
            <StatusBadge status={site.status} />
          </div>
          <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--primary)' }}>{site.companyName}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {site.measureDate && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                <span style={{ color: 'var(--text-3)' }}>실측일</span>
                <span style={{ color: 'var(--text-1)', fontWeight: 500 }}>{fmtDate(site.measureDate)}</span>
              </div>
            )}
            {site.constructDate && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                <span style={{ color: 'var(--text-3)' }}>시공일</span>
                <span style={{ color: 'var(--text-1)', fontWeight: 500 }}>{fmtDate(site.constructDate)}</span>
              </div>
            )}
            {site.collectDate && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                <span style={{ color: 'var(--text-3)' }}>수금예정일</span>
                <span style={{ color: 'var(--text-1)', fontWeight: 500 }}>{fmtDate(site.collectDate)}</span>
              </div>
            )}
            {Number(site.contractAmount) > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                <span style={{ color: 'var(--text-3)' }}>계약금액</span>
                <span style={{ color: 'var(--text-1)', fontWeight: 500 }}>{Number(site.contractAmount).toLocaleString()}원</span>
              </div>
            )}
            {Number(site.collectedAmount) > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                <span style={{ color: 'var(--text-3)' }}>수금액</span>
                <span style={{ color: 'var(--text-1)', fontWeight: 500 }}>{Number(site.collectedAmount).toLocaleString()}원</span>
              </div>
            )}
            {site.address && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14 }}>
                <span style={{ color: 'var(--text-3)' }}>주소</span>
                <span style={{ color: 'var(--text-2)' }}>{site.address}</span>
              </div>
            )}
            {site.memo && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14 }}>
                <span style={{ color: 'var(--text-3)' }}>메모</span>
                <span style={{ color: 'var(--text-2)', whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 16 }}>{site.memo}</span>
              </div>
            )}
          </div>
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-3)' }}>첨부 파일</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {(['measureImageUrl', 'quoteImageUrl']).map((field) => {
                const url = site[field];
                const label = field === 'measureImageUrl' ? '실측지' : '견적서';
                return url ? (
                  <div key={field} style={{ flex: 1, position: 'relative', cursor: 'pointer', borderRadius: 8, overflow: 'hidden', background: 'var(--bg)' }} onClick={() => openViewer(url)}>
                    <img src={url} alt={label} style={{ width: '100%', height: 110, objectFit: 'contain', display: 'block' }} />
                    <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: 'rgba(0,0,0,0.45)', color: '#fff', fontSize: 11, fontWeight: 700, textAlign: 'center', padding: '4px 0' }}>{label}</div>
                  </div>
                ) : (
                  <div key={field} style={{ flex: 1, height: 110, borderRadius: 8, border: '1.5px dashed var(--border)', background: 'var(--bg)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-4)' }}>{label}</span>
                    <span style={{ fontSize: 12, color: 'var(--text-4)' }}>이미지 없음</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" style={{ flex: 1 }} onClick={onClose}>닫기</button>
          <button className="btn btn-primary" style={{ flex: 2 }} onClick={onEdit}>수정</button>
        </div>
      </SwipeableModal>
      {viewer && (
        <ImageViewer images={viewer.images} startIndex={viewer.startIndex} onClose={() => setViewer(null)} />
      )}
    </>
  );
}

// ─── Site Row ─────────────────────────────────────────────────────────────────
function SiteRow({ site, onTap, onStatusChange, showBorder }) {
  const done = isCompletedSite(site);
  const sStyle = STATUS_STYLE[site.status] || STATUS_STYLE['대기'];
  return (
    <div
      style={{ display: 'flex', alignItems: 'flex-end', gap: 10, padding: '12px 16px', borderBottom: showBorder ? '1px solid var(--border)' : 'none', background: 'var(--surface)', opacity: done ? 0.6 : 1, cursor: 'pointer' }}
      onClick={onTap}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <span style={{ fontSize: 16, fontWeight: 600, color: done ? 'var(--text-3)' : 'var(--text-1)', textDecoration: done ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}>
          {site.siteName}
        </span>
        <div style={{ fontSize: 14, marginTop: 3, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {site.measureDate && <span style={{ color: '#34D399' }}>{`실측 ${fmtDate(site.measureDate)}`}</span>}
          {site.constructDate && <span style={{ color: '#FB923C' }}>{`시공 ${fmtDate(site.constructDate)}`}</span>}
        </div>
      </div>
      {onStatusChange ? (
        <select
          value={site.status || STATUS_OPTIONS[0]}
          onClick={e => e.stopPropagation()}
          onChange={e => { e.stopPropagation(); onStatusChange(e.target.value); }}
          style={{ fontSize: 12, fontWeight: 700, padding: '0 6px', height: 30, borderRadius: 5, background: sStyle.bg, color: sStyle.color, border: `1px solid ${sStyle.color}`, cursor: 'pointer', flexShrink: 0, width: 80 }}
        >
          {STATUS_OPTIONS.map(st => <option key={st} value={st}>{st}</option>)}
        </select>
      ) : (
        <StatusBadge status={site.status} />
      )}
    </div>
  );
}

// ─── Main Sites Page ──────────────────────────────────────────────────────────
export default function Sites() {
  const { companies, sites, todos, addCompany, updateCompany, deleteCompany, addSite, updateSite, deleteSite, addTodo, toggleTodo, deleteTodo, refresh } = useData();
  const location = useLocation();
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(null);
  const [expandedDone, setExpandedDone] = useState({});
  const handledSiteIdRef = useRef(null);

  useEffect(() => {
    const filter = location.state?.companyFilter;
    if (filter) setSearch(filter);
  }, [location.state?.companyFilter]);

  useEffect(() => {
    if (location.pathname !== '/sites') setSearch('');
  }, [location.pathname]);

  useEffect(() => {
    const siteId = location.state?.openSiteId;
    if (!siteId || siteId === handledSiteIdRef.current || sites.length === 0) return;
    const site = sites.find(s => s.id === siteId);
    if (site) {
      handledSiteIdRef.current = siteId;
      setModal({ type: 'viewSite', site });
    }
  }, [location.state?.openSiteId, sites]);

  useEffect(() => {
    const siteId = location.state?.editSiteId;
    if (!siteId || siteId === handledSiteIdRef.current || sites.length === 0) return;
    const site = sites.find(s => s.id === siteId);
    if (site) {
      handledSiteIdRef.current = siteId;
      setModal({ type: 'editSite', site });
    }
  }, [location.state?.editSiteId, sites]);

  const closeModal = () => setModal(null);

  const handleSaveCompany = (form) => {
    if (modal?.company) updateCompany({ ...form, id: modal.company.id });
    else addCompany(form);
    closeModal();
  };

  const handleSaveSite = (form) => {
    if (modal?.site) updateSite({ ...form, id: modal.site.id });
    else addSite(form);
    closeModal();
  };

  // Sites 전용: 시공완료/수금완료도 완료로 처리 (Dashboard의 isCompletedSite와 별개)
  const isSiteDone = (site) =>
    isCompletedSite(site) || site.status === '시공완료';

  // 진행중 현장의 실측일 기준으로만 업체 정렬 (완료 현장 제외)
  const getCompanyEarliestDate = (companyName) => {
    const companySites = sites.filter(s => s.companyName === companyName && !isSiteDone(s));
    const measureDates = companySites.map(s => s.measureDate).filter(Boolean);
    if (measureDates.length) return measureDates.sort()[0];
    const constructDates = companySites.map(s => s.constructDate).filter(Boolean);
    if (constructDates.length) return constructDates.sort()[0];
    return null;
  };

  const visibleCompanies = companies.filter(c => {
    if (!search) return true;
    const q = search.toLowerCase();
    return c.name.toLowerCase().includes(q) || sites.some(s => s.companyName === c.name && s.siteName.toLowerCase().includes(q));
  }).sort((a, b) => {
    const dateA = getCompanyEarliestDate(a.name) || '9999-99-99';
    const dateB = getCompanyEarliestDate(b.name) || '9999-99-99';
    return dateA.localeCompare(dateB);
  });

  return (
    <PullToRefresh onRefresh={refresh}>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="page-title">현장 관리</div>
        </div>
        <div style={{ marginTop: 12 }}>
          <div className="search-box">
            <span className="search-icon">🔍</span>
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="업체명, 현장명 검색"
              style={search ? { paddingRight: 40 } : undefined}
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', width: 24, height: 24, borderRadius: '50%', background: 'var(--border)', color: 'var(--text-3)', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </div>

      <div style={{ padding: '0 16px' }}>
        {visibleCompanies.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">🏗</div>
            <div className="empty-text">등록된 업체가 없습니다</div>
          </div>
        ) : (
          visibleCompanies.map(company => {
            const q = search.toLowerCase();
            const allSites = sites.filter(s => s.companyName === company.name);
            const filtered = search
              ? allSites.filter(s => s.siteName.toLowerCase().includes(q) || company.name.toLowerCase().includes(q))
              : allSites;

            const activeSites = filtered.filter(s => !isSiteDone(s))
              .sort((a, b) => {
                const dateA = a.measureDate || a.constructDate || '9999-99-99';
                const dateB = b.measureDate || b.constructDate || '9999-99-99';
                return dateA.localeCompare(dateB);
              });
            const doneSites   = filtered.filter(s =>  isSiteDone(s))
              .sort((a, b) => (a.measureDate || '9999-99-99').localeCompare(b.measureDate || '9999-99-99'));
            const showDone    = expandedDone[company.id];

            return (
              <div key={company.id} style={{ marginBottom: 24 }}>
                {/* Company header */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <div>
                    <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-1)' }}>{company.name}</span>
                    {company.contact && (
                      <span style={{ fontSize: 12, color: 'var(--text-3)', marginLeft: 8 }}>
                        {company.contact}
                        {company.phone && <> · <a href={`tel:${company.phone}`} style={{ color: 'var(--primary)', textDecoration: 'none' }}>{company.phone}</a></>}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button onClick={() => setModal({ type: 'editCompany', company })} style={{ fontSize: 12, color: 'var(--text-3)', padding: '4px 8px', background: 'var(--bg)', borderRadius: 6 }}>수정</button>
                    <button onClick={() => setModal({ type: 'deleteCompany', company })} style={{ fontSize: 12, color: 'var(--red)', padding: '4px 8px', background: 'var(--red-light)', borderRadius: 6 }}>삭제</button>
                  </div>
                </div>

                {/* Active sites */}
                <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-lg)', overflow: 'hidden', boxShadow: 'var(--shadow-sm)' }}>
                  {activeSites.length === 0 && doneSites.length === 0 ? (
                    <div style={{ padding: '14px 16px', color: 'var(--text-4)', fontSize: 13, textAlign: 'center' }}>현장이 없습니다</div>
                  ) : (
                    activeSites.map((site, idx) => (
                      <SwipeableItem key={site.id} onDelete={() => setModal({ type: 'deleteSite', site })}>
                        <SiteRow
                          site={site}
                          onTap={() => setModal({ type: 'viewSite', site })}
                          onStatusChange={st => updateSite({ ...site, status: st })}
                          showBorder={idx < activeSites.length - 1 || doneSites.length > 0}
                        />
                      </SwipeableItem>
                    ))
                  )}

                  {/* Completed collapse section */}
                  {doneSites.length > 0 && (
                    <>
                      <button
                        onClick={() => setExpandedDone(prev => ({ ...prev, [company.id]: !showDone }))}
                        style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', padding: '10px 16px', fontSize: 13, fontWeight: 600, color: 'var(--text-3)', borderTop: '1px solid var(--border)', background: 'var(--bg)' }}
                      >
                        <span style={{ display: 'inline-block', transform: showDone ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 0.2s', fontSize: 11 }}>▼</span>
                        완료됨 {doneSites.length}개
                      </button>
                      {showDone && doneSites.map((site, idx) => (
                        <SwipeableItem key={site.id} onDelete={() => setModal({ type: 'deleteSite', site })}>
                          <SiteRow
                            site={site}
                            onTap={() => setModal({ type: 'viewSite', site })}
                            onStatusChange={st => updateSite({ ...site, status: st })}
                            showBorder={idx < doneSites.length - 1}
                          />
                        </SwipeableItem>
                      ))}
                    </>
                  )}

                  {/* Add site */}
                  <button
                    onClick={() => setModal({ type: 'addSite', company })}
                    style={{ width: '100%', padding: '11px 16px', fontSize: 13, fontWeight: 600, color: 'var(--primary)', background: 'var(--primary-light)', textAlign: 'center', borderTop: '1px solid var(--border)' }}
                  >
                    + 현장 추가
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <button className="fab" onClick={() => setModal({ type: 'addCompany' })}>+</button>

      {/* Modals */}
      {modal?.type === 'addCompany' && <CompanyModal onClose={closeModal} onSave={handleSaveCompany} />}
      {modal?.type === 'editCompany' && <CompanyModal company={modal.company} onClose={closeModal} onSave={handleSaveCompany} />}
      {modal?.type === 'deleteCompany' && (
        <DeleteConfirmModal text={`'${modal.company.name}' 업체와 관련 현장이 모두 삭제됩니다`} onClose={closeModal} onConfirm={() => { deleteCompany(modal.company.id); closeModal(); }} />
      )}
      {modal?.type === 'viewSite' && (
        <SiteDetailModal
          site={modal.site}
          onClose={closeModal}
          onEdit={() => setModal({ type: 'editSite', site: modal.site })}
        />
      )}
      {modal?.type === 'addSite' && (
        <SiteModal companies={companies} defaultCompany={modal.company?.name} onClose={closeModal} onSave={handleSaveSite} />
      )}
      {modal?.type === 'editSite' && (
        <SiteModal site={modal.site} companies={companies} onClose={closeModal} onSave={handleSaveSite} />
      )}
      {modal?.type === 'deleteSite' && (
        <DeleteConfirmModal text={`'${modal.site.siteName}' 현장이 삭제됩니다`} onClose={closeModal} onConfirm={() => { deleteSite(modal.site.id); closeModal(); }} />
      )}
    </PullToRefresh>
  );
}
