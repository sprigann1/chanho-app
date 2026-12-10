import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import SwipeableModal from '../components/SwipeableModal';
import { useData } from '../context/DataContext';
import PullToRefresh from '../components/PullToRefresh';
import SwipeableItem from '../components/SwipeableItem';
import { fmtDate, fmtDateTime, toLocalDateStr, fmtTime } from '../utils/date';
import { SACHUM_OPTIONS, SACHUM_STYLE, TEAM_OPTIONS, teamStyle, getImageList, getSiteImages, hasASContent, AS_COLOR, AS_DONE, OWNER_OPTIONS, OWNER_STYLE } from '../utils/siteFields';
import { readQuoteAmount } from '../utils/readQuote';
import Dropdown from '../components/Dropdown';

// ─── Status config ────────────────────────────────────────────────────────────
export const STATUS_OPTIONS = ['실측예정', '견적완료', '시공예정', '시공완료', '수금완료', 'AS완료'];

// 기존 데이터에 남아있는 상태값(예: 실측완료)도 선택지에 표시해 값이 바뀌지 않도록 함
export function statusOptionsFor(current) {
  return current && !STATUS_OPTIONS.includes(current) ? [...STATUS_OPTIONS, current] : STATUS_OPTIONS;
}

export const STATUS_STYLE = {
  '실측예정': { bg: '#EFF6FF', color: '#3B82F6' },
  '견적완료': { bg: '#F5F3FF', color: '#A78BFA' },
  '시공예정': { bg: '#FFF7ED', color: '#FB923C' },
  '시공완료': { bg: '#CCFBF1', color: '#0D9488' },
  '수금완료': { bg: '#FEF3C7', color: '#D97706' },
  'AS완료':   { bg: '#DCFCE7', color: '#16A34A' },
  // legacy (old data)
  '실측완료': { bg: '#E0F2FE', color: '#0EA5E9' },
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
  return site.status === '수금완료' || site.status === '완료' || site.status === 'AS완료';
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
          style={{ position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 6, width: 'max-content', maxWidth: 'calc(100vw - 140px)', zIndex: 2000, pointerEvents: 'all', touchAction: 'manipulation' }}
        >
          {images.map((img, i) => (
            <button
              key={i}
              data-close-btn="true"
              onClick={() => setIdx(i)}
              style={{
                padding: images.length > 2 ? '6px 12px' : '7px 20px', borderRadius: 22, fontSize: images.length > 2 ? 13 : 14, fontWeight: 600, border: 'none', cursor: 'pointer', touchAction: 'manipulation',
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

// ─── Multi image upload field ─────────────────────────────────────────────────
function MultiImageField({ label, urls, onAdd, onRemove, onView, isUploading, columns = 4 }) {
  return (
    <div className="form-group" style={{ minWidth: 0 }}>
      <label className="form-label">
        {label}
        {urls.length > 0 && <span style={{ color: 'var(--text-3)', fontWeight: 500, marginLeft: 4 }}>({urls.length})</span>}
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, 1fr)`, gap: 6 }}>
        {urls.map((url, i) => (
          <div key={`${url}-${i}`} style={{ position: 'relative', aspectRatio: '3 / 4', borderRadius: 8, overflow: 'hidden', background: 'var(--bg)', border: '1.5px solid var(--border)' }}>
            <img
              src={url}
              alt={`${label} ${i + 1}`}
              onClick={() => onView(url)}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', cursor: 'zoom-in' }}
            />
            <button
              type="button"
              onClick={() => onRemove(i)}
              aria-label={`${label} ${i + 1} 삭제`}
              style={{ position: 'absolute', top: 4, right: 4, width: 24, height: 24, background: 'rgba(0,0,0,0.6)', color: '#fff', borderRadius: '50%', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              ✕
            </button>
          </div>
        ))}
        <label style={{
          aspectRatio: '3 / 4', borderRadius: 8,
          border: `1.5px dashed ${isUploading ? 'var(--primary)' : 'var(--border)'}`,
          background: 'var(--bg)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
          cursor: isUploading ? 'not-allowed' : 'pointer',
          color: isUploading ? 'var(--primary)' : 'var(--text-3)', fontSize: 12, fontWeight: 600, textAlign: 'center',
        }}>
          <span style={{ fontSize: 22, lineHeight: 1 }}>{isUploading ? '⏳' : '+'}</span>
          {isUploading ? '업로드 중' : '사진 추가'}
          <input type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={onAdd} disabled={isUploading} />
        </label>
      </div>
    </div>
  );
}

// ─── 날짜/시간 선택 (한 줄 간단 입력) ──────────────────────────────────────────
const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토'];
// 06:00 ~ 21:30, 30분 단위
const TIME_OPTIONS = Array.from({ length: 32 }, (_, i) => {
  const h = 6 + Math.floor(i / 2);
  return `${String(h).padStart(2, '0')}:${i % 2 ? '30' : '00'}`;
});

function timeLabel(t) {
  const [h, m] = t.split(':').map(Number);
  const period = h < 12 ? '오전' : '오후';
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${period} ${h12}:${String(m).padStart(2, '0')}`;
}

export function ScheduleField({ date, time, onDateChange, onTimeChange }) {
  const t = time || '09:00';
  // 기존 데이터에 목록에 없는 시간(예: 09:15)이 있으면 그대로 유지되도록 선택지에 추가
  const options = TIME_OPTIONS.includes(t) ? TIME_OPTIONS : [...TIME_OPTIONS, t].sort();
  const dow = date ? WEEKDAY_KO[new Date(`${date}T00:00:00`).getDay()] : '';
  const fieldStyle = { minHeight: 44, fontSize: 16, padding: '0 10px' };

  return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
      <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
        <input
          type="date"
          className="form-input"
          value={date || ''}
          onChange={e => onDateChange(e.target.value)}
          style={{ ...fieldStyle, width: '100%' }}
        />
        {date && (
          <span style={{ position: 'absolute', right: 38, top: '50%', transform: 'translateY(-50%)', fontSize: 13, fontWeight: 700, color: dow === '일' ? 'var(--red)' : dow === '토' ? 'var(--primary)' : 'var(--text-3)', pointerEvents: 'none' }}>
            {dow}
          </span>
        )}
      </div>
      <select
        className="form-input"
        value={t}
        onChange={e => onTimeChange(e.target.value)}
        disabled={!date}
        style={{ ...fieldStyle, width: 112, flex: 'none', opacity: date ? 1 : 0.5 }}
        aria-label="시간"
      >
        {options.map(o => <option key={o} value={o}>{timeLabel(o)}</option>)}
      </select>
      {date && (
        <button
          type="button"
          onClick={() => onDateChange('')}
          aria-label="날짜 지우기"
          style={{ width: 36, height: 44, borderRadius: 8, fontSize: 14, fontWeight: 700, color: 'var(--text-3)', background: 'var(--bg)', flexShrink: 0 }}
        >
          ✕
        </button>
      )}
    </div>
  );
}

// ─── Option chip group (사춤현황 / 시공팀) ─────────────────────────────────────
function ChipGroup({ options, value, onChange, styleFor, columns = 3 }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, 1fr)`, gap: 6 }}>
      {options.map(opt => {
        const active = value === opt;
        const st = styleFor(opt);
        return (
          <button
            key={opt}
            type="button"
            onClick={() => onChange(active ? '' : opt)}
            style={{
              padding: '8px 4px', borderRadius: 8, fontSize: 13, fontWeight: 600,
              background: active ? st.bg : 'var(--bg)',
              color: active ? st.color : 'var(--text-3)',
              border: `2px solid ${active ? st.color : 'transparent'}`,
              transition: 'all 0.15s',
            }}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}

// ─── Site Modal (edit / add) ─────────────────────────────────────────────────
export function SiteModal({ site, companies, defaultCompany, onClose, onSave }) {
  const { uploadSiteImage } = useData();
  const defaultStatus = STATUS_OPTIONS[0];
  const [form, setForm] = useState(site ? {
    ...site,
    measureTime: site.measureTime || '09:00',
    constructTime: site.constructTime || '09:00',
    sachumStatus: site.sachumStatus || '',
    constructTeam: site.constructTeam || '',
    asContent: site.asContent || '',
    asDate: site.asDate || '',
    asTime: site.asTime || '09:00',
    asStatus: site.asStatus || '',
    commissionBase: site.commissionBase ?? '',
    measureImageUrls: getImageList(site, 'measure'),
    quoteImageUrls: getImageList(site, 'quote'),
  } : {
    companyName: defaultCompany || (companies[0]?.name || ''),
    siteName: '',
    measureDate: '', constructDate: '',
    measureTime: '09:00', constructTime: '09:00',
    contractAmount: '', collectedAmount: '',
    status: defaultStatus, asContent: '', asDate: '', asTime: '09:00', asStatus: '',
    sachumStatus: '', constructTeam: '',
    commissionBase: '',
    measureImageUrls: [], quoteImageUrls: [],
  });
  // 처음 열었을 때의 값 — 저장 시 실제로 바뀐 항목만 골라내는 기준
  const initialFormRef = useRef(form);
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const [uploading, setUploading] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [viewer, setViewer] = useState(null);
  const [reading, setReading] = useState(false);
  const [readInfo, setReadInfo] = useState(null); // { ok, text }
  const formRef = useRef(form);
  formRef.current = form;
  const [autoRead, setAutoRead] = useState(false);

  // 견적서에서 커미션 기준금액 읽기 (부가세 제외 − 양중비 − 철거)
  const readCommissionBase = async () => {
    const urls = formRef.current.quoteImageUrls;
    if (!urls?.length) return;
    setReading(true);
    setReadInfo(null);
    try {
      const r = await readQuoteAmount(urls);
      setForm(p => ({
        ...p,
        commissionBase: r.commissionBase,
        // 수금액이 비어 있을 때만 견적 합계(양중비·철거 포함, 부가세 제외)를 채움
        collectedAmount: Number(p.collectedAmount) > 0 ? p.collectedAmount : r.supplyTotal,
      }));
      setReadInfo({
        ok: true,
        text: `공급가 ${r.supplyTotal.toLocaleString()}원${r.ladderAmount ? ` − 양중비 ${r.ladderAmount.toLocaleString()}원` : ''}${r.demolitionAmount ? ` − 철거 ${r.demolitionAmount.toLocaleString()}원` : ''} = ${r.commissionBase.toLocaleString()}원`,
      });
    } catch (err) {
      setReadInfo({ ok: false, text: err.message || '견적서를 읽지 못했습니다' });
    } finally {
      setReading(false);
    }
  };
  const statusOptions = statusOptionsFor(site?.status);

  const openViewer = (url) => {
    const images = getSiteImages(form);
    const startIndex = Math.max(0, images.findIndex(img => img.url === url));
    setViewer({ images, startIndex });
  };

  const siteIdRef = useRef(site?.id || `new_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

  const handleFiles = async (e, kind) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setUploadError('');
    setUploading(n => n + 1);
    let failed = 0;
    try {
      // 순차 업로드 (파일 경로가 타임스탬프 기반이라 동시 업로드 시 충돌 방지)
      for (const file of files) {
        try {
          const url = await uploadSiteImage(siteIdRef.current, `${kind}ImageUrl`, file);
          setForm(p => ({ ...p, [`${kind}ImageUrls`]: [...p[`${kind}ImageUrls`], url] }));
        } catch {
          failed++;
        }
      }
      if (failed) setUploadError(`${failed}개 파일 업로드에 실패했습니다. 다시 시도해주세요.`);
    } finally {
      setUploading(n => n - 1);
    }
    // 견적서를 올렸고 기준금액이 비어 있으면 자동으로 읽어서 채움
    if (kind === 'quote' && files.length > failed) setAutoRead(true);
  };

  // 업로드가 화면에 반영된 뒤(최신 견적서 목록으로) 자동 읽기
  useEffect(() => {
    if (!autoRead || uploading > 0) return;
    setAutoRead(false);
    const cur = form.commissionBase;
    if (cur === '' || cur == null || !(Number(form.collectedAmount) > 0)) readCommissionBase();
  }, [autoRead, uploading]); // eslint-disable-line react-hooks/exhaustive-deps

  const removeImage = (kind, idx) => {
    setForm(p => ({ ...p, [`${kind}ImageUrls`]: p[`${kind}ImageUrls`].filter((_, i) => i !== idx) }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (uploading > 0 || reading) return;
    if (!form.companyName) return alert('업체를 선택하세요');
    if (!form.siteName.trim()) return alert('현장명을 입력하세요');
    const buildPayload = (f) => ({
      ...f,
      contractAmount: Number(f.contractAmount) || 0,
      collectedAmount: Number(f.collectedAmount) || 0,
      // 기존 단일 필드도 첫 번째 이미지로 유지 (다른 화면 호환)
      measureImageUrl: f.measureImageUrls[0] || '',
      quoteImageUrl: f.quoteImageUrls[0] || '',
      commissionBase: f.commissionBase === '' || f.commissionBase == null ? '' : Number(f.commissionBase) || 0,
    });
    const payload = buildPayload(form);
    if (!site) {
      payload._siteId = siteIdRef.current;
      onSave(payload);
      return;
    }
    // 수정: 실제로 바꾼 항목만 저장 → 다른 기기에서 바꾼 값이나 화면에 늦게 반영된 값을 덮어쓰지 않음
    const before = buildPayload(initialFormRef.current);
    const changed = {};
    Object.keys(payload).forEach(k => {
      if (k === 'id') return;
      if (JSON.stringify(payload[k]) !== JSON.stringify(before[k])) changed[k] = payload[k];
    });
    if (Object.keys(changed).length === 0) { onClose(); return; }
    onSave(changed);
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
              <label className="form-label">AS 내용</label>
              <textarea className="form-input" value={form.asContent} onChange={e => set('asContent', e.target.value)} placeholder="AS 내용 (입력하면 진행 중 현장에 표시됩니다)" rows={2} style={{ resize: 'none' }} />
              {form.asContent.trim() && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
                  <ScheduleField date={form.asDate} time={form.asTime} onDateChange={v => set('asDate', v)} onTimeChange={v => set('asTime', v)} />
                  <ChipGroup
                    options={['AS 진행중', AS_DONE]}
                    columns={2}
                    value={form.asStatus === AS_DONE ? AS_DONE : 'AS 진행중'}
                    onChange={v => set('asStatus', v === AS_DONE ? AS_DONE : '')}
                    styleFor={o => (o === AS_DONE ? { bg: 'var(--green-light)', color: 'var(--green)' } : { bg: 'var(--red-light)', color: AS_COLOR })}
                  />
                </div>
              )}
            </div>
            <div className="form-group">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
                {[
                  { label: '현장상태', el: (
                    <Dropdown
                      ariaLabel="현장상태"
                      value={form.status}
                      options={statusOptions.map(v => ({ value: v, label: v }))}
                      onChange={v => setForm(p => ({ ...p, status: v, ...(v === AS_DONE && p.asContent?.trim() ? { asStatus: AS_DONE } : {}) }))}
                      styleFor={v => STATUS_STYLE[v] || null}
                      height={40} fontSize={14}
                    />
                  ) },
                  { label: '사춤현황', el: (
                    <Dropdown
                      ariaLabel="사춤현황"
                      value={form.sachumStatus}
                      options={SACHUM_OPTIONS.map(v => ({ value: v, label: v }))}
                      onChange={v => set('sachumStatus', v)}
                      styleFor={v => SACHUM_STYLE[v] || null}
                      placeholder="선택" clearLabel="선택 안 함"
                      height={40} fontSize={14}
                    />
                  ) },
                  { label: '시공팀', el: (
                    <Dropdown
                      ariaLabel="시공팀"
                      value={form.constructTeam}
                      options={TEAM_OPTIONS.map(v => ({ value: v, label: v }))}
                      onChange={v => set('constructTeam', v)}
                      styleFor={v => (v ? teamStyle(v) : null)}
                      placeholder="선택" clearLabel="선택 안 함"
                      height={40} fontSize={14}
                    />
                  ) },
                ].map(f => (
                  <div key={f.label} style={{ minWidth: 0 }}>
                    <label className="form-label">{f.label}</label>
                    {f.el}
                  </div>
                ))}
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">실측일</label>
              <ScheduleField date={form.measureDate} time={form.measureTime} onDateChange={v => set('measureDate', v)} onTimeChange={v => set('measureTime', v)} />
            </div>
            <div className="form-group">
              <label className="form-label">시공일</label>
              <ScheduleField date={form.constructDate} time={form.constructTime} onDateChange={v => set('constructDate', v)} onTimeChange={v => set('constructTime', v)} />
            </div>
            <div className="form-group">
              <label className="form-label">수금액 (원) <span style={{ fontWeight: 500, color: 'var(--text-3)' }}>· 견적서 업로드 시 입력</span></label>
              <input className="form-input" type="number" inputMode="numeric" value={form.collectedAmount} onChange={e => set('collectedAmount', e.target.value)} placeholder={reading ? '견적서 읽는 중...' : '0'} />
            </div>
            <div className="form-group">
              <label className="form-label">기준금액 (원) <span style={{ fontWeight: 500, color: 'var(--text-3)' }}>· 부가세·양중비·철거 제외</span></label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="form-input"
                  type="number"
                  value={form.commissionBase}
                  onChange={e => set('commissionBase', e.target.value)}
                  placeholder={reading ? '견적서 읽는 중...' : '0'}
                  style={{ flex: 1, minWidth: 0 }}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={readCommissionBase}
                  disabled={reading || uploading > 0 || form.quoteImageUrls.length === 0}
                  style={{ flexShrink: 0, padding: '0 12px', fontSize: 13, opacity: (reading || form.quoteImageUrls.length === 0) ? 0.5 : 1 }}
                >
                  {reading ? '읽는 중...' : '견적서에서 읽기'}
                </button>
              </div>
              {readInfo && (
                <div style={{ fontSize: 12, marginTop: 6, color: readInfo.ok ? 'var(--text-2)' : 'var(--red)' }}>{readInfo.text}</div>
              )}
            </div>
            {/* 메모는 AS 내용으로 대체됨 — 기존 메모가 있는 현장만 계속 수정할 수 있게 표시 */}
            {site?.memo && (
              <div className="form-group">
                <label className="form-label">메모 (기존)</label>
                <textarea className="form-input" value={form.memo || ''} onChange={e => set('memo', e.target.value)} placeholder="메모" rows={2} style={{ resize: 'none' }} />
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
              <MultiImageField
                label="실측지"
                urls={form.measureImageUrls}
                onAdd={e => handleFiles(e, 'measure')}
                onRemove={i => removeImage('measure', i)}
                onView={openViewer}
                isUploading={uploading > 0}
                columns={2}
              />
              <MultiImageField
                label="견적서"
                urls={form.quoteImageUrls}
                onAdd={e => handleFiles(e, 'quote')}
                onRemove={i => removeImage('quote', i)}
                onView={openViewer}
                isUploading={uploading > 0}
                columns={2}
              />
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
              style={{ flex: 2, opacity: (uploading > 0 || reading) ? 0.6 : 1 }}
              disabled={uploading > 0 || reading}
            >
              {uploading > 0 ? '업로드 중...' : reading ? '견적서 읽는 중...' : '저장'}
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
  const [form, setForm] = useState(company
    ? { ...company, owner: company.owner || '' }
    : { name: '', contact: '', phone: '', address: '', memo: '', owner: '' });
  const initialRef = useRef(form);
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return alert('업체명을 입력하세요');
    if (!company) { onSave(form); return; }
    // 수정: 바꾼 칸만 저장
    const changed = {};
    Object.keys(form).forEach(k => {
      if (k !== 'id' && JSON.stringify(form[k]) !== JSON.stringify(initialRef.current[k])) changed[k] = form[k];
    });
    if (Object.keys(changed).length === 0) { onClose(); return; }
    onSave(changed);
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
          <div className="form-group">
            <label className="form-label">업체구분 <span style={{ fontWeight: 500, color: 'var(--text-3)' }}>· 커미션 회사 3% / 본인 4%</span></label>
            <ChipGroup
              options={OWNER_OPTIONS}
              columns={2}
              value={form.owner}
              onChange={v => set('owner', v)}
              styleFor={o => OWNER_STYLE[o]}
            />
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

// ─── Site attachments (복수 실측지/견적서) ─────────────────────────────────────
export function SiteAttachments({ site, onOpen }) {
  const images = getSiteImages(site);
  return (
    <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-3)', marginBottom: 10 }}>첨부 파일</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
      {[['measure', '실측지'], ['quote', '견적서']].map(([kind, label]) => {
        const list = images.filter(img => img.kind === kind);
        return (
          <div key={kind} style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-2)' }}>
              {label}{list.length > 1 && <span style={{ color: 'var(--text-3)', fontWeight: 500 }}> ({list.length})</span>}
            </div>
            {list.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: list.length > 1 ? 'repeat(2, 1fr)' : '1fr', gap: 6 }}>
                {list.map(img => (
                  <div key={img.url} style={{ position: 'relative', cursor: 'pointer', borderRadius: 8, overflow: 'hidden', background: 'var(--bg)' }} onClick={() => onOpen(img.url)}>
                    <img src={img.url} alt={img.label} style={{ width: '100%', height: list.length > 1 ? 90 : 140, objectFit: 'contain', display: 'block' }} />
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ height: 44, borderRadius: 8, border: '1.5px dashed var(--border)', background: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: 'var(--text-4)' }}>
                이미지 없음
              </div>
            )}
          </div>
        );
      })}
      </div>
    </div>
  );
}

// ─── Site Detail Modal ────────────────────────────────────────────────────────
function SiteDetailModal({ site, onClose, onEdit }) {
  const [viewer, setViewer] = useState(null);

  const allImages = getSiteImages(site);
  const openViewer = (startUrl) => {
    const startIndex = Math.max(0, allImages.findIndex(img => img.url === startUrl));
    setViewer({ images: allImages, startIndex });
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
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <StatusBadge status={site.status} />
              {site.sachumStatus && <StatusBadge status={site.sachumStatus} style={{ background: SACHUM_STYLE[site.sachumStatus]?.bg, color: SACHUM_STYLE[site.sachumStatus]?.color }} />}
              {site.constructTeam && <StatusBadge status={site.constructTeam} style={{ background: teamStyle(site.constructTeam).bg, color: teamStyle(site.constructTeam).color }} />}
            </div>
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
            {hasASContent(site) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, background: site.asStatus === AS_DONE ? 'var(--bg)' : 'var(--as-bg)', border: `1px solid ${site.asStatus === AS_DONE ? 'var(--border)' : 'var(--as-border)'}`, borderRadius: 8, padding: '10px 12px' }}>
                <span style={{ color: site.asStatus === AS_DONE ? 'var(--green)' : AS_COLOR, fontWeight: 700 }}>
                  {site.asStatus === AS_DONE ? 'AS 완료' : 'AS 내용'}
                  {site.asDate && <span style={{ color: 'var(--as-date)', fontWeight: 600, marginLeft: 8 }}>{fmtDate(site.asDate)}</span>}
                  {site.asDate && site.asTime && <span style={{ color: 'var(--as-time)', fontWeight: 600, marginLeft: 6 }}>{fmtTime(site.asTime)}</span>}
                </span>
                <span style={{ color: 'var(--text-1)', whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 16 }}>{site.asContent}</span>
              </div>
            )}
            {site.memo && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14 }}>
                <span style={{ color: 'var(--text-3)' }}>메모</span>
                <span style={{ color: 'var(--text-2)', whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 16 }}>{site.memo}</span>
              </div>
            )}
          </div>
          <SiteAttachments site={site} onOpen={openViewer} />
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
        <div style={{ width: 92, flexShrink: 0 }} onClick={e => e.stopPropagation()}>
          <Dropdown
            ariaLabel="현장상태"
            value={site.status || STATUS_OPTIONS[0]}
            options={statusOptionsFor(site.status).map(v => ({ value: v, label: v }))}
            onChange={v => onStatusChange(v)}
            styleFor={v => STATUS_STYLE[v] || null}
            height={30} fontSize={12}
          />
        </div>
      ) : (
        <StatusBadge status={site.status} />
      )}
    </div>
  );
}

