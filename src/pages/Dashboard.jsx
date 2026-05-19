import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useData } from '../context/DataContext';
import SwipeableItem from '../components/SwipeableItem';
import SwipeableModal from '../components/SwipeableModal';
import ThemeToggle from '../components/ThemeToggle';
import PullToRefresh from '../components/PullToRefresh';
import { fmtDate, fmtDateTime, toLocalDateStr } from '../utils/date';
import { isCompletedSite, StatusBadge, ImageViewer } from './Sites';

const QUICK_STATUSES = ['실측예정', '실측완료', '견적완료', '시공예정', '시공완료', '수금완료'];
const QUICK_STATUS_COLORS = {
  '실측예정': { bg: '#EFF6FF', color: '#3B82F6' },
  '실측완료': { bg: '#E0F2FE', color: '#0EA5E9' },
  '견적완료': { bg: '#F5F3FF', color: '#A78BFA' },
  '시공예정': { bg: '#FFF7ED', color: '#FB923C' },
  '시공완료': { bg: '#CCFBF1', color: '#0D9488' },
  '수금완료': { bg: '#FEF3C7', color: '#D97706' },
};

const STATUS_COMPANY_COLOR = {
  '실측예정': '#3B82F6',
  '실측완료': '#7DD3FC',
  '견적완료': '#A78BFA',
  '시공예정': '#FB923C',
  '시공완료': '#0D9488',
  '수금완료': '#D97706',
};

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const MONTHS   = ['1월','2월','3월','4월','5월','6월','7월','8월','9월','10월','11월','12월'];

function formatAmount(n) {
  if (n >= 100000000) return `${(n / 100000000).toFixed(1)}억`;
  if (n >= 10000)     return `${Math.floor(n / 10000)}만`;
  return n.toLocaleString();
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

// ─── Site Status Modal ────────────────────────────────────────────────────────
function SiteStatusModal({ status, color, sites, onClose, onSelectSite, onUpdateSite }) {
  const filtered = sites.filter(s => s.status === status);
  const [statusOverrides, setStatusOverrides] = useState({});
  const getStatus = (site) => statusOverrides[site.id] ?? site.status;
  const handleChange = (site, newStatus) => {
    setStatusOverrides(prev => ({ ...prev, [site.id]: newStatus }));
    onUpdateSite({ ...site, status: newStatus });
  };

  return (
    <SwipeableModal onClose={onClose}>
      <div className="modal-header">
        <span className="modal-title" style={{ color }}>{status}</span>
        <span style={{ fontSize: 14, color: 'var(--text-3)', marginLeft: 6 }}>{filtered.length}건</span>
        <button className="modal-close" style={{ marginLeft: 'auto' }} onClick={onClose}>✕</button>
      </div>
      <div className="modal-body" style={{ padding: 0 }}>
        {filtered.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-3)', fontSize: 15 }}>
            해당 현장이 없습니다
          </div>
        ) : (
          filtered.map((site, i) => {
            const curStatus = getStatus(site);
            const sc = QUICK_STATUS_COLORS[curStatus] || { bg: 'var(--bg)', color: 'var(--text-3)' };
            return (
              <div
                key={site.id}
                style={{ padding: '14px 16px', borderBottom: i < filtered.length - 1 ? '1px solid var(--border)' : 'none', cursor: 'pointer', background: 'var(--surface)' }}
                onClick={() => { onSelectSite(site); onClose(); }}
              >
                <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 4 }}>{site.siteName}</div>
                <div style={{ fontSize: 14, color: STATUS_COMPANY_COLOR[curStatus] || 'var(--primary)', fontWeight: 600, marginBottom: 6 }}>{site.companyName}</div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ fontSize: 13, display: 'flex', gap: 6, flexWrap: 'wrap', flex: 1 }}>
                    {site.measureDate && <span style={{ color: '#34D399' }}>{`실측 ${fmtDate(site.measureDate)}`}</span>}
                    {site.constructDate && <span style={{ color: '#FB923C' }}>{`시공 ${fmtDate(site.constructDate)}`}</span>}
                  </div>
                  <select
                    value={curStatus}
                    onClick={e => e.stopPropagation()}
                    onChange={e => { e.stopPropagation(); handleChange(site, e.target.value); }}
                    style={{ fontSize: 12, fontWeight: 700, padding: '0 4px', height: 30, width: 80, borderRadius: 6, background: sc.bg, color: sc.color, border: `1.5px solid ${sc.color}`, cursor: 'pointer', flexShrink: 0, marginTop: -5 }}
                  >
                    {QUICK_STATUSES.map(st => <option key={st} value={st}>{st}</option>)}
                  </select>
                </div>
              </div>
            );
          })
        )}
      </div>
    </SwipeableModal>
  );
}

