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
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const imgRef = useRef(null);
  const baseSize = useRef({ w: 0, h: 0 });
  // Keep latest scale/offset in a ref so event handlers always see current values
  const live = useRef({ scale: 1, offset: { x: 0, y: 0 } });
  const touchRef = useRef({ startX: null, startY: null, pinchDist: null, pinchScale: 1, offsetStart: { x: 0, y: 0 }, lastTap: 0 });
  const mouseRef = useRef({ down: false, startX: 0, startY: 0, offsetStart: { x: 0, y: 0 } });

  const applyState = (s, o) => {
    live.current = { scale: s, offset: o };
    setScale(s);
    setOffset(o);
  };

  useEffect(() => { applyState(1, { x: 0, y: 0 }); }, [idx]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && idx > 0 && live.current.scale <= 1) setIdx(i => i - 1);
      if (e.key === 'ArrowRight' && idx < images.length - 1 && live.current.scale <= 1) setIdx(i => i + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [idx, images.length, onClose]);

  const clamp = (tx, ty, s) => {
    const { w, h } = baseSize.current;
    if (!w) return { x: tx, y: ty };
    const maxTx = Math.max(0, (w * s - window.innerWidth) / 2);
    const maxTy = Math.max(0, (h * s - window.innerHeight) / 2);
    return {
      x: Math.max(-maxTx, Math.min(maxTx, tx)),
      y: Math.max(-maxTy, Math.min(maxTy, ty)),
    };
  };

  const onImgLoad = () => {
    if (!imgRef.current) return;
    const el = imgRef.current;
    const maxW = window.innerWidth * 0.95;
    const maxH = window.innerHeight * 0.9;
    const ratio = el.naturalWidth / el.naturalHeight;
    let w = maxW, h = maxW / ratio;
    if (h > maxH) { h = maxH; w = maxH * ratio; }
    baseSize.current = { w, h };
  };

  const onTouchStart = (e) => {
    if (e.touches.length === 2) {
      touchRef.current.pinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      touchRef.current.pinchScale = live.current.scale;
      touchRef.current.startX = null;
    } else if (e.touches.length === 1) {
      const now = Date.now();
      const isDoubleTap = now - touchRef.current.lastTap < 300;
      touchRef.current.lastTap = isDoubleTap ? 0 : now;
      if (isDoubleTap) {
        const newScale = live.current.scale > 1 ? 1 : 2.5;
        applyState(newScale, newScale === 1 ? { x: 0, y: 0 } : clamp(0, 0, newScale));
        touchRef.current.startX = null;
        return;
      }
      touchRef.current.startX = e.touches[0].clientX;
      touchRef.current.startY = e.touches[0].clientY;
      touchRef.current.offsetStart = { ...live.current.offset };
      touchRef.current.pinchDist = null;
    }
  };

  const onTouchMove = (e) => {
    if (e.touches.length === 2 && touchRef.current.pinchDist !== null) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const newScale = Math.min(5, Math.max(1, touchRef.current.pinchScale * (dist / touchRef.current.pinchDist)));
      const newOffset = newScale <= 1 ? { x: 0, y: 0 } : clamp(live.current.offset.x, live.current.offset.y, newScale);
      applyState(newScale, newOffset);
    } else if (e.touches.length === 1 && touchRef.current.startX !== null && live.current.scale > 1) {
      const dx = e.touches[0].clientX - touchRef.current.startX;
      const dy = e.touches[0].clientY - touchRef.current.startY;
      const newOffset = clamp(touchRef.current.offsetStart.x + dx, touchRef.current.offsetStart.y + dy, live.current.scale);
      live.current = { ...live.current, offset: newOffset };
      setOffset(newOffset);
      setIsDragging(true);
    }
  };

  const onTouchEnd = (e) => {
    setIsDragging(false);
    if (touchRef.current.pinchDist !== null) {
      touchRef.current.pinchDist = null;
      touchRef.current.startX = null;
      return;
    }
    if (live.current.scale > 1 || touchRef.current.startX === null) {
      touchRef.current.startX = null;
      return;
    }
    const dx = e.changedTouches[0].clientX - touchRef.current.startX;
    const dy = Math.abs(e.changedTouches[0].clientY - touchRef.current.startY);
    if (Math.abs(dx) > 50 && dy < 80) {
      if (dx < 0 && idx < images.length - 1) setIdx(i => i + 1);
      else if (dx > 0 && idx > 0) setIdx(i => i - 1);
    }
    touchRef.current.startX = null;
  };

  const onMouseDown = (e) => {
    if (live.current.scale <= 1) return;
    e.preventDefault();
    mouseRef.current = { down: true, startX: e.clientX, startY: e.clientY, offsetStart: { ...live.current.offset } };
    setIsDragging(true);
  };

  const onMouseMove = (e) => {
    if (!mouseRef.current.down) return;
    const dx = e.clientX - mouseRef.current.startX;
    const dy = e.clientY - mouseRef.current.startY;
    const newOffset = clamp(mouseRef.current.offsetStart.x + dx, mouseRef.current.offsetStart.y + dy, live.current.scale);
    live.current = { ...live.current, offset: newOffset };
    setOffset(newOffset);
  };

  const onMouseUp = () => {
    if (!mouseRef.current.down) return;
    mouseRef.current.down = false;
    setIsDragging(false);
  };

  const cur = images[idx];

  return createPortal(
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 1100, background: 'rgba(0,0,0,0.92)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', touchAction: 'none' }}
      onClick={e => e.target === e.currentTarget && scale <= 1 && onClose()}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onMouseLeave={onMouseUp}
    >
      <button
        onClick={onClose}
        style={{ position: 'absolute', top: 16, right: 16, zIndex: 1101, width: 36, height: 36, borderRadius: '50%', background: 'rgba(255,255,255,0.2)', color: '#fff', fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >✕</button>

      <div style={{ position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)', color: '#fff', fontSize: 14, fontWeight: 600, background: 'rgba(0,0,0,0.45)', padding: '4px 14px', borderRadius: 20, whiteSpace: 'nowrap' }}>
        {cur.label}
      </div>

      {idx > 0 && scale <= 1 && (
        <button onClick={() => setIdx(i => i - 1)} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', background: 'rgba(255,255,255,0.2)', color: '#fff', width: 40, height: 40, borderRadius: '50%', fontSize: 26, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>‹</button>
      )}
      {idx < images.length - 1 && scale <= 1 && (
        <button onClick={() => setIdx(i => i + 1)} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'rgba(255,255,255,0.2)', color: '#fff', width: 40, height: 40, borderRadius: '50%', fontSize: 26, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>›</button>
      )}

      <img
        ref={imgRef}
        src={cur.url}
        alt={cur.label}
        onLoad={onImgLoad}
        onMouseDown={onMouseDown}
        onDoubleClick={() => {
          const newScale = live.current.scale > 1 ? 1 : 2.5;
          applyState(newScale, newScale === 1 ? { x: 0, y: 0 } : { x: 0, y: 0 });
        }}
        style={{
          maxWidth: '95vw', maxHeight: '90vh', objectFit: 'contain',
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
          transformOrigin: 'center',
          transition: isDragging ? 'none' : 'transform 0.25s',
          userSelect: 'none',
          cursor: scale > 1 ? (isDragging ? 'grabbing' : 'grab') : 'default',
          touchAction: 'none',
        }}
      />

      {images.length > 1 && (
        <div style={{ position: 'absolute', bottom: 24, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 8 }}>
          {images.map((_, i) => (
            <div key={i} onClick={() => scale <= 1 && setIdx(i)} style={{ width: 8, height: 8, borderRadius: '50%', background: i === idx ? '#fff' : 'rgba(255,255,255,0.35)', cursor: scale <= 1 ? 'pointer' : 'default', transition: 'background 0.2s' }} />
          ))}
        </div>
      )}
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
                <input className="form-input" type="date" value={form.measureDate} onChange={e => set('measureDate', e.target.value)} />
                <input className="form-input" type="time" value={form.measureTime} onChange={e => set('measureTime', e.target.value)} style={{ marginTop: 6 }} />
              </div>
              <div className="form-group">
                <label className="form-label">시공일</label>
                <input className="form-input" type="date" value={form.constructDate} onChange={e => set('constructDate', e.target.value)} />
                <input className="form-input" type="time" value={form.constructTime} onChange={e => set('constructTime', e.target.value)} style={{ marginTop: 6 }} />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">수금 예정일</label>
              <input className="form-input" type="date" value={form.collectDate} onChange={e => set('collectDate', e.target.value)} />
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
              .sort((a, b) => (a.measureDate || '9999-99-99').localeCompare(b.measureDate || '9999-99-99'));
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
