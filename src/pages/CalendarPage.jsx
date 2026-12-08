import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import SwipeableModal from '../components/SwipeableModal';
import { useData } from '../context/DataContext';
import PullToRefresh from '../components/PullToRefresh';
import { fmtDate, fmtDateTime, toLocalDateStr, fmtTime } from '../utils/date';
import { getSiteImages, hasASContent, AS_COLOR, AS_DONE } from '../utils/siteFields';
import { StatusBadge, ImageViewer, SiteModal } from './Sites';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const TYPE_KEYS = [
  { key: 'all',       label: '전체' },
  { key: 'measure',   label: '실측',  dateField: 'measureDate' },
  { key: 'construct', label: '시공',  dateField: 'constructDate' },
  { key: 'collect',   label: '수금',  dateField: 'collectDate' },
  { key: 'todo',      label: '할일' },
];

// 테마 토큰(global.css의 --cal-*) 사용 — 라이트/다크 모두 대비 확보
const PILL_CFG = {
  measure:   { bg: 'var(--cal-measure-bg)',   color: 'var(--cal-measure)' },
  construct: { bg: 'var(--cal-construct-bg)', color: 'var(--cal-construct)' },
  collect:   { bg: 'var(--cal-collect-bg)',   color: 'var(--cal-collect)' },
  todo:      { bg: 'var(--cal-todo-bg)',      color: 'var(--cal-todo)' },
};

// ─── Korean Holidays (2024-2030) ──────────────────────────────────────────────
const KR_HOLIDAYS = {
  '2024-01-01': '신정',
  '2024-02-09': '설날연휴', '2024-02-10': '설날', '2024-02-11': '설날연휴', '2024-02-12': '대체공휴일',
  '2024-03-01': '삼일절',
  '2024-05-05': '어린이날', '2024-05-06': '대체공휴일',
  '2024-05-15': '부처님오신날',
  '2024-06-06': '현충일',
  '2024-08-15': '광복절',
  '2024-09-16': '추석연휴', '2024-09-17': '추석', '2024-09-18': '추석연휴',
  '2024-10-03': '개천절', '2024-10-09': '한글날', '2024-12-25': '성탄절',
  '2025-01-01': '신정',
  '2025-01-28': '설날연휴', '2025-01-29': '설날', '2025-01-30': '설날연휴',
  '2025-03-01': '삼일절', '2025-03-03': '대체공휴일',
  '2025-05-05': '어린이날/부처님오신날', '2025-05-06': '대체공휴일',
  '2025-06-06': '현충일', '2025-08-15': '광복절',
  '2025-10-03': '개천절',
  '2025-10-05': '추석', '2025-10-04': '추석연휴', '2025-10-06': '추석연휴', '2025-10-07': '대체공휴일',
  '2025-10-09': '한글날', '2025-12-25': '성탄절',
  '2026-01-01': '신정',
  '2026-02-15': '설날연휴', '2026-02-16': '설날', '2026-02-17': '설날연휴', '2026-02-18': '대체공휴일',
  '2026-03-01': '삼일절', '2026-03-02': '대체공휴일',
  '2026-05-05': '어린이날', '2026-05-24': '부처님오신날',
  '2026-06-06': '현충일',
  '2026-08-15': '광복절', '2026-08-17': '대체공휴일',
  '2026-09-24': '추석', '2026-09-23': '추석연휴', '2026-09-25': '추석연휴',
  '2026-10-03': '개천절', '2026-10-05': '대체공휴일', '2026-10-09': '한글날',
  '2026-12-25': '성탄절',
  '2027-01-01': '신정',
  '2027-02-06': '설날', '2027-02-05': '설날연휴', '2027-02-07': '설날연휴', '2027-02-08': '대체공휴일',
  '2027-03-01': '삼일절', '2027-05-05': '어린이날', '2027-05-13': '부처님오신날',
  '2027-06-06': '현충일',
  '2027-08-15': '광복절', '2027-08-16': '대체공휴일',
  '2027-10-03': '개천절', '2027-10-04': '대체공휴일',
  '2027-10-14': '추석', '2027-10-13': '추석연휴', '2027-10-15': '추석연휴',
  '2027-10-09': '한글날', '2027-12-25': '성탄절',
  '2028-01-01': '신정',
  '2028-01-26': '설날', '2028-01-25': '설날연휴', '2028-01-27': '설날연휴',
  '2028-03-01': '삼일절', '2028-05-02': '부처님오신날', '2028-05-05': '어린이날',
  '2028-06-06': '현충일', '2028-08-15': '광복절',
  '2028-10-02': '추석', '2028-10-01': '추석연휴', '2028-10-03': '개천절/추석연휴', '2028-10-05': '대체공휴일',
  '2028-10-09': '한글날', '2028-12-25': '성탄절',
  '2029-01-01': '신정',
  '2029-02-12': '설날', '2029-02-11': '설날연휴', '2029-02-13': '설날연휴',
  '2029-03-01': '삼일절', '2029-05-05': '어린이날', '2029-05-20': '부처님오신날',
  '2029-06-06': '현충일', '2029-08-15': '광복절',
  '2029-09-20': '추석', '2029-09-19': '추석연휴', '2029-09-21': '추석연휴',
  '2029-10-03': '개천절', '2029-10-09': '한글날', '2029-12-25': '성탄절',
  '2030-01-01': '신정',
  '2030-02-02': '설날', '2030-02-01': '설날연휴', '2030-02-03': '설날연휴', '2030-02-05': '대체공휴일',
  '2030-03-01': '삼일절', '2030-05-05': '어린이날', '2030-05-09': '부처님오신날',
  '2030-06-06': '현충일', '2030-08-15': '광복절',
  '2030-10-09': '추석연휴/한글날', '2030-10-10': '추석', '2030-10-08': '추석연휴', '2030-10-12': '대체공휴일',
  '2030-10-03': '개천절', '2030-12-25': '성탄절',
};