// ─── Dashboard Site Detail Modal ──────────────────────────────────────────────
function DashboardSiteDetailModal({ site, onClose, onEdit, onUpdateSite }) {
  const [localStatus, setLocalStatus] = useState(site.status);
  const [viewer, setViewer] = useState(null);

  const handleStatusChange = (newStatus) => {
    setLocalStatus(newStatus);
    onUpdateSite({ ...site, status: newStatus });
  };

  const sc = QUICK_STATUS_COLORS[localStatus] || { bg: 'var(--bg)', color: 'var(--text-3)' };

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
            <select
              value={localStatus}
              onChange={e => handleStatusChange(e.target.value)}
              style={{ fontSize: 13, fontWeight: 700, padding: '0 8px', height: 32, borderRadius: 8, background: sc.bg, color: sc.color, border: `1.5px solid ${sc.color}`, cursor: 'pointer' }}
            >
              {QUICK_STATUSES.map(st => <option key={st} value={st}>{st}</option>)}
            </select>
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

// ─── Todo Detail Modal ────────────────────────────────────────────────────────
function TodoDetailModal({ todo, onClose, onToggle, onEdit }) {
  const todayStr = toLocalDateStr();
  const isOverdue = todo.dueDate && todo.dueDate < todayStr;

  return (
    <SwipeableModal onClose={onClose}>
      <div className="modal-header">
        <span className="modal-title">할 일 상세</span>
        <button className="modal-close" onClick={onClose}>✕</button>
      </div>
      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ fontSize: 14, color: 'var(--primary)', fontWeight: 600 }}>
          {todo.companyName}
          <span style={{ color: 'var(--text-3)', fontWeight: 400 }}> · {todo.siteName}</span>
        </div>
        <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--text-1)', lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
          {todo.content}
        </div>
        {todo.dueDate && (
          <div style={{ fontSize: 14, color: isOverdue ? 'var(--red)' : 'var(--text-3)', fontWeight: isOverdue ? 600 : 400 }}>
            {isOverdue ? '⚠ 마감 초과 · ' : '마감 · '}{fmtDateTime(todo.dueDate, todo.dueTime)}
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 13, color: 'var(--text-4)' }}>상태</span>
          <span style={{ fontSize: 13, fontWeight: 600, padding: '2px 8px', borderRadius: 12, background: 'var(--purple-light)', color: 'var(--purple)' }}>미완료</span>
        </div>
      </div>
      <div className="modal-footer">
        <button
          className="btn"
          style={{ flex: 1, background: '#E6FAF2', color: '#00C073', fontWeight: 700 }}
          onClick={() => { onToggle(todo); onClose(); }}
        >
          완료 처리
        </button>
        <button className="btn btn-primary" style={{ flex: 1 }} onClick={onEdit}>
          수정
        </button>
      </div>
    </SwipeableModal>
  );
}

// ─── Edit Todo Modal ──────────────────────────────────────────────────────────
function EditTodoModal({ todo, onClose, onSave }) {
  const [form, setForm] = useState({ content: todo.content || '', dueDate: todo.dueDate || '', dueTime: todo.dueTime || '' });
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const contentRef = useRef(null);

  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.style.height = 'auto';
      contentRef.current.style.height = Math.min(contentRef.current.scrollHeight, 200) + 'px';
    }
  }, [form.content]);

  const handleSave = () => {
    if (!form.content.trim()) return alert('할 일 내용을 입력하세요');
    onSave({ ...todo, ...form });
    onClose();
  };

  return (
    <SwipeableModal onClose={onClose}>
      <div className="modal-header">
        <span className="modal-title">할 일 수정</span>
        <button className="modal-close" onClick={onClose}>✕</button>
      </div>
      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ fontSize: 13, color: 'var(--primary)', fontWeight: 600 }}>
          {todo.companyName}
          <span style={{ color: 'var(--text-3)', fontWeight: 400 }}> · {todo.siteName}</span>
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">할 일 내용 *</label>
          <textarea
            ref={contentRef}
            className="form-input"
            value={form.content}
            onChange={e => set('content', e.target.value)}
            placeholder="할 일 입력"
            style={{ minHeight: 100, maxHeight: 200, resize: 'none', overflowY: 'auto' }}
          />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">날짜/시간</label>
          <DateTimeField date={form.dueDate} time={form.dueTime} onDateChange={v => set('dueDate', v)} onTimeChange={v => set('dueTime', v)} />
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-secondary" style={{ flex: 1 }} onClick={onClose}>취소</button>
        <button className="btn btn-primary" style={{ flex: 2 }} onClick={handleSave}>저장</button>
      </div>
    </SwipeableModal>
  );
}

