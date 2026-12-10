import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useData } from '../context/DataContext';
import SwipeableItem from '../components/SwipeableItem';
import SwipeableModal from '../components/SwipeableModal';
import ThemeToggle from '../components/ThemeToggle';
import PullToRefresh from '../components/PullToRefresh';
import { fmtDate, fmtDateTime, toLocalDateStr, fmtTime } from '../utils/date';
import { isCompletedSite, ImageViewer, SiteModal, SiteAttachments, STATUS_OPTIONS, statusOptionsFor } from './Sites';
import { SACHUM_OPTIONS, SACHUM_STYLE, TEAM_OPTIONS, teamStyle, getImageList, getSiteImages, compareBySchedule, hasAS, hasASContent, AS_COLOR, AS_DONE } from '../utils/siteFields';

const QUICK_STATUSES = STATUS_OPTIONS;
const QUICK_STATUS_COLORS = {
  '실측예정': { bg: '#EFF6FF', color: '#3B82F6' },
  '실측완료': { bg: '#E0F2FE', color: '#0EA5E9' },
  '견적완료': { bg: '#F5F3FF', color: '#A78BFA' },
  '시공예정': { bg: '#FFF7ED', color: '#FB923C' },
  '시공완료': { bg: '#CCFBF1', color: '#0D9488' },
  '수금완료': { bg: '#FEF3C7', color: '#D97706' },
  'AS완료':   { bg: '#DCFCE7', color: '#16A34A' },
};

const STATUS_COMPANY_COLOR = {
  '실측예정': '#3B82F6',
  '실측완료': '#7DD3FC',
  '견적완료': '#A78BFA',
  '시공예정': '#FB923C',
  '시공완료': '#0D9488',
  '수금완료': '#D97706',
  'AS완료':   '#16A34A',
};

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const MONTHS   = ['1월','2월','3월','4월','5월','6월','7월','8월','9월','10월','11월','12월'];

function formatAmount(n) {
  if (n >= 100000000) return `${(n / 100000000).toFixed(1)}억`;
  if (n >= 10000)     return `${Math.floor(n / 10000)}만`;
  return n.toLocaleString();
}

// ─── DateTime Field ───────────────────────────────────────────────────────────
function DateTimeField({ date, time, onDateChange, onTimeChange }) {
  const combined = date ? `${date}T${time || '09:00'}` : '';
  return (
    <input
      type="datetime-local"
      className="form-input"
      value={combined}
      onChange={e => {
        const v = e.target.value;
        if (!v) { onDateChange(''); onTimeChange(''); return; }
        const [d, t] = v.split('T');
        onDateChange(d || '');
        onTimeChange(t ? t.slice(0, 5) : '');
      }}
      style={{ minHeight: 42, fontSize: 16 }}
    />
  );
}