const FIXED_ANNUAL = [
  ['01-01', '신정'], ['03-01', '삼일절'], ['05-05', '어린이날'],
  ['06-06', '현충일'], ['08-15', '광복절'], ['10-03', '개천절'],
  ['10-09', '한글날'], ['12-25', '성탄절'],
];

// ─── 피커 상수 ────────────────────────────────────────────────────────────────
const ITEM_H = 44;
const YEARS  = Array.from({ length: 11 }, (_, i) => 2020 + i); // 2020–2030
const MONTHS_LIST = Array.from({ length: 12 }, (_, i) => i + 1); // 1–12

// ─── DrumColumn — iOS 드럼롤 스크롤 컬럼 ──────────────────────────────────────
function DrumColumn({ items, initIndex, suffix, onSelect }) {
  const listRef = useRef(null);
  const wrapRef = useRef(null);
  // callback ref to avoid stale closure without effect re-run
  const onSelectRef = useRef(onSelect);
  useEffect(() => { onSelectRef.current = onSelect; });

  // All drag / animation state in a single ref — never triggers re-renders
  const d = useRef({
    ty: -(initIndex * ITEM_H),  // current translateY offset (0 = first item centered)
    animId: null,
    startY: 0, startTY: 0,
    lastY: 0, lastT: 0, vel: 0,
    dragging: false,
  });

  const N = items.length;

  const applyTY = (ty) => {
    d.current.ty = ty;
    if (listRef.current) {
      listRef.current.style.transform = `translateY(${ty + ITEM_H * 2}px)`;
    }
  };

  const clamp = (ty) => Math.max(-(N - 1) * ITEM_H, Math.min(0, ty));

  const snapTo = (currentTY, vel = 0) => {
    const withInertia = currentTY + vel * 100;
    const clamped = clamp(withInertia);
    const idx = Math.max(0, Math.min(N - 1, Math.round(-clamped / ITEM_H)));
    const target = -(idx * ITEM_H);
    const from   = d.current.ty;
    const dist   = Math.abs(target - from);
    const dur    = Math.min(380, 100 + dist * 0.55);
    const t0     = performance.now();

    if (d.current.animId) cancelAnimationFrame(d.current.animId);

    const tick = (now) => {
      const p    = Math.min(1, (now - t0) / dur);
      const ease = 1 - (1 - p) ** 3; // cubic ease-out
      applyTY(from + (target - from) * ease);
      if (p < 1) {
        d.current.animId = requestAnimationFrame(tick);
      } else {
        applyTY(target);
        d.current.animId = null;
        onSelectRef.current(idx);
      }
    };
    d.current.animId = requestAnimationFrame(tick);
  };

  // Set initial position without React render
  useEffect(() => {
    applyTY(-(initIndex * ITEM_H));
  }, []); // eslint-disable-line

  // Attach non-passive touch + mouse listeners
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;

    const onStart = (e) => {
      if (d.current.animId) { cancelAnimationFrame(d.current.animId); d.current.animId = null; }
      const y = e.touches ? e.touches[0].clientY : e.clientY;
      d.current.startY  = y;
      d.current.startTY = d.current.ty;
      d.current.lastY   = y;
      d.current.lastT   = performance.now();
      d.current.vel     = 0;
      d.current.dragging = true;
    };

    const onMove = (e) => {
      if (!d.current.dragging) return;
      e.preventDefault();
      const y   = e.touches ? e.touches[0].clientY : e.clientY;
      const now = performance.now();
      const dt  = Math.max(now - d.current.lastT, 1);
      d.current.vel   = (y - d.current.lastY) / dt;
      d.current.lastY = y;
      d.current.lastT = now;
      applyTY(clamp(d.current.startTY + (y - d.current.startY)));
    };

    const onEnd = () => {
      if (!d.current.dragging) return;
      d.current.dragging = false;
      snapTo(d.current.ty, d.current.vel * 14);
    };

    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove',  onMove,  { passive: false });
    el.addEventListener('touchend',   onEnd,   { passive: true });
    el.addEventListener('mousedown',  onStart);
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup',   onEnd);

    return () => {
      if (d.current.animId) cancelAnimationFrame(d.current.animId);
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove',  onMove);
      el.removeEventListener('touchend',   onEnd);
      el.removeEventListener('mousedown',  onStart);
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup',   onEnd);
    };
  }, []); // eslint-disable-line — N and callbacks accessed via refs

  return (
    <div
      ref={wrapRef}
      style={{
        position: 'relative',
        height: ITEM_H * 5,
        flex: 1,
        overflow: 'hidden',
        touchAction: 'none',
        cursor: 'ns-resize',
        userSelect: 'none',
      }}
    >
      {/* Scrollable list */}
      <div ref={listRef} style={{ position: 'absolute', left: 0, right: 0, top: 0, willChange: 'transform' }}>
        {items.map((item, i) => (
          <div
            key={i}
            style={{
              height: ITEM_H,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 22, fontWeight: 600,
              color: 'var(--text-1)',
            }}
          >
            {item}{suffix}
          </div>
        ))}
      </div>

      {/* Top/bottom fade mask */}
      <div style={{
        position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 2,
        background: 'linear-gradient(to bottom, var(--surface) 0%, transparent 35%, transparent 65%, var(--surface) 100%)',
      }} />

      {/* Center selection line */}
      <div style={{
        position: 'absolute', left: 12, right: 12,
        top: ITEM_H * 2, height: ITEM_H,
        borderTop: '1.5px solid var(--border)',
        borderBottom: '1.5px solid var(--border)',
        pointerEvents: 'none', zIndex: 3,
      }} />
    </div>
  );
}