// ─── Add Todo Modal ───────────────────────────────────────────────────────────
function AddTodoModal({ companies, sites, onClose, onSave }) {
  const [companyName, setCompanyName] = useState(companies[0]?.name || '');
  const [siteId, setSiteId] = useState('');
  const [form, setForm] = useState({ content: '', dueDate: '', dueTime: '' });
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const companySites = sites.filter(s => s.companyName === companyName);
  const contentRef = useRef(null);

  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.style.height = 'auto';
      contentRef.current.style.height = Math.min(contentRef.current.scrollHeight, 200) + 'px';
    }
  }, [form.content]);

  const handleSave = () => {
    if (!form.content.trim()) return alert('할 일 내용을 입력하세요');
    const site = sites.find(s => s.id === siteId) || companySites[0];
    if (!site) return alert('현장을 선택하세요');
    onSave({ ...form, siteId: site.id, siteName: site.siteName, companyName: site.companyName });
    onClose();
  };

  return (
    <SwipeableModal onClose={onClose}>
      <div className="modal-header">
        <span className="modal-title">할 일 추가</span>
        <button className="modal-close" onClick={onClose}>✕</button>
      </div>
      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">업체</label>
          <select className="form-input" value={companyName} onChange={e => { setCompanyName(e.target.value); setSiteId(''); }}>
            {companies.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
          </select>
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">현장</label>
          <select className="form-input" value={siteId} onChange={e => setSiteId(e.target.value)}>
            <option value="">현장 선택</option>
            {companySites.map(s => <option key={s.id} value={s.id}>{s.siteName}</option>)}
          </select>
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">할 일 내용 *</label>
          <textarea
            ref={contentRef}
            className="form-input"
            value={form.content}
            onChange={e => set('content', e.target.value)}
            placeholder="할 일 입력"
            style={{ minHeight: 100, maxHeight: 200, resize: 'none', overflowY: 'auto' }}
          />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">날짜/시간</label>
          <DateTimeField date={form.dueDate} time={form.dueTime} onDateChange={v => set('dueDate', v)} onTimeChange={v => set('dueTime', v)} />
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-secondary" style={{ flex: 1 }} onClick={onClose}>취소</button>
        <button className="btn btn-primary" style={{ flex: 2 }} onClick={handleSave}>저장</button>
      </div>
    </SwipeableModal>
  );
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const { sites, companies, todos, loading, toggleTodo, addTodo, editTodo, deleteTodo, deleteSite, updateSite, refresh } = useData();
  const navigate = useNavigate();
  const [showAddTodo, setShowAddTodo] = useState(false);
const [selectedTodo, setSelectedTodo] = useState(null);
  const [editingTodo, setEditingTodo] = useState(null);
  const [statusFilter, setStatusFilter] = useState(null);
  const [selectedSite, setSelectedSite] = useState(null);
  const [activeSiteViewer, setActiveSiteViewer] = useState(null);
  const [showAllActiveSites, setShowAllActiveSites] = useState(false);
  const [showCompletedActive, setShowCompletedActive] = useState(false);
  const today = new Date();
  const todayStr = toLocalDateStr(today);
  const d7 = new Date(today); d7.setDate(d7.getDate() + 7);
  const sevenDaysStr = toLocalDateStr(d7);

  const TYPE_LABEL = { measure: '실측', construct: '시공', collect: '수금' };
  const TYPE_CLASS  = { measure: 'measure', construct: 'construct', collect: 'collect' };

  const allTodayEvents = [
    ...sites.filter(s => s.measureDate   === todayStr).map(s => ({ ...s, type: 'measure' })),
    ...sites.filter(s => s.constructDate === todayStr).map(s => ({ ...s, type: 'construct' })),
    ...sites.filter(s => s.collectDate   === todayStr).map(s => ({ ...s, type: 'collect' })),
  ];

  // 디버그: 오늘 일정 비교 결과 (문제 해결 후 제거 가능)
  console.log('[오늘 일정 디버그] todayStr:', todayStr, '/ UTC:', new Date().toISOString().slice(0, 10));
  console.log('[오늘 일정 디버그] 매칭된 일정:', allTodayEvents.length, '건');
  if (sites.length > 0) {
    console.log('[오늘 일정 디버그] 현장 날짜 목록:', sites.map(s => ({
      name: s.siteName,
      measureDate: s.measureDate || '-',
      constructDate: s.constructDate || '-',
      measureMatch: s.measureDate === todayStr,
      constructMatch: s.constructDate === todayStr,
    })));
  }

  const STATUS_ACTIVE_ORDER = { '실측예정': 0, '실측완료': 1, '견적완료': 2, '시공예정': 3 };
  const mainActiveSites = sites
    .filter(s => !isCompletedSite(s) && s.status !== '취소' && s.status !== '시공완료')
    .sort((a, b) => {
      const dateA = a.measureDate || a.constructDate || '9999-99-99';
      const dateB = b.measureDate || b.constructDate || '9999-99-99';
      return dateA.localeCompare(dateB);
    });
  const completedActiveSites = sites
    .filter(s => s.status === '시공완료')
    .sort((a, b) => (a.constructDate || '9999').localeCompare(b.constructDate || '9999'));

  const incompleteTodos = (todos || []).filter(t => t.completed !== 'true');

  const todoGroups = (() => {
    const companyMap = {};
    const companyOrder = [];
    incompleteTodos.forEach(todo => {
      const site = sites.find(s => s.id === todo.siteId);
      const company = site?.companyName || todo.companyName || '기타';
      const siteName = todo.siteName || '기타';
      const siteKey = todo.siteId || siteName;
      if (!companyMap[company]) { companyMap[company] = { siteMap: {}, siteOrder: [] }; companyOrder.push(company); }
      if (!companyMap[company].siteMap[siteKey]) { companyMap[company].siteMap[siteKey] = { siteName, siteKey, todos: [] }; companyMap[company].siteOrder.push(siteKey); }
      companyMap[company].siteMap[siteKey].todos.push(todo);
    });
    return companyOrder.sort((a, b) => a.localeCompare(b, 'ko')).map(company => ({
      companyName: company,
      sites: companyMap[company].siteOrder.map(sk => {
        const sg = companyMap[company].siteMap[sk];
        return {
          siteName: sg.siteName, siteKey: sk,
          todos: [...sg.todos].sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999')),
        };
      }),
    }));
  })();

  const scheduleMap = {};
  const scheduleOrder = [];
  const ensureCompany = (name) => {
    if (!scheduleMap[name]) { scheduleMap[name] = { measure: 0, construct: 0, todo: 0 }; scheduleOrder.push(name); }
  };
  for (let i = 1; i <= 7; i++) {
    const d = new Date(today); d.setDate(d.getDate() + i);
    const ds = toLocalDateStr(d);
    sites.forEach(s => {
      if (s.measureDate === ds || s.constructDate === ds) {
        ensureCompany(s.companyName);
        if (s.measureDate === ds)   scheduleMap[s.companyName].measure++;
        if (s.constructDate === ds) scheduleMap[s.companyName].construct++;
      }
    });
  }
  (todos || []).filter(t => t.dueDate && t.dueDate > todayStr && t.dueDate <= sevenDaysStr && t.completed !== 'true').forEach(t => {
    const site = sites.find(s => s.id === t.siteId);
    const company = site?.companyName || t.siteName || '기타';
    ensureCompany(company);
    scheduleMap[company].todo++;
  });
  const scheduleGroups = scheduleOrder.map(name => ({ name, ...scheduleMap[name] }));

  const statItems = [
    { label: '실측예정', value: sites.filter(s => s.status === '실측예정').length, color: '#3B82F6' },
    { label: '실측완료', value: sites.filter(s => s.status === '실측완료').length, color: '#0EA5E9' },
    { label: '견적완료', value: sites.filter(s => s.status === '견적완료').length, color: '#A78BFA' },
    { label: '시공예정', value: sites.filter(s => s.status === '시공예정').length, color: '#FB923C' },
    { label: '시공완료', value: sites.filter(s => s.status === '시공완료').length, color: '#0D9488' },
    { label: '수금완료', value: sites.filter(s => s.status === '수금완료').length, color: '#D97706' },
  ];

  const displayedMainSites = showAllActiveSites ? mainActiveSites : mainActiveSites.slice(0, 5);

  const skBase = { background: 'var(--border)', borderRadius: 4, animation: 'skeletonPulse 1.5s ease-in-out infinite' };
  const DashboardSkeleton = () => (
    <>
      <div className="section">
        <div className="section-title">전체 현황</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {[...Array(6)].map((_, i) => (
            <div key={i} style={{ background: 'var(--surface)', borderRadius: 'var(--radius)', padding: '14px 10px', boxShadow: 'var(--shadow-sm)', textAlign: 'center' }}>
              <div style={{ ...skBase, height: 14, marginBottom: 8 }} />
              <div style={{ ...skBase, height: 32, width: '60%', margin: '0 auto' }} />
            </div>
          ))}
        </div>
      </div>
      <div className="section">
        <div className="section-title">할 일</div>
        <div className="card">
          {[...Array(3)].map((_, i) => (
            <div key={i} style={{ padding: '12px 16px', borderBottom: i < 2 ? '1px solid var(--border)' : 'none' }}>
              <div style={{ ...skBase, height: 16, marginBottom: 8 }} />
              <div style={{ ...skBase, height: 12, width: '50%' }} />
            </div>
          ))}
        </div>
      </div>
      <div className="section">
        <div className="section-title">오늘 일정</div>
        <div className="card">
          {[...Array(2)].map((_, i) => (
            <div key={i} style={{ padding: '14px 16px', borderBottom: i < 1 ? '1px solid var(--border)' : 'none', display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ ...skBase, width: 8, height: 8, borderRadius: '50%', flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <div style={{ ...skBase, height: 16, marginBottom: 6 }} />
                <div style={{ ...skBase, height: 12, width: '40%' }} />
              </div>
              <div style={{ ...skBase, height: 24, width: 50, borderRadius: 12 }} />
            </div>
          ))}
        </div>
      </div>
      <div className="section">
        <div className="section-title">진행 중 현장</div>
        <div className="card">
          {[...Array(3)].map((_, i) => (
            <div key={i} style={{ padding: '12px 16px', borderBottom: i < 2 ? '1px solid var(--border)' : 'none' }}>
              <div style={{ ...skBase, height: 17, marginBottom: 6, width: '60%' }} />
              <div style={{ ...skBase, height: 15, marginBottom: 8, width: '40%' }} />
              <div style={{ ...skBase, height: 30, width: 120, borderRadius: 8 }} />
            </div>
          ))}
        </div>
      </div>
    </>
  );

  return (
    <PullToRefresh onRefresh={refresh}>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div className="page-title">보운창호 거래처 관리</div>
            <div className="page-subtitle">
              {today.getFullYear()}년 {MONTHS[today.getMonth()]} {today.getDate()}일 ({WEEKDAYS[today.getDay()]})
            </div>
          </div>
          <ThemeToggle />
        </div>
      </div>

      {loading ? <DashboardSkeleton /> : (
        <>
          {/* 1. 전체현황 */}
          <div className="section">
            <div className="section-title">전체 현황</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {statItems.map(({ label, value, color }) => (
                <div
                  key={label}
                  style={{ background: 'var(--surface)', borderRadius: 'var(--radius)', padding: '14px 10px', boxShadow: 'var(--shadow-sm)', textAlign: 'center', cursor: 'pointer', transition: 'opacity 0.15s' }}
                  onClick={() => setStatusFilter({ label, color })}
                >
                  <div style={{ fontSize: 14, fontWeight: 600, color, marginBottom: 6 }}>{label}</div>
                  <div style={{ fontSize: 32, fontWeight: 800, color: 'var(--text-1)', lineHeight: 1 }}>
                    {value}
                    <span style={{ fontSize: 13, color: 'var(--text-3)', marginLeft: 2 }}>건</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 2. 할일 */}
          <div className="section">
            <div className="section-title">
              할 일
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {incompleteTodos.length > 0 && (
                  <span style={{ background: 'var(--purple-light)', color: 'var(--purple)', borderRadius: 20, padding: '2px 8px', fontSize: 12, fontWeight: 600 }}>
                    {incompleteTodos.length}개
                  </span>
                )}
                <button
                  onClick={() => setShowAddTodo(true)}
                  style={{ fontSize: 13, fontWeight: 600, color: 'var(--primary)', background: 'var(--primary-light)', padding: '4px 10px', borderRadius: 8 }}
                >
                  + 추가
                </button>
              </div>
            </div>

            {todoGroups.length === 0 ? (
              <div className="card card-padding" style={{ minHeight: 80, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-3)', fontSize: 16 }}>
                미완료 할 일이 없습니다
              </div>
            ) : (
              <div className="card" style={{ overflow: 'hidden' }}>
                {todoGroups.map((group, gi) => (
                  <div key={group.companyName}>
                    <div style={{ padding: '10px 16px 6px', fontSize: 18, fontWeight: 800, color: 'var(--text-1)', borderTop: gi > 0 ? '2px solid var(--border)' : 'none' }}>
                      {group.companyName}
                    </div>
                    {group.sites.map(sg => (
                      <div key={sg.siteKey}>
                        <div style={{ padding: '4px 16px 4px 20px', fontSize: 14, fontWeight: 600, color: 'var(--primary)' }}>
                          {sg.siteName}
                        </div>
                        {sg.todos.map((todo) => {
                          const isOverdue = todo.dueDate && todo.dueDate < todayStr;
                          return (
                            <SwipeableItem key={todo.id} onDelete={() => deleteTodo(todo.id)}>
                              <div
                                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 16px 8px 28px', borderBottom: '1px solid var(--border)', background: 'var(--surface)', cursor: 'pointer' }}
                                onClick={() => setSelectedTodo(todo)}
                              >
                                <button
                                  onClick={(e) => { e.stopPropagation(); toggleTodo(todo); }}
                                  style={{
                                    width: 22, height: 22, borderRadius: 6, flexShrink: 0,
                                    border: `2px solid var(--border)`,
                                    background: 'transparent',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    color: '#fff', fontSize: 11, fontWeight: 700,
                                  }}
                                />
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div style={{ fontSize: 16, color: 'var(--text-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {todo.content}
                                  </div>
                                  {todo.dueDate && (
                                    <div style={{ fontSize: 14, marginTop: 2, color: isOverdue ? 'var(--red)' : 'var(--text-4)', fontWeight: isOverdue ? 600 : 400 }}>
                                      {isOverdue && '⚠ '}{fmtDateTime(todo.dueDate, todo.dueTime)}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </SwipeableItem>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3. 오늘 일정 */}
          <div className="section">
            <div className="section-title">
              오늘 일정
              {allTodayEvents.length > 0 && (
                <span style={{ background: 'var(--primary)', color: '#fff', borderRadius: 20, padding: '2px 8px', fontSize: 12, fontWeight: 600 }}>
                  {allTodayEvents.length}건
                </span>
              )}
            </div>
            {allTodayEvents.length === 0 ? (
              <div className="card card-padding" style={{ minHeight: 80, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-3)', fontSize: 16 }}>
                오늘 예정된 일정이 없습니다
              </div>
            ) : (
              <div className="card">
                {allTodayEvents.map((ev, i) => (
                  <div key={`${ev.id}-${ev.type}-${i}`} className="event-item" style={{ padding: '14px 16px' }} onClick={() => setSelectedSite(ev)}>
                    <div className={`event-dot ${TYPE_CLASS[ev.type]}`} />
                    <div className="event-info">
                      <div className="event-name">{ev.siteName}</div>
                      <div className="event-company">{ev.companyName}</div>
                    </div>
                    <span className={`event-badge ${TYPE_CLASS[ev.type]}`}>{TYPE_LABEL[ev.type]}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. 향후 일정 */}
          {scheduleGroups.length > 0 && (
            <div className="section">
              <div className="section-title">
                향후 일정
                <button className="section-link" onClick={() => navigate('/calendar')}>달력 보기</button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {scheduleGroups.map((g) => (
                  <div
                    key={g.name}
                    style={{ background: 'var(--surface)', borderRadius: 'var(--radius)', padding: '12px', boxShadow: 'var(--shadow-sm)', cursor: 'pointer' }}
                    onClick={() => navigate('/sites', { state: { companyFilter: g.name } })}
                  >
                    <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-1)', marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.name}</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {g.measure > 0 && <span style={{ fontSize: 12, color: '#34D399', fontWeight: 600 }}>실측 {g.measure}건</span>}
                      {g.construct > 0 && <span style={{ fontSize: 12, color: '#FB923C', fontWeight: 600 }}>시공 {g.construct}건</span>}
                      {g.todo > 0 && <span style={{ fontSize: 12, color: 'var(--purple)', fontWeight: 600 }}>할일 {g.todo}건</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. 진행중 현장 */}
          {(mainActiveSites.length > 0 || completedActiveSites.length > 0) && (
            <div className="section">
              <div className="section-title">진행 중 현장</div>
              <div className="card" style={{ overflow: 'hidden' }}>
                {displayedMainSites.map((site, idx) => {
                  const sc = QUICK_STATUS_COLORS[site.status] || { bg: 'var(--bg)', color: 'var(--text-3)' };
                  const viewerImages = [
                    site.measureImageUrl && { url: site.measureImageUrl, label: '실측지' },
                    site.quoteImageUrl   && { url: site.quoteImageUrl,   label: '견적서' },
                  ].filter(Boolean);
                  return (
                    <SwipeableItem key={site.id} onDelete={() => deleteSite(site.id)}>
                      <div
                        style={{ background: 'var(--surface)', borderBottom: idx < displayedMainSites.length - 1 ? '1px solid var(--border)' : 'none', padding: '12px 16px', cursor: 'pointer' }}
                        onClick={() => setSelectedSite(site)}
                      >
                        <div style={{ display: 'flex', gap: 10 }}>
                          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                            <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 2 }}>
                              {site.companyName}
                            </div>
                            <div style={{ fontSize: 15, color: 'var(--primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 4 }}>
                              {site.siteName}
                            </div>
                            {(site.measureDate || site.constructDate) && (
                              <div style={{ fontSize: 13, marginBottom: 4, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                {site.measureDate && <span style={{ color: '#34D399' }}>{`실측 ${fmtDate(site.measureDate)}`}</span>}
                                {site.constructDate && <span style={{ color: '#FB923C' }}>{`시공 ${fmtDate(site.constructDate)}`}</span>}
                              </div>
                            )}
                            {site.memo && (
                              <div style={{ fontSize: 13, color: 'var(--text-4)', marginBottom: 6, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', lineHeight: 1.4 }}>
                                {site.memo}
                              </div>
                            )}
                            <select
                              value={site.status || QUICK_STATUSES[0]}
                              onClick={e => e.stopPropagation()}
                              onChange={e => { e.stopPropagation(); updateSite({ ...site, status: e.target.value }); }}
                              style={{ fontSize: 13, fontWeight: 700, padding: '0 8px', height: 30, width: 140, borderRadius: 8, background: sc.bg, color: sc.color, border: `1.5px solid ${sc.color}`, cursor: 'pointer' }}
                            >
                              {QUICK_STATUSES.map(st => <option key={st} value={st}>{st}</option>)}
                            </select>
                          </div>
                          {viewerImages.length > 0 && (
                            <div style={{ display: 'flex', gap: 4, flexShrink: 0, alignSelf: 'flex-end' }}>
                              {site.measureImageUrl && (
                                <img
                                  src={site.measureImageUrl} alt="실측지"
                                  style={{ width: 70, height: 100, borderRadius: 8, objectFit: 'cover', cursor: 'zoom-in', display: 'block' }}
                                  onClick={e => { e.stopPropagation(); setActiveSiteViewer({ images: viewerImages, startIndex: 0 }); }}
                                />
                              )}
                              {site.quoteImageUrl && (
                                <img
                                  src={site.quoteImageUrl} alt="견적서"
                                  style={{ width: 70, height: 100, borderRadius: 8, objectFit: 'cover', cursor: 'zoom-in', display: 'block' }}
                                  onClick={e => { e.stopPropagation(); setActiveSiteViewer({ images: viewerImages, startIndex: site.measureImageUrl ? 1 : 0 }); }}
                                />
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </SwipeableItem>
                  );
                })}
                {mainActiveSites.length > 5 && !showAllActiveSites && (
                  <div
                    style={{ padding: '12px 16px', textAlign: 'center', fontSize: 14, color: 'var(--primary)', fontWeight: 600, cursor: 'pointer', borderTop: '1px solid var(--border)', background: 'var(--surface)' }}
                    onClick={() => setShowAllActiveSites(true)}
                  >
                    +{mainActiveSites.length - 5}건 더보기
                  </div>
                )}
                {showAllActiveSites && mainActiveSites.length > 5 && (
                  <div
                    style={{ padding: '12px 16px', textAlign: 'center', fontSize: 14, color: 'var(--text-3)', fontWeight: 600, cursor: 'pointer', borderTop: '1px solid var(--border)', background: 'var(--surface)' }}
                    onClick={() => setShowAllActiveSites(false)}
                  >
                    접기
                  </div>
                )}
                {/* 시공완료 - 하단 접기 처리 */}
                {completedActiveSites.length > 0 && (
                  <>
                    <button
                      onClick={() => setShowCompletedActive(prev => !prev)}
                      style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', padding: '10px 16px', fontSize: 13, fontWeight: 600, color: '#0D9488', borderTop: '1px solid var(--border)', background: '#F0FDF9' }}
                    >
                      <span style={{ display: 'inline-block', transform: showCompletedActive ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 0.2s', fontSize: 11 }}>▼</span>
                      시공완료 {completedActiveSites.length}개
                    </button>
                    {showCompletedActive && completedActiveSites.map((site, idx) => {
                      const sc = QUICK_STATUS_COLORS[site.status] || { bg: 'var(--bg)', color: 'var(--text-3)' };
                      const viewerImages = [
                        site.measureImageUrl && { url: site.measureImageUrl, label: '실측지' },
                        site.quoteImageUrl   && { url: site.quoteImageUrl,   label: '견적서' },
                      ].filter(Boolean);
                      return (
                        <SwipeableItem key={site.id} onDelete={() => deleteSite(site.id)}>
                          <div
                            style={{ background: 'var(--surface)', borderBottom: idx < completedActiveSites.length - 1 ? '1px solid var(--border)' : 'none', padding: '12px 16px', cursor: 'pointer', opacity: 0.85 }}
                            onClick={() => setSelectedSite(site)}
                          >
                            <div style={{ display: 'flex', gap: 10 }}>
                              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                                <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 2 }}>
                                  {site.companyName}
                                </div>
                                <div style={{ fontSize: 15, color: 'var(--primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 4 }}>
                                  {site.siteName}
                                </div>
                                {(site.measureDate || site.constructDate) && (
                                  <div style={{ fontSize: 13, marginBottom: 4, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                    {site.measureDate && <span style={{ color: '#34D399' }}>{`실측 ${fmtDate(site.measureDate)}`}</span>}
                                    {site.constructDate && <span style={{ color: '#FB923C' }}>{`시공 ${fmtDate(site.constructDate)}`}</span>}
                                  </div>
                                )}
                                {site.memo && (
                                  <div style={{ fontSize: 13, color: 'var(--text-4)', marginBottom: 6, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', lineHeight: 1.4 }}>
                                    {site.memo}
                                  </div>
                                )}
                                <select
                                  value={site.status || QUICK_STATUSES[0]}
                                  onClick={e => e.stopPropagation()}
                                  onChange={e => { e.stopPropagation(); updateSite({ ...site, status: e.target.value }); }}
                                  style={{ fontSize: 13, fontWeight: 700, padding: '0 8px', height: 30, width: 140, borderRadius: 8, background: sc.bg, color: sc.color, border: `1.5px solid ${sc.color}`, cursor: 'pointer' }}
                                >
                                  {QUICK_STATUSES.map(st => <option key={st} value={st}>{st}</option>)}
                                </select>
                              </div>
                              {viewerImages.length > 0 && (
                                <div style={{ display: 'flex', gap: 4, flexShrink: 0, alignSelf: 'flex-end' }}>
                                  {site.measureImageUrl && (
                                    <img
                                      src={site.measureImageUrl} alt="실측지"
                                      style={{ width: 70, height: 100, borderRadius: 8, objectFit: 'cover', cursor: 'zoom-in', display: 'block' }}
                                      onClick={e => { e.stopPropagation(); setActiveSiteViewer({ images: viewerImages, startIndex: 0 }); }}
                                    />
                                  )}
                                  {site.quoteImageUrl && (
                                    <img
                                      src={site.quoteImageUrl} alt="견적서"
                                      style={{ width: 70, height: 100, borderRadius: 8, objectFit: 'cover', cursor: 'zoom-in', display: 'block' }}
                                      onClick={e => { e.stopPropagation(); setActiveSiteViewer({ images: viewerImages, startIndex: site.measureImageUrl ? 1 : 0 }); }}
                                    />
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </SwipeableItem>
                      );
                    })}
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {showAddTodo && (
        <AddTodoModal companies={companies} sites={sites} onClose={() => setShowAddTodo(false)} onSave={addTodo} />
      )}
      {selectedTodo && !editingTodo && (
        <TodoDetailModal
          todo={selectedTodo}
          onClose={() => setSelectedTodo(null)}
          onToggle={toggleTodo}
          onEdit={() => { setEditingTodo(selectedTodo); setSelectedTodo(null); }}
        />
      )}
      {editingTodo && (
        <EditTodoModal
          todo={editingTodo}
          onClose={() => setEditingTodo(null)}
          onSave={editTodo}
        />
      )}
      {statusFilter && (
        <SiteStatusModal
          status={statusFilter.label}
          color={statusFilter.color}
          sites={sites}
          onClose={() => setStatusFilter(null)}
          onSelectSite={(site) => {
            setStatusFilter(null);
            setSelectedSite(site);
          }}
          onUpdateSite={updateSite}
        />
      )}
      {selectedSite && (
        <DashboardSiteDetailModal
          site={selectedSite}
          onClose={() => setSelectedSite(null)}
          onUpdateSite={updateSite}
          onEdit={() => {
            const id = selectedSite.id;
            setSelectedSite(null);
            navigate('/sites', { state: { editSiteId: id } });
          }}
        />
      )}
      {activeSiteViewer && (
        <ImageViewer
          images={activeSiteViewer.images}
          startIndex={activeSiteViewer.startIndex}
          onClose={() => setActiveSiteViewer(null)}
        />
      )}
    </PullToRefresh>
  );
}