// ─── Site Status Modal ────────────────────────────────────────────────────────
function SiteStatusModal({ status, color, sites, onClose, onSelectSite, onUpdateSite }) {
  const filtered = status === 'AS' ? sites.filter(hasAS) : sites.filter(s => s.status === status);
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
                    {status === 'AS' && (
                      <span style={{ fontWeight: 600 }}>
                        <span style={{ color: AS_COLOR }}>AS </span>
                        {site.asDate ? (
                          <>
                            <span style={{ color: 'var(--as-date)' }}>{fmtDate(site.asDate)}</span>
                            {site.asTime && <span style={{ color: 'var(--as-time)', marginLeft: 4 }}>{fmtTime(site.asTime)}</span>}
                          </>
                        ) : <span style={{ color: 'var(--text-3)' }}>날짜 미정</span>}
                      </span>
                    )}
                    {site.measureDate && <span style={{ color: '#34D399' }}>{`실측 ${fmtDate(site.measureDate)}`}</span>}
                    {site.constructDate && <span style={{ color: '#FB923C' }}>{`시공 ${fmtDate(site.constructDate)}`}</span>}
                  </div>
                  {status === 'AS' ? (
                    <button
                      onClick={e => {
                        e.stopPropagation();
                        if (window.confirm(`'${site.siteName}' AS를 완료 처리할까요?`)) onUpdateSite({ id: site.id, asStatus: AS_DONE });
                      }}
                      style={{ fontSize: 13, fontWeight: 700, height: 30, padding: '0 10px', borderRadius: 6, background: 'var(--green-light)', color: 'var(--green)', border: '1.5px solid var(--green)', flexShrink: 0, marginTop: -5 }}
                    >
                      AS완료
                    </button>
                  ) : (
                  <select
                    value={curStatus}
                    onClick={e => e.stopPropagation()}
                    onChange={e => { e.stopPropagation(); handleChange(site, e.target.value); }}
                    style={{ fontSize: 12, fontWeight: 700, padding: '0 4px', height: 30, width: 80, borderRadius: 6, background: sc.bg, color: sc.color, border: `1.5px solid ${sc.color}`, cursor: 'pointer', flexShrink: 0, marginTop: -5 }}
                  >
                    {statusOptionsFor(curStatus).map(st => <option key={st} value={st}>{st}</option>)}
                  </select>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </SwipeableModal>
  );
}

// ─── 현장상태 / 사춤현황 / 시공팀 선택 ─────────────────────────────────────────
function SiteSelects({ values, onChange, height = 30 }) {
  const sc = QUICK_STATUS_COLORS[values.status] || { bg: 'var(--bg)', color: 'var(--text-3)' };
  const sa = SACHUM_STYLE[values.sachumStatus];
  const team = values.constructTeam ? teamStyle(values.constructTeam) : null;
  const base = { flex: 1, minWidth: 0, fontSize: 13, fontWeight: 700, padding: '0 4px', height, borderRadius: 8, cursor: 'pointer' };
  const emptyStyle = { background: 'var(--bg)', color: 'var(--text-3)', border: '1.5px dashed var(--border)' };
  const stop = e => e.stopPropagation();
  return (
    <div style={{ display: 'flex', gap: 6 }} onClick={stop}>
      <select
        value={values.status || QUICK_STATUSES[0]}
        onChange={e => onChange('status', e.target.value)}
        style={{ ...base, background: sc.bg, color: sc.color, border: `1.5px solid ${sc.color}` }}
        aria-label="현장상태"
      >
        {statusOptionsFor(values.status).map(st => <option key={st} value={st}>{st}</option>)}
      </select>
      <select
        value={values.sachumStatus || ''}
        onChange={e => onChange('sachumStatus', e.target.value)}
        style={{ ...base, ...(sa ? { background: sa.bg, color: sa.color, border: `1.5px solid ${sa.color}` } : emptyStyle) }}
        aria-label="사춤현황"
      >
        <option value="">사춤현황</option>
        {SACHUM_OPTIONS.map(st => <option key={st} value={st}>{st}</option>)}
      </select>
      <select
        value={values.constructTeam || ''}
        onChange={e => onChange('constructTeam', e.target.value)}
        style={{ ...base, ...(team ? { background: team.bg, color: team.color, border: `1.5px solid ${team.color}` } : emptyStyle) }}
        aria-label="시공팀"
      >
        <option value="">시공팀</option>
        {TEAM_OPTIONS.map(st => <option key={st} value={st}>{st}</option>)}
      </select>
    </div>
  );
}

// ─── Dashboard Site Detail Modal ──────────────────────────────────────────────
function DashboardSiteDetailModal({ site, onClose, onEdit, onUpdateSite }) {
  const [local, setLocal] = useState({
    status: site.status,
    sachumStatus: site.sachumStatus || '',
    constructTeam: site.constructTeam || '',
  });
  const [viewer, setViewer] = useState(null);

  // 변경한 필드만 저장 (다른 필드는 건드리지 않음)
  const handleFieldChange = (key, value) => {
    setLocal(p => ({ ...p, [key]: value }));
    onUpdateSite({ id: site.id, [key]: value });
  };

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
            <span style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-1)', wordBreak: 'break-word' }}>{site.siteName}</span>
          </div>
          <SiteSelects values={local} onChange={handleFieldChange} height={34} />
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
  const [companyName, setCompanyName] = useState('TO DO');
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
    if (companyName === 'TO DO') {
      onSave({ ...form, siteId: '', siteName: '', companyName: 'TO DO' });
    } else {
      const site = sites.find(s => s.id === siteId);
      onSave({ ...form, siteId: site?.id || '', siteName: site?.siteName || '', companyName });
    }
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
            <option value="TO DO">TO DO</option>
            {companies.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
          </select>
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">현장</label>
          <select className="form-input" value={siteId} onChange={e => setSiteId(e.target.value)}>
            <option value="">선택 안함</option>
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
  const { sites, companies, todos, loading, toggleTodo, addTodo, editTodo, deleteTodo, deleteSite, updateSite, updateSitesOrder, refresh, showToast } = useData();
  const navigate = useNavigate();
  const [showAddTodo, setShowAddTodo] = useState(false);
  const [selectedTodo, setSelectedTodo] = useState(null);
  const [editingTodo, setEditingTodo] = useState(null);
  const [statusFilter, setStatusFilter] = useState(null);
  const [selectedSite, setSelectedSite] = useState(null);
  const [activeSiteViewer, setActiveSiteViewer] = useState(null);
  const [showAllActiveSites, setShowAllActiveSites] = useState(false);
  const [showCompletedActive, setShowCompletedActive] = useState(false);
  const [editingSite, setEditingSite] = useState(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [expandedTodoGroups, setExpandedTodoGroups] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('dash_todo_expanded') || '[]')); } catch { return new Set(); }
  });

  // ─── Drag-and-drop state for active sites ───────────────────────────────────
  const [orderedSiteIds, setOrderedSiteIds] = useState([]);
  const [draggingId, setDraggingId] = useState(null);
  const orderedIdsRef = useRef([]);
  const isDragActive = useRef(false);
  const justDraggedRef = useRef(false);
  const dragListRef = useRef(null);
  const updateSitesOrderRef = useRef(null);
  const ghostRef = useRef(null);
  const itemRefsRef = useRef({});   // siteId → wrapper DOM node
  const dragCardHeightRef = useRef(80);
  const today = new Date();
  const todayStr = toLocalDateStr(today);
  const d1 = new Date(today); d1.setDate(d1.getDate() + 1);
  const tomorrowStr = toLocalDateStr(d1);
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
  const mainActiveSites = useMemo(() =>
    sites
      // AS 내용이 있으면 완료된 현장이라도 진행 중에 표시
      .filter(s => s.status !== '취소' && (hasAS(s) || (!isCompletedSite(s) && s.status !== '시공완료')))
      .sort(compareBySchedule(todayStr)),
    [sites, todayStr]
  );
  const completedActiveSites = useMemo(() =>
    sites
      .filter(s => s.status === '시공완료' && !hasAS(s))
      .sort((a, b) => (a.constructDate || '9999').localeCompare(b.constructDate || '9999')),
    [sites]
  );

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

  const legacyMeasureDoneCount = sites.filter(s => s.status === '실측완료').length;
  const statItems = [
    { label: '실측예정', value: sites.filter(s => s.status === '실측예정').length, color: '#3B82F6' },
    // 실측완료는 상태에서 제거됨 — 기존 데이터가 남아있을 때만 표시
    ...(legacyMeasureDoneCount > 0 ? [{ label: '실측완료', value: legacyMeasureDoneCount, color: '#0EA5E9' }] : []),
    { label: '견적완료', value: sites.filter(s => s.status === '견적완료').length, color: '#A78BFA' },
    { label: '시공예정', value: sites.filter(s => s.status === '시공예정').length, color: '#FB923C' },
    { label: '시공완료', value: sites.filter(s => s.status === '시공완료').length, color: '#0D9488' },
    { label: '수금완료', value: sites.filter(s => s.status === '수금완료').length, color: '#D97706' },
    { label: 'AS', value: sites.filter(hasAS).length, color: AS_COLOR },
  ];

  const sortedActiveSites = useMemo(() => {
    if (orderedSiteIds.length === 0) return mainActiveSites;
    return orderedSiteIds.map(id => mainActiveSites.find(s => s.id === id)).filter(Boolean);
  }, [orderedSiteIds, mainActiveSites]);
  const displayedSortedSites = (showAllActiveSites || selectMode) ? sortedActiveSites : sortedActiveSites.slice(0, 5);

  // ─── Drag-and-drop effects & callbacks ───────────────────────────────────────
  useEffect(() => { updateSitesOrderRef.current = updateSitesOrder; });

  useEffect(() => {
    if (isDragActive.current) return;
    const sorted = [...mainActiveSites].sort((a, b) => {
      if (a.order != null && b.order != null) return a.order - b.order;
      if (a.order != null) return -1;
      if (b.order != null) return 1;
      return compareBySchedule(todayStr)(a, b);
    });
    setOrderedSiteIds(prev => {
      const currentIds = new Set(sorted.map(s => s.id));
      const filtered = prev.filter(id => currentIds.has(id));
      const newIds = sorted.filter(s => !filtered.includes(s.id)).map(s => s.id);
      const result = [...filtered, ...newIds];
      orderedIdsRef.current = result;
      return result;
    });
  }, [mainActiveSites]);

  const activateDrag = useCallback((siteId, startTouchY) => {
    const originalOrder = [...orderedIdsRef.current];
    const srcIdx = originalOrder.indexOf(siteId);
    if (srcIdx < 0) return;

    // 1. Snapshot rects BEFORE re-render (while original card is still in DOM)
    const initialRects = {};
    originalOrder.forEach(id => {
      const el = itemRefsRef.current[id];
      if (el) initialRects[id] = el.getBoundingClientRect();
    });
    const cardH = initialRects[siteId]?.height || 80;
    dragCardHeightRef.current = cardH;
    const touchOffset = startTouchY - (initialRects[siteId]?.top || 0);

    isDragActive.current = true;
    if (navigator.vibrate) navigator.vibrate(40);

    // 2. Force synchronous render: card → placeholder, ghost becomes visible immediately
    flushSync(() => setDraggingId(siteId));

    // 3. Ghost is now in DOM and visible — position it right away
    if (ghostRef.current) ghostRef.current.style.top = `${startTouchY - touchOffset}px`;

    let virtualOrder = [...originalOrder];
    let virtualSrcIdx = srcIdx;

    const applyTransforms = () => {
      virtualOrder.forEach((id, vIdx) => {
        if (id === siteId) return;
        const origIdx = originalOrder.indexOf(id);
        const delta = (vIdx - origIdx) * cardH;
        const el = itemRefsRef.current[id];
        if (!el) return;
        el.style.transform = delta ? `translateY(${delta}px)` : '';
        el.style.transition = 'transform 0.18s ease';
        el.style.willChange = 'transform';
      });
    };

    const onMove = (e) => {
      if (!isDragActive.current) return;
      e.preventDefault();
      const touchY = e.touches[0].clientY;

      if (ghostRef.current) ghostRef.current.style.top = `${touchY - touchOffset}px`;

      let newIdx = virtualSrcIdx;
      originalOrder.forEach((id, origIdx) => {
        if (id === siteId) return;
        const rect = initialRects[id];
        if (rect && touchY > rect.top + rect.height / 2) newIdx = origIdx;
      });

      if (newIdx !== virtualSrcIdx) {
        const arr = [...virtualOrder];
        const from = arr.indexOf(siteId);
        arr.splice(from, 1);
        arr.splice(newIdx, 0, siteId);
        virtualOrder = arr;
        virtualSrcIdx = arr.indexOf(siteId);
        applyTransforms();
      }
    };

    const onEnd = () => {
      isDragActive.current = false;
      document.removeEventListener('touchmove', onMove);

      virtualOrder.forEach(id => {
        const el = itemRefsRef.current[id];
        if (el) { el.style.transform = ''; el.style.transition = ''; el.style.willChange = ''; }
      });

      setDraggingId(null);
      justDraggedRef.current = true;
      setTimeout(() => { justDraggedRef.current = false; }, 300);

      orderedIdsRef.current = [...virtualOrder];
      setOrderedSiteIds([...virtualOrder]);
      updateSitesOrderRef.current?.(virtualOrder.map((id, idx) => ({ id, order: idx })));
    };

    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd, { once: true });
  }, []);

  const applyOrder = (ids) => {
    orderedIdsRef.current = ids;
    setOrderedSiteIds(ids);
    updateSitesOrder(ids.map((id, idx) => ({ id, order: idx })));
  };

  // 정렬 버튼: 실측일·시공일 규칙으로 다시 정렬
  const handleSortBySchedule = () => {
    const ids = [...mainActiveSites].sort(compareBySchedule(toLocalDateStr())).map(s => s.id);
    applyOrder(ids);
    showToast('실측일·시공일 기준으로 정렬했습니다');
  };

  // ─── 복수 선택 이동 ──────────────────────────────────────────────────────────
  const toggleSelect = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const exitSelectMode = () => { setSelectMode(false); setSelectedIds(new Set()); };
  const moveSelected = (dir) => {
    if (selectedIds.size === 0) return;
    const arr = [...orderedIdsRef.current];
    let moved = false;
    if (dir < 0) {
      for (let i = 1; i < arr.length; i++) {
        if (selectedIds.has(arr[i]) && !selectedIds.has(arr[i - 1])) { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; moved = true; }
      }
    } else {
      for (let i = arr.length - 2; i >= 0; i--) {
        if (selectedIds.has(arr[i]) && !selectedIds.has(arr[i + 1])) { [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]]; moved = true; }
      }
    }
    if (moved) applyOrder(arr);
  };

  const toggleTodoGroup = (name) => {
    setExpandedTodoGroups(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name); else next.add(name);
      try { localStorage.setItem('dash_todo_expanded', JSON.stringify([...next])); } catch {}
      return next;
    });
  };

  // ─── 현장 카드 ───────────────────────────────────────────────────────────────
  const renderSiteCard = (site, { isLast, draggable }) => {
    const viewerImages = getSiteImages(site);
    const measureList = getImageList(site, 'measure');
    const quoteList = getImageList(site, 'quote');
    const isSelected = selectMode && draggable && selectedIds.has(site.id);
    const thumb = (url, alt, count, startIndex) => (
      <div style={{ position: 'relative', flexShrink: 0 }}>
        <img
          src={url} alt={alt}
          style={{ width: 52, height: 74, borderRadius: 8, objectFit: 'cover', cursor: 'zoom-in', display: 'block' }}
          onClick={e => { e.stopPropagation(); setActiveSiteViewer({ images: viewerImages, startIndex }); }}
        />
        {count > 1 && (
          <span style={{ position: 'absolute', right: 3, bottom: 3, background: 'rgba(0,0,0,0.65)', color: '#fff', fontSize: 11, fontWeight: 700, borderRadius: 6, padding: '1px 5px', pointerEvents: 'none' }}>
            {count}
          </span>
        )}
      </div>
    );
    return (
      <div
        style={{
          background: isSelected ? 'var(--primary-light)' : 'var(--surface)',
          borderBottom: isLast ? 'none' : '1px solid var(--border)',
          padding: '12px 16px', cursor: 'pointer', opacity: draggable ? 1 : 0.85,
        }}
        onClick={() => {
          if (justDraggedRef.current) return;
          if (selectMode && draggable) toggleSelect(site.id);
          else setSelectedSite(site);
        }}
      >
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {selectMode && draggable && (
            <div style={{
              width: 24, height: 24, borderRadius: '50%', flexShrink: 0,
              border: `2px solid ${isSelected ? 'var(--primary)' : 'var(--text-4)'}`,
              background: isSelected ? 'var(--primary)' : 'transparent',
              color: '#fff', fontSize: 13, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              {isSelected ? '✓' : ''}
            </div>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            {/* 현장명이 길면 실측지·견적서가 다음 줄로 내려감 */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: 10, rowGap: 8 }}>
              <div style={{ flex: '1 1 auto', minWidth: 0, maxWidth: '100%' }}>
                <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 2 }}>
                  {site.companyName}
                </div>
                <div style={{ fontSize: 15, color: 'var(--primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 4 }}>
                  {site.siteName}
                </div>
                {(site.measureDate || site.constructDate) && (
                  <div style={{ fontSize: 13, display: 'flex', columnGap: 10, rowGap: 2, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                    {site.measureDate && (
                      <div style={{ display: 'flex', flexDirection: 'column', whiteSpace: 'nowrap' }}>
                        <span style={{ color: '#34D399' }}>{`실측 ${fmtDate(site.measureDate)}`}</span>
                        {site.measureTime && <span style={{ color: '#34D399', fontWeight: 600, marginTop: 1 }}>{fmtTime(site.measureTime)}</span>}
                      </div>
                    )}
                    {site.constructDate && <span style={{ color: '#FB923C', whiteSpace: 'nowrap' }}>{`시공 ${fmtDate(site.constructDate)}`}</span>}
                  </div>
                )}
              </div>
              {viewerImages.length > 0 && (
                <div style={{ display: 'flex', gap: 4, flexShrink: 0, marginLeft: 'auto' }}>
                  {measureList[0] && thumb(measureList[0], '실측지', measureList.length, 0)}
                  {quoteList[0] && thumb(quoteList[0], '견적서', quoteList.length, measureList.length)}
                </div>
              )}
            </div>
            {hasAS(site) && (
              <div style={{ marginTop: 6, background: 'var(--as-bg)', border: '1px solid var(--as-border)', borderRadius: 8, padding: '6px 6px 8px 10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ color: AS_COLOR, fontWeight: 800, fontSize: 14 }}>AS</span>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {site.asDate ? (
                      <>
                        <span style={{ color: 'var(--as-date)' }}>{fmtDate(site.asDate)}</span>
                        {site.asTime && <span style={{ color: 'var(--as-time)', marginLeft: 6 }}>{fmtTime(site.asTime)}</span>}
                      </>
                    ) : <span style={{ color: 'var(--text-3)' }}>날짜 미정</span>}
                  </span>
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      if (window.confirm(`'${site.siteName}' AS를 완료 처리할까요?`)) updateSite({ id: site.id, asStatus: AS_DONE });
                    }}
                    style={{ fontSize: 12, fontWeight: 700, height: 26, padding: '0 10px', borderRadius: 6, background: 'var(--surface)', color: 'var(--green)', border: '1.5px solid var(--green)', flexShrink: 0 }}
                  >
                    AS완료
                  </button>
                </div>
                <div style={{ marginTop: 4, fontSize: 14, color: 'var(--text-1)', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', lineHeight: 1.4, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {site.asContent}
                </div>
              </div>
            )}
            {site.memo && (
              <div style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 6, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', lineHeight: 1.4 }}>
                {site.memo}
              </div>
            )}
            <div style={{ marginTop: 8 }}>
              <SiteSelects
                values={site}
                onChange={(key, value) => updateSite({ id: site.id, [key]: value })}
              />
            </div>
          </div>
          {draggable && (
            <div
              onTouchStart={(e) => {
                e.stopPropagation();
                activateDrag(site.id, e.touches[0].clientY);
              }}
              onClick={e => e.stopPropagation()}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 0 8px 6px', cursor: 'grab', flexShrink: 0, touchAction: 'none', alignSelf: 'center' }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ width: 18, height: 2, background: 'var(--text-4)', borderRadius: 1 }} />
                <div style={{ width: 18, height: 2, background: 'var(--text-4)', borderRadius: 1 }} />
                <div style={{ width: 18, height: 2, background: 'var(--text-4)', borderRadius: 1 }} />
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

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
                {todoGroups.map((group, gi) => {
                  const total = group.sites.reduce((n, sg) => n + sg.todos.length, 0);
                  const collapsible = total >= 3;
                  const expanded = !collapsible || expandedTodoGroups.has(group.companyName);
                  const hasUrgent = group.sites.some(sg => sg.todos.some(t => t.dueDate && t.dueDate <= tomorrowStr));
                  return (
                  <div key={group.companyName}>
                    <div
                      style={{ padding: '10px 16px 6px', fontSize: 18, fontWeight: 800, color: 'var(--text-1)', borderTop: gi > 0 ? '2px solid var(--border)' : 'none', display: 'flex', alignItems: 'center', gap: 8, cursor: collapsible ? 'pointer' : 'default' }}
                      onClick={collapsible ? () => toggleTodoGroup(group.companyName) : undefined}
                    >
                      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{group.companyName}</span>
                      {collapsible && (
                        <>
                          {!expanded && hasUrgent && <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--red)', flexShrink: 0 }} />}
                          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-2)', flexShrink: 0 }}>{total}개</span>
                          <span style={{ display: 'inline-block', fontSize: 12, color: 'var(--text-2)', transform: expanded ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 0.2s', flexShrink: 0 }}>▼</span>
                        </>
                      )}
                    </div>
                    {expanded && group.sites.map(sg => (
                      <div key={sg.siteKey}>
                        <div style={{ padding: '4px 16px 4px 20px', fontSize: 14, fontWeight: 600, color: 'var(--primary)' }}>
                          {sg.siteName}
                        </div>
                        {sg.todos.map((todo) => {
                          const isOverdue = todo.dueDate && todo.dueDate < todayStr;
                          const isUrgent = todo.dueDate && todo.dueDate <= tomorrowStr;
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
                                    border: `2px solid var(--text-4)`,
                                    background: 'transparent',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    color: '#fff', fontSize: 11, fontWeight: 700,
                                  }}
                                />
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div style={{ fontSize: 16, fontWeight: 500, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {todo.content}
                                  </div>
                                  {todo.dueDate && (
                                    <div style={{ fontSize: 15, marginTop: 3, color: isUrgent ? 'var(--red)' : 'var(--text-2)', fontWeight: isUrgent ? 700 : 500 }}>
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
                  );
                })}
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
              <div className="section-title">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  진행 중 현장
                  <button
                    onClick={handleSortBySchedule}
                    aria-label="실측일·시공일 기준 정렬"
                    style={{ fontSize: 13, fontWeight: 600, color: 'var(--primary)', background: 'var(--primary-light)', padding: '4px 10px', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 4 }}
                  >
                    <span style={{ fontSize: 14, lineHeight: 1 }}>↻</span> 정렬
                  </button>
                </div>
                {mainActiveSites.length > 1 && (
                  <button
                    onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
                    style={{ fontSize: 13, fontWeight: 600, color: selectMode ? '#fff' : 'var(--text-2)', background: selectMode ? 'var(--primary)' : 'var(--surface)', border: '1px solid var(--border)', padding: '4px 10px', borderRadius: 8 }}
                  >
                    {selectMode ? '완료' : '선택 이동'}
                  </button>
                )}
              </div>
              <div className="card" style={{ overflow: 'hidden' }} ref={dragListRef}>
                {displayedSortedSites.map((site, idx) => {
                  const isDragging = draggingId === site.id;
                  return (
                    <div
                      key={site.id}
                      ref={el => { if (el) itemRefsRef.current[site.id] = el; else delete itemRefsRef.current[site.id]; }}
                      style={{ willChange: 'transform' }}
                    >
                      {isDragging ? (
                        <div style={{ height: dragCardHeightRef.current, background: 'var(--bg)', borderBottom: '1px solid var(--border)' }} />
                      ) : (
                        <SwipeableItem onDelete={() => deleteSite(site.id)}>
                          {renderSiteCard(site, { isLast: idx === displayedSortedSites.length - 1, draggable: true })}
                        </SwipeableItem>
                      )}
                    </div>
                  );
                })}
                {/* 드래그 고스트 카드 */}
                {createPortal(
                  <div ref={ghostRef} style={{ position: 'fixed', top: 0, left: 0, right: 0, padding: '0 16px', zIndex: 9999, pointerEvents: 'none', display: draggingId ? 'block' : 'none', willChange: 'top' }}>
                    {(() => {
                      const ghost = sortedActiveSites.find(s => s.id === draggingId);
                      if (!ghost) return null;
                      const sc = QUICK_STATUS_COLORS[ghost.status] || { bg: 'var(--bg)', color: 'var(--text-3)' };
                      return (
                        <div style={{ background: 'var(--surface)', borderRadius: 12, padding: '12px 16px', boxShadow: '0 16px 40px rgba(0,0,0,0.28)', transform: 'scale(1.05)', border: '2px solid var(--primary-light)' }}>
                          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ghost.companyName}</div>
                              <div style={{ fontSize: 15, color: 'var(--primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>{ghost.siteName}</div>
                              {(ghost.measureDate || ghost.constructDate) && (
                                <div style={{ fontSize: 13, marginTop: 4, display: 'flex', gap: 6 }}>
                                  {ghost.measureDate && <span style={{ color: '#34D399' }}>{`실측 ${fmtDate(ghost.measureDate)}`}</span>}
                                  {ghost.constructDate && <span style={{ color: '#FB923C' }}>{`시공 ${fmtDate(ghost.constructDate)}`}</span>}
                                </div>
                              )}
                              <div style={{ marginTop: 8, display: 'inline-block', fontSize: 12, fontWeight: 700, padding: '2px 8px', borderRadius: 6, background: sc.bg, color: sc.color }}>{ghost.status}</div>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0 }}>
                              <div style={{ width: 18, height: 2, background: 'var(--primary)', borderRadius: 1 }} />
                              <div style={{ width: 18, height: 2, background: 'var(--primary)', borderRadius: 1 }} />
                              <div style={{ width: 18, height: 2, background: 'var(--primary)', borderRadius: 1 }} />
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>,
                  document.body
                )}
                {sortedActiveSites.length > 5 && !showAllActiveSites && !selectMode && (
                  <div
                    style={{ padding: '12px 16px', textAlign: 'center', fontSize: 14, color: 'var(--primary)', fontWeight: 600, cursor: 'pointer', borderTop: '1px solid var(--border)', background: 'var(--surface)' }}
                    onClick={() => setShowAllActiveSites(true)}
                  >
                    +{sortedActiveSites.length - 5}건 더보기
                  </div>
                )}
                {showAllActiveSites && !selectMode && sortedActiveSites.length > 5 && (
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
                    {showCompletedActive && completedActiveSites.map((site, idx) => (
                      <SwipeableItem key={site.id} onDelete={() => deleteSite(site.id)}>
                        {renderSiteCard(site, { isLast: idx === completedActiveSites.length - 1, draggable: false })}
                      </SwipeableItem>
                    ))}
                  </>
                )}
              </div>
              {/* 선택 이동 툴바에 마지막 카드가 가려지지 않도록 여백 */}
              {selectMode && <div style={{ height: 72 }} />}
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
            // 현장탭으로 이동하지 않고 홈에서 바로 수정 (최신 데이터 기준)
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
      {selectMode && createPortal(
        <div style={{ position: 'fixed', left: '50%', transform: 'translateX(-50%)', bottom: 'calc(var(--nav-height) + 12px + env(safe-area-inset-bottom, 0px))', width: 'calc(100% - 32px)', maxWidth: 448, zIndex: 900, background: 'var(--surface)', borderRadius: 14, boxShadow: 'var(--shadow-lg)', border: '1px solid var(--border)', padding: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-1)', padding: '0 6px', flexShrink: 0 }}>{selectedIds.size}개 선택</span>
          <button
            onClick={() => moveSelected(-1)}
            disabled={selectedIds.size === 0}
            style={{ flex: 1, height: 42, borderRadius: 10, fontSize: 15, fontWeight: 700, background: 'var(--primary-light)', color: 'var(--primary)', opacity: selectedIds.size === 0 ? 0.4 : 1 }}
          >
            ▲ 위로
          </button>
          <button
            onClick={() => moveSelected(1)}
            disabled={selectedIds.size === 0}
            style={{ flex: 1, height: 42, borderRadius: 10, fontSize: 15, fontWeight: 700, background: 'var(--primary-light)', color: 'var(--primary)', opacity: selectedIds.size === 0 ? 0.4 : 1 }}
          >
            ▼ 아래로
          </button>
          <button
            onClick={exitSelectMode}
            style={{ height: 42, padding: '0 12px', borderRadius: 10, fontSize: 14, fontWeight: 700, background: 'var(--primary)', color: '#fff', flexShrink: 0 }}
          >
            완료
          </button>
        </div>,
        document.body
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