// ─── YearMonthPicker 모달 ─────────────────────────────────────────────────────
function YearMonthPicker({ initYear, initMonth, onConfirm, onCancel }) {
  // Store selections as refs — updated by DrumColumn imperatively
  const selYear  = useRef(initYear);
  const selMonth = useRef(initMonth); // 0-indexed

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 700,
        display: 'flex', alignItems: 'flex-start',
      }}
    >
      {/* Backdrop */}
      <div
        style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.45)' }}
        onClick={onCancel}
      />
      {/* Panel */}
      <div style={{
        position: 'relative', width: '100%',
        background: 'var(--surface)',
        borderRadius: '0 0 18px 18px',
        zIndex: 1,
        paddingTop: 'env(safe-area-inset-top, 0px)',
      }}>
        {/* Toolbar */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '16px 20px 10px',
          borderBottom: '1px solid var(--border)',
        }}>
          <button
            onClick={onCancel}
            style={{ fontSize: 16, color: 'var(--text-3)', fontWeight: 500, padding: '4px 8px' }}
          >
            취소
          </button>
          <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-1)' }}>년 / 월 선택</span>
          <button
            onClick={() => onConfirm(selYear.current, selMonth.current)}
            style={{ fontSize: 16, fontWeight: 700, color: 'var(--primary)', padding: '4px 8px' }}
          >
            확인
          </button>
        </div>

        {/* Drum columns */}
        <div style={{ display: 'flex', padding: '0 16px 20px' }}>
          <DrumColumn
            items={YEARS}
            initIndex={Math.max(0, YEARS.indexOf(initYear))}
            suffix="년"
            onSelect={(idx) => { selYear.current = YEARS[idx]; }}
          />
          <DrumColumn
            items={MONTHS_LIST}
            initIndex={initMonth} // 0-indexed
            suffix="월"
            onSelect={(idx) => { selMonth.current = idx; }}
          />
        </div>
      </div>
    </div>
  );
}

function getDaysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }
function getFirstDay(y, m)    { return new Date(y, m, 1).getDay(); }
function toDateStr(y, m, d)   { return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`; }

function getSiteEventsForDate(sites, dateStr, typeFilter) {
  const events = [];
  if (typeFilter === 'todo') return events;
  if (typeFilter === 'all' || typeFilter === 'measure')
    sites.filter(s => s.measureDate === dateStr).forEach(s => events.push({ ...s, type: 'measure' }));
  if (typeFilter === 'all' || typeFilter === 'construct')
    sites.filter(s => s.constructDate === dateStr).forEach(s => events.push({ ...s, type: 'construct' }));
  if (typeFilter === 'all' || typeFilter === 'collect')
    sites.filter(s => s.collectDate === dateStr).forEach(s => events.push({ ...s, type: 'collect' }));
  return events;
}

function getTodosForDate(todos, dateStr, typeFilter) {
  if (typeFilter !== 'all' && typeFilter !== 'todo') return [];
  return todos.filter(t => t.dueDate === dateStr);
}

function formatDateTitle(dateStr) {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length < 3) return '';
  const m   = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  const dow = new Date(Number(parts[0]), m - 1, day).getDay();
  return `${m}월 ${day}일 (${WEEKDAYS[dow]})`;
}

// ─── Date Events Modal ────────────────────────────────────────────────────────
function DateEventsModal({ dateStr, sites, todos, typeFilter, onClose, onSelectSite, onSelectTodo }) {
  const siteEvents = getSiteEventsForDate(sites, dateStr, typeFilter);
  const todoEvents = getTodosForDate(todos, dateStr, typeFilter);
  const total = siteEvents.length + todoEvents.length;

  return (
    <SwipeableModal onClose={onClose}>
      <div className="modal-header">
        <span className="modal-title">{formatDateTitle(dateStr)}</span>
        {total > 0 && <span style={{ fontSize: 14, color: 'var(--text-3)', marginLeft: 6 }}>{total}건</span>}
        <button className="modal-close" style={{ marginLeft: 'auto' }} onClick={onClose}>✕</button>
      </div>
      <div className="modal-body" style={{ padding: 0 }}>
        {total === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-3)', fontSize: 15 }}>
            이 날 일정이 없습니다
          </div>
        ) : (
          <>
            {siteEvents.map((ev, i) => (
              <SiteEventRow
                key={`${ev.id}-${ev.type}-${i}`}
                event={ev}
                onClick={() => { onSelectSite(sites.find(s => s.id === ev.id) || ev); onClose(); }}
              />
            ))}
            {todoEvents.map(todo => (
              <TodoRow key={todo.id} todo={todo} onClick={() => { onSelectTodo(todo); onClose(); }} />
            ))}
          </>
        )}
      </div>
    </SwipeableModal>
  );
}

// ─── Calendar Site Detail Modal ───────────────────────────────────────────────
function CalendarSiteDetailModal({ site, onClose, onEdit }) {
  const [viewer, setViewer] = useState(null);

  const openViewer = (startUrl) => {
    const images = getSiteImages(site);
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
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-3)' }}>첨부 파일</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {(['measureImageUrl', 'quoteImageUrl']).map((field) => {
                const url   = site[field];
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
          <button className="btn btn-primary"   style={{ flex: 2 }} onClick={onEdit}>수정</button>
        </div>
      </SwipeableModal>
      {viewer && <ImageViewer images={viewer.images} startIndex={viewer.startIndex} onClose={() => setViewer(null)} />}
    </>
  );
}

// ─── Calendar Todo Detail Modal ───────────────────────────────────────────────
function CalendarTodoDetailModal({ todo, onClose, onToggle }) {
  const todayStr = toLocalDateStr();
  const isOverdue = todo.dueDate && todo.dueDate < todayStr;
  const isDone    = todo.completed === 'true';

  return (
    <SwipeableModal onClose={onClose}>
      <div className="modal-header">
        <span className="modal-title">할 일 상세</span>
        <button className="modal-close" onClick={onClose}>✕</button>
      </div>
      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ fontSize: 14, color: 'var(--primary)', fontWeight: 600 }}>
          {todo.companyName}
          {todo.siteName && <span style={{ color: 'var(--text-3)', fontWeight: 400 }}> · {todo.siteName}</span>}
        </div>
        <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--text-1)', lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word', textDecoration: isDone ? 'line-through' : 'none' }}>
          {todo.content}
        </div>
        {todo.dueDate && (
          <div style={{ fontSize: 14, color: isOverdue ? 'var(--red)' : 'var(--text-3)', fontWeight: isOverdue ? 600 : 400 }}>
            {isOverdue ? '⚠ 마감 초과 · ' : '마감 · '}{fmtDateTime(todo.dueDate, todo.dueTime)}
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 13, color: 'var(--text-4)' }}>상태</span>
          <span style={{
            fontSize: 13, fontWeight: 600, padding: '2px 8px', borderRadius: 12,
            background: isDone ? 'var(--green-light)' : 'var(--purple-light)',
            color:      isDone ? 'var(--green)'       : 'var(--purple)',
          }}>
            {isDone ? '완료' : '미완료'}
          </span>
        </div>
      </div>
      <div className="modal-footer">
        {!isDone && (
          <button className="btn" style={{ flex: 1, background: '#E6FAF2', color: '#00C073', fontWeight: 700 }}
            onClick={() => { onToggle(todo); onClose(); }}>
            완료 처리
          </button>
        )}
        <button className="btn btn-secondary" style={{ flex: 1 }} onClick={onClose}>닫기</button>
      </div>
    </SwipeableModal>
  );
}

// ─── Month Filter Modal ───────────────────────────────────────────────────────
function MonthFilterModal({ type, label, sites, todos, monthPrefix, onClose, onSelectSite, onSelectTodo }) {
  const todayStr = toLocalDateStr();

  const filteredSites = (() => {
    if (type === 'measure')   return sites.filter(s => s.measureDate?.startsWith(monthPrefix));
    if (type === 'construct') return sites.filter(s => s.constructDate?.startsWith(monthPrefix));
    if (type === 'collect')   return sites.filter(s => s.collectDate?.startsWith(monthPrefix));
    return [];
  })();

  const getDateForSite = (site) => {
    if (type === 'measure')   return site.measureDate   || '';
    if (type === 'construct') return site.constructDate || '';
    if (type === 'collect')   return site.collectDate   || '';
    return '';
  };

  const filteredTodos = type === 'todo'
    ? todos.filter(t => t.dueDate?.startsWith(monthPrefix) && t.completed !== 'true')
    : [];

  const pastSites     = filteredSites.filter(s => getDateForSite(s) < todayStr).sort((a, b) => getDateForSite(b).localeCompare(getDateForSite(a)));
  const upcomingSites = filteredSites.filter(s => getDateForSite(s) >= todayStr).sort((a, b) => getDateForSite(a).localeCompare(getDateForSite(b)));
  const pastTodos     = filteredTodos.filter(t => t.dueDate < todayStr).sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  const upcomingTodos = filteredTodos.filter(t => t.dueDate >= todayStr).sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const upcomingCount = upcomingSites.length + upcomingTodos.length;
  const pastCount     = pastSites.length + pastTodos.length;
  const total         = filteredSites.length + filteredTodos.length;

  const SectionHeader = ({ title }) => (
    <div style={{ padding: '10px 16px 6px', fontSize: 12, fontWeight: 700, color: 'var(--text-3)', background: 'var(--bg)', borderBottom: '1px solid var(--border)', borderTop: '1px solid var(--border)' }}>
      {title}
    </div>
  );

  const SRow = ({ site, isLast }) => (
    <div style={{ padding: '14px 16px', borderBottom: isLast ? 'none' : '1px solid var(--border)', cursor: 'pointer', background: 'var(--surface)' }}
      onClick={() => { onSelectSite(site); onClose(); }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-1)' }}>{site.siteName}</span>
        <StatusBadge status={site.status} />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 14, color: 'var(--primary)', fontWeight: 600 }}>{site.companyName}</span>
        <span style={{ fontSize: 13, color: 'var(--text-4)' }}>{fmtDate(getDateForSite(site))}</span>
      </div>
    </div>
  );

  const TRow = ({ todo, isLast }) => (
    <div style={{ padding: '14px 16px', borderBottom: isLast ? 'none' : '1px solid var(--border)', background: 'var(--surface)', cursor: onSelectTodo ? 'pointer' : 'default' }}
      onClick={() => onSelectTodo && (onSelectTodo(todo), onClose())}>
      <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-1)', marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{todo.content}</div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 14, color: 'var(--purple)', fontWeight: 600 }}>{todo.companyName}</span>
        <span style={{ fontSize: 13, color: 'var(--text-4)' }}>{fmtDate(todo.dueDate)}</span>
      </div>
      {todo.siteName && <div style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 2 }}>{todo.siteName}</div>}
    </div>
  );

  return (
    <SwipeableModal onClose={onClose}>
      <div className="modal-header">
        <span className="modal-title">이번 달 {label}</span>
        <span style={{ fontSize: 14, color: 'var(--text-3)', marginLeft: 6 }}>{total}건</span>
        <button className="modal-close" style={{ marginLeft: 'auto' }} onClick={onClose}>✕</button>
      </div>
      <div className="modal-body" style={{ padding: 0 }}>
        {total === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-3)', fontSize: 15 }}>해당 항목이 없습니다</div>
        ) : (
          <>
            {upcomingCount > 0 && (
              <>
                <SectionHeader title={`다가올 일정 ${upcomingCount}건`} />
                {upcomingSites.map((site, i) => <SRow key={site.id} site={site} isLast={i === upcomingSites.length - 1 && upcomingTodos.length === 0} />)}
                {upcomingTodos.map((todo, i) => <TRow key={todo.id} todo={todo} isLast={i === upcomingTodos.length - 1} />)}
              </>
            )}
            {pastCount > 0 && (
              <>
                <SectionHeader title={`지난 일정 ${pastCount}건`} />
                {pastSites.map((site, i) => <SRow key={site.id} site={site} isLast={i === pastSites.length - 1 && pastTodos.length === 0} />)}
                {pastTodos.map((todo, i) => <TRow key={todo.id} todo={todo} isLast={i === pastTodos.length - 1} />)}
              </>
            )}
          </>
        )}
      </div>
    </SwipeableModal>
  );
}

// ─── Main Calendar Page ───────────────────────────────────────────────────────
export default function CalendarPage() {
  const { sites, companies, todos, toggleTodo, updateSite, refresh } = useData();
  const navigate = useNavigate();
  const now = new Date();
  const [year,  setYear]  = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [slideDir,      setSlideDir]      = useState(0);
  const [slideKey,      setSlideKey]      = useState(0);
  const [selectedDate,  setSelectedDate]  = useState(null);
  const [showDateModal, setShowDateModal] = useState(false);
  const [showPicker,    setShowPicker]    = useState(false);
  const [typeFilter,    setTypeFilter]    = useState('all');
  const [monthFilter,   setMonthFilter]   = useState(null);
  const [selectedSite,  setSelectedSite]  = useState(null);
  const [editingSite,   setEditingSite]   = useState(null);
  const [selectedTodo,  setSelectedTodo]  = useState(null);
  const touchStartX    = useRef(null);
  const touchStartY    = useRef(null);
  const touchStartTime = useRef(null);
  const calRef = useRef(null);

  const todayStr = toLocalDateStr(now);
  const calDays  = getDaysInMonth(year, month);
  const calFirst = getFirstDay(year, month);

  const goCal = (dir) => {
    setSlideDir(dir);
    setSlideKey(k => k + 1);
    if (dir === -1) {
      if (month === 0) { setYear(y => y - 1); setMonth(11); } else setMonth(m => m - 1);
    } else {
      if (month === 11) { setYear(y => y + 1); setMonth(0); } else setMonth(m => m + 1);
    }
  };

  const holidays = useMemo(() => {
    if (year >= 2024 && year <= 2030) {
      return Object.fromEntries(Object.entries(KR_HOLIDAYS).filter(([d]) => d.startsWith(`${year}-`)));
    }
    const result = {};
    for (const [mmdd, name] of FIXED_ANNUAL) result[`${year}-${mmdd}`] = name;
    return result;
  }, [year]);

  const eventMap = useMemo(() => {
    const map = {};
    const add = (dateStr, ev) => { if (!dateStr) return; if (!map[dateStr]) map[dateStr] = []; map[dateStr].push(ev); };
    if (typeFilter !== 'todo') {
      sites.forEach(s => {
        if ((typeFilter === 'all' || typeFilter === 'measure') && s.measureDate)
          add(s.measureDate, { type: 'measure', id: s.id, siteName: s.siteName, companyName: s.companyName });
        if ((typeFilter === 'all' || typeFilter === 'construct') && s.constructDate)
          add(s.constructDate, { type: 'construct', id: s.id, siteName: s.siteName, companyName: s.companyName });
        if ((typeFilter === 'all' || typeFilter === 'collect') && s.collectDate)
          add(s.collectDate, { type: 'collect', id: s.id, siteName: s.siteName, companyName: s.companyName });
      });
    }
    if (typeFilter === 'all' || typeFilter === 'todo') {
      todos.filter(t => t.completed !== 'true' && t.dueDate).forEach(t => {
        add(t.dueDate, { type: 'todo', id: t.id, siteName: t.siteName, content: t.content });
      });
    }
    return map;
  }, [sites, todos, typeFilter]);

  const cells = useMemo(() => {
    const prevY    = month === 0 ? year - 1 : year;
    const prevM    = month === 0 ? 11 : month - 1;
    const nextY    = month === 11 ? year + 1 : year;
    const nextM    = month === 11 ? 0 : month + 1;
    const prevDays = getDaysInMonth(prevY, prevM);
    const result   = [];
    for (let i = 0; i < calFirst; i++) {
      const d = prevDays - calFirst + 1 + i;
      result.push({ day: d, thisMonth: false, dateStr: toDateStr(prevY, prevM, d) });
    }
    for (let d = 1; d <= calDays; d++) {
      result.push({ day: d, thisMonth: true, dateStr: toDateStr(year, month, d) });
    }
    const remaining = 42 - result.length;
    for (let i = 1; i <= remaining; i++) {
      result.push({ day: i, thisMonth: false, dateStr: toDateStr(nextY, nextM, i) });
    }
    return result;
  }, [year, month, calFirst, calDays]);

  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  // 마지막 주가 전부 다음 달이면 그리지 않음 (5주 달은 5줄)
  const visibleCells = cells.slice(0, Math.ceil((calFirst + calDays) / 7) * 7);
  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth();
  const goToday = () => {
    const dir = year * 12 + month < now.getFullYear() * 12 + now.getMonth() ? 1 : -1;
    setYear(now.getFullYear());
    setMonth(now.getMonth());
    setSlideDir(dir);
    setSlideKey(k => k + 1);
  };

  // 밝은 색상 — 다크모드에서도 잘 보임
  const monthStats = [
    { type: 'measure',   label: '실측', color: '#60A5FA', count: sites.filter(s => s.measureDate?.startsWith(monthPrefix)).length },
    { type: 'construct', label: '시공', color: '#FB923C', count: sites.filter(s => s.constructDate?.startsWith(monthPrefix)).length },
    { type: 'collect',   label: '수금', color: '#F87171', count: sites.filter(s => s.collectDate?.startsWith(monthPrefix)).length },
    { type: 'todo',      label: '할일', color: '#34D399', count: todos.filter(t => t.dueDate?.startsWith(monthPrefix) && t.completed !== 'true').length },
  ];


  return (
    <PullToRefresh onRefresh={refresh}>
      <style>{`
        @keyframes calSlideLeft  { from { transform: translateX(40px);  opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        @keyframes calSlideRight { from { transform: translateX(-40px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
      `}</style>

      {/* Header: 연/월 + 이동 버튼 */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', padding: '18px 16px 12px' }}>
        <button onClick={() => setShowPicker(true)} style={{ background: 'transparent', padding: 0, textAlign: 'left' }} aria-label="연월 선택">
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-3)', letterSpacing: 0.2, marginBottom: 2 }}>{year}</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: 'var(--text-1)', letterSpacing: -0.8, lineHeight: 1, display: 'flex', alignItems: 'center', gap: 6 }}>
            {month + 1}월
            <span style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 4 }}>▾</span>
          </div>
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {!isCurrentMonth && (
            <button
              onClick={goToday}
              style={{ height: 36, padding: '0 14px', borderRadius: 18, fontSize: 13, fontWeight: 700, color: 'var(--primary)', background: 'var(--primary-light)' }}
            >
              오늘
            </button>
          )}
          <button className="cal-icon-btn" onClick={() => goCal(-1)} aria-label="이전 달">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <button className="cal-icon-btn" onClick={() => goCal(1)} aria-label="다음 달">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
      </div>

      {/* 유형 필터 칩 */}
      <div style={{ display: 'flex', gap: 6, padding: '0 16px 12px', overflowX: 'auto', scrollbarWidth: 'none' }}>
        {TYPE_KEYS.map(({ key, label }) => {
          const active = typeFilter === key;
          const cfg = PILL_CFG[key];
          return (
            <button
              key={key}
              className="cal-chip"
              onClick={() => setTypeFilter(key)}
              style={active ? {
                background: cfg ? cfg.bg : 'var(--text-1)',
                color: cfg ? cfg.color : 'var(--surface)',
                borderColor: cfg ? cfg.color : 'var(--text-1)',
              } : undefined}
            >
              {cfg && <span className="cal-chip-dot" style={{ background: cfg.color }} />}
              {label}
            </button>
          );
        })}
      </div>

      {/* Calendar */}
      <div
        data-calendar-swipe=""
        style={{ padding: '0 12px', userSelect: 'none', overflow: 'hidden' }}
        onTouchStart={e => {
          touchStartX.current    = e.touches[0].clientX;
          touchStartY.current    = e.touches[0].clientY;
          touchStartTime.current = Date.now();
          if (calRef.current) calRef.current.style.transition = 'none';
        }}
        onTouchMove={e => {
          if (touchStartX.current === null) return;
          const dx = e.touches[0].clientX - touchStartX.current;
          const dy = Math.abs(e.touches[0].clientY - touchStartY.current);
          if (dy > Math.abs(dx) * 1.2) return;
          if (calRef.current) calRef.current.style.transform = `translateX(${dx}px)`;
        }}
        onTouchEnd={e => {
          if (touchStartX.current === null) return;
          const dx      = e.changedTouches[0].clientX - touchStartX.current;
          const elapsed = Date.now() - touchStartTime.current;
          const velocity = Math.abs(dx) / Math.max(elapsed, 1);
          touchStartX.current = null; touchStartY.current = null; touchStartTime.current = null;
          if (Math.abs(dx) > 40 || (velocity > 0.35 && Math.abs(dx) > 15)) {
            if (calRef.current) { calRef.current.style.transition = 'none'; calRef.current.style.transform = ''; }
            goCal(dx < 0 ? 1 : -1);
          } else {
            if (calRef.current) {
              calRef.current.style.transition = 'transform 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
              calRef.current.style.transform = 'translateX(0)';
            }
          }
        }}
      >
        <div style={{ background: 'var(--surface)', borderRadius: 20, boxShadow: 'var(--shadow-sm)', overflow: 'hidden', padding: '6px 4px 4px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' }}>
            {WEEKDAYS.map((wd, i) => (
              <div key={wd} style={{
                textAlign: 'center', padding: '6px 0 8px', fontSize: 11, fontWeight: 700, letterSpacing: 0.5,
                color: i === 0 ? 'var(--red)' : i === 6 ? 'var(--primary)' : 'var(--text-3)',
              }}>
                {wd}
              </div>
            ))}
          </div>
          <div
            ref={calRef}
            key={slideKey}
            style={{
              display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)',
              animation: slideDir === -1 ? 'calSlideRight 0.25s ease' : slideDir === 1 ? 'calSlideLeft 0.25s ease' : 'none',
            }}
          >
            {visibleCells.map((cell, i) => {
              const dayOfWeek  = i % 7;
              const holiday    = holidays[cell.dateStr];
              const isHoliday  = !!holiday;
              const isToday    = cell.dateStr === todayStr;
              const isSelected = cell.dateStr === selectedDate && cell.thisMonth && !isToday;
              const events     = eventMap[cell.dateStr] || [];
              const showEvents = cell.thisMonth ? events.slice(0, 2) : [];
              const overflow   = cell.thisMonth ? Math.max(0, events.length - 2) : 0;

              const dayNumColor = isToday
                ? '#fff'
                : (isHoliday || dayOfWeek === 0) ? 'var(--red)'
                : dayOfWeek === 6 ? 'var(--primary)'
                : 'var(--text-1)';

              return (
                <div
                  key={`${cell.dateStr}-${i}`}
                  className="cal-cell"
                  onClick={() => { setSelectedDate(cell.dateStr); setShowDateModal(true); }}
                  style={{
                    minHeight: 78, padding: '5px 2px 4px',
                    borderTop: '1px solid var(--cal-line)',
                    cursor: 'pointer',
                    opacity: !cell.thisMonth ? 0.28 : 1,
                    display: 'flex', flexDirection: 'column', gap: 2,
                    overflow: 'hidden', minWidth: 0,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 2 }}>
                    <span style={{
                      width: 26, height: 26, borderRadius: '50%',
                      background: isToday ? 'var(--primary)' : 'transparent',
                      boxShadow: isSelected ? 'inset 0 0 0 1.5px var(--primary)' : isToday ? '0 2px 6px rgba(49,130,246,0.35)' : 'none',
                      color: dayNumColor,
                      fontSize: 14, fontWeight: isToday || isSelected ? 800 : 600,
                      fontVariantNumeric: 'tabular-nums',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                    }}>
                      {cell.day}
                    </span>
                  </div>
                  {holiday && cell.thisMonth && (
                    <div style={{ fontSize: 9, fontWeight: 600, color: 'var(--red)', textAlign: 'center', lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '0 2px' }}>
                      {holiday}
                    </div>
                  )}
                  {showEvents.map((ev, ei) => {
                    const cfg   = PILL_CFG[ev.type] || PILL_CFG.todo;
                    const label = ev.siteName || ev.content || '';
                    return (
                      <div key={ei} className="cal-pill" style={{ background: cfg.bg, color: cfg.color }}>
                        {label}
                      </div>
                    );
                  })}
                  {overflow > 0 && (
                    <div style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 700, textAlign: 'center', lineHeight: 1.4 }}>
                      +{overflow}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 이번달 현황 — 달력 아래 */}
      <div style={{ padding: '20px 16px 0' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginBottom: 10 }}>
          <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-1)', letterSpacing: -0.3 }}>{month + 1}월 일정</span>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-3)' }}>총 {monthStats.reduce((n, s) => n + s.count, 0)}건</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
          {monthStats.map(({ type, label, count }) => {
            const cfg = PILL_CFG[type];
            return (
              <button key={type} className="cal-stat" onClick={() => setMonthFilter({ type, label })}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: 'var(--text-2)', marginBottom: 8 }}>
                  <span className="cal-chip-dot" style={{ background: cfg.color }} />
                  {label}
                </div>
                <div style={{ fontSize: 24, fontWeight: 800, color: count ? 'var(--text-1)' : 'var(--text-4)', lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>
                  {count}<span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-3)', marginLeft: 2 }}>건</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Modals */}
      {showPicker && (
        <YearMonthPicker
          initYear={year}
          initMonth={month}
          onConfirm={(y, m) => {
            const dir = y !== year ? (y > year ? 1 : -1) : (m > month ? 1 : -1);
            setYear(y);
            setMonth(m);
            setSlideDir(dir);
            setSlideKey(k => k + 1);
            setShowPicker(false);
          }}
          onCancel={() => setShowPicker(false)}
        />
      )}

      {showDateModal && selectedDate && (
        <DateEventsModal
          dateStr={selectedDate}
          sites={sites}
          todos={todos}
          typeFilter={typeFilter}
          onClose={() => setShowDateModal(false)}
          onSelectSite={(site) => { setShowDateModal(false); setSelectedSite(site); }}
          onSelectTodo={(todo) => { setShowDateModal(false); setSelectedTodo(todo); }}
        />
      )}

      {monthFilter && (
        <MonthFilterModal
          type={monthFilter.type}
          label={monthFilter.label}
          sites={sites}
          todos={todos}
          monthPrefix={monthPrefix}
          onClose={() => setMonthFilter(null)}
          onSelectSite={(site) => { setMonthFilter(null); setSelectedSite(site); }}
          onSelectTodo={(todo) => { setMonthFilter(null); setSelectedTodo(todo); }}
        />
      )}
      {selectedSite && (
        <CalendarSiteDetailModal
          site={selectedSite}
          onClose={() => setSelectedSite(null)}
          onEdit={() => {
            // 현장탭으로 이동하지 않고 달력에서 바로 수정 (최신 데이터 기준)
            const fresh = sites.find(s => s.id === selectedSite.id) || selectedSite;
            setSelectedSite(null);
            setEditingSite(fresh);
          }}
        />
      )}
      {editingSite && (
        <SiteModal
          site={editingSite}
          companies={companies}
          onClose={() => setEditingSite(null)}
          onSave={(form) => { updateSite({ ...form, id: editingSite.id }); setEditingSite(null); }}
        />
      )}
      {selectedTodo && (
        <CalendarTodoDetailModal
          todo={selectedTodo}
          onClose={() => setSelectedTodo(null)}
          onToggle={toggleTodo}
        />
      )}
    </PullToRefresh>
  );
}

// ─── Row helpers ──────────────────────────────────────────────────────────────
function SiteEventRow({ event, onClick }) {
  const cfg = {
    measure:   { bg: '#DBEAFE', color: '#1E40AF', label: '실측' },
    construct: { bg: '#FFEDD5', color: '#C2410C', label: '시공' },
    collect:   { bg: '#FEE2E2', color: '#991B1B', label: '수금' },
  };
  const { bg, color, label } = cfg[event.type] || cfg.collect;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderBottom: '1px solid var(--border)', cursor: 'pointer' }} onClick={onClick}>
      <div style={{ width: 36, height: 36, borderRadius: 10, background: bg, color, fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        {label}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{event.siteName}</div>
        <div style={{ fontSize: 14, color: 'var(--text-3)', marginTop: 2 }}>{event.companyName}</div>
      </div>
    </div>
  );
}

function TodoRow({ todo, onClick }) {
  const todayStr  = toLocalDateStr();
  const isOverdue = todo.dueDate && todo.dueDate < todayStr && todo.completed !== 'true';
  const isDone    = todo.completed === 'true';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderBottom: '1px solid var(--border)', opacity: isDone ? 0.55 : 1, cursor: 'pointer' }} onClick={onClick}>
      <div style={{ width: 36, height: 36, borderRadius: 10, background: '#D1FAE5', color: '#065F46', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        {isDone ? '✓' : '할일'}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: isDone ? 'line-through' : 'none' }}>{todo.content}</div>
        <div style={{ fontSize: 14, color: 'var(--text-3)', marginTop: 2 }}>
          {todo.siteName}
          {todo.dueTime && ` · ${fmtDateTime(todo.dueDate, todo.dueTime).split(' ').slice(1).join(' ')}`}
        </div>
      </div>
      {isOverdue ? (
        <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 7px', borderRadius: 6, background: 'var(--red-light)', color: 'var(--red)', flexShrink: 0 }}>기한초과</span>
      ) : (
        <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 7px', borderRadius: 6, background: '#D1FAE5', color: '#065F46', flexShrink: 0 }}>할일</span>
      )}
    </div>
  );
}