// 업체 이름 정렬: 숫자 → 영문(ABC) → 한글(가나다) → 기타
function nameGroup(name) {
  const c = (name || '').trim().charAt(0);
  if (/[0-9]/.test(c)) return 0;
  if (/[A-Za-z]/.test(c)) return 1;
  if (/[가-힣ㄱ-ㆎ]/.test(c)) return 2;
  return 3;
}
function compareCompanyName(a, b) {
  const ga = nameGroup(a), gb = nameGroup(b);
  if (ga !== gb) return ga - gb;
  return (a || '').localeCompare(b || '', ga === 1 ? 'en' : 'ko', { sensitivity: 'base', numeric: true });
}

// ─── Main Sites Page ──────────────────────────────────────────────────────────
export default function Sites() {
  const { companies, sites, todos, addCompany, updateCompany, deleteCompany, addSite, updateSite, deleteSite, addTodo, toggleTodo, deleteTodo, refresh } = useData();
  const location = useLocation();
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(null);
  const [expandedDone, setExpandedDone] = useState({});
  const [sortMode, setSortMode] = useState(() => {
    try { return localStorage.getItem('sites_sort_mode') || 'name'; } catch { return 'name'; }
  });
  const changeSortMode = (mode) => {
    setSortMode(mode);
    try { localStorage.setItem('sites_sort_mode', mode); } catch {}
  };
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
    if (sortMode === 'name') return compareCompanyName(a.name, b.name);
    const dateA = getCompanyEarliestDate(a.name) || '9999-99-99';
    const dateB = getCompanyEarliestDate(b.name) || '9999-99-99';
    return dateA.localeCompare(dateB);
  });

  return (
    <PullToRefresh onRefresh={refresh}>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="page-title">현장 관리</div>
          <div style={{ display: 'flex', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: 3, gap: 2 }}>
            {[['name', '이름순'], ['date', '일정순']].map(([key, label]) => (
              <button
                key={key}
                onClick={() => changeSortMode(key)}
                style={{ fontSize: 13, fontWeight: 700, padding: '5px 10px', borderRadius: 7, background: sortMode === key ? 'var(--primary)' : 'transparent', color: sortMode === key ? '#fff' : 'var(--text-2)' }}
              >
                {label}
              </button>
            ))}
          </div>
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
                    {OWNER_STYLE[company.owner] && (
                      <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 6px', borderRadius: 5, marginLeft: 6, verticalAlign: 'middle', position: 'relative', top: -2, background: OWNER_STYLE[company.owner].bg, color: OWNER_STYLE[company.owner].color }}>{company.owner}</span>
                    )}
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
                          onStatusChange={st => updateSite({ id: site.id, status: st })}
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
                            onStatusChange={st => updateSite({ id: site.id, status: st })}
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
