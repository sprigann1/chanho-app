import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useData } from '../context/DataContext';
import SwipeableItem from '../components/SwipeableItem';
import SwipeableModal from '../components/SwipeableModal';
import PullToRefresh from '../components/PullToRefresh';
import { fmtDateTime, toLocalDateStr } from '../utils/date';

const NOTE_CATEGORIES = ['실측', '견적', '시공', '기타'];
const CAT_COLORS = {
  '실측': { bg: 'var(--green-light)',   color: 'var(--green)' },
  '견적': { bg: 'var(--purple-light)',  color: 'var(--purple)' },
  '시공': { bg: 'var(--primary-light)', color: 'var(--primary)' },
  '기타': { bg: 'var(--border)',        color: 'var(--text-3)' },
};

function fmtTimestamp(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

// ─── Note Modal (Add / Edit) ──────────────────────────────────────────────────
function NoteModal({ note, onClose, onSave }) {
  const [form, setForm] = useState({
    title:    note?.title    || '',
    content:  note?.content  || '',
    category: note?.category || '기타',
  });
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const contentRef = useRef(null);

  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.style.height = 'auto';
      contentRef.current.style.height = Math.min(contentRef.current.scrollHeight, 200) + 'px';
    }
  }, [form.content]);

  const handleSave = () => {
    if (!form.title.trim()) return alert('제목을 입력하세요');
    onSave(note ? { ...note, ...form } : form);
    onClose();
  };

  return (
    <SwipeableModal onClose={onClose}>
      <div className="modal-header">
        <span className="modal-title">{note ? '메모 수정' : '메모 추가'}</span>
        <button className="modal-close" onClick={onClose}>✕</button>
      </div>
      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">카테고리</label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {NOTE_CATEGORIES.map(cat => {
              const active = form.category === cat;
              return (
                <button
                  key={cat}
                  onClick={() => set('category', cat)}
                  style={{
                    padding: '6px 16px', borderRadius: 20, fontSize: 13, fontWeight: 600,
                    background: active ? CAT_COLORS[cat].color : 'var(--border)',
                    color: active ? '#fff' : 'var(--text-3)',
                    border: 'none', cursor: 'pointer',
                  }}
                >{cat}</button>
              );
            })}
          </div>
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">제목 *</label>
          <input
            className="form-input"
            value={form.title}
            onChange={e => set('title', e.target.value)}
            placeholder="메모 제목 입력"
          />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">내용</label>
          <textarea
            ref={contentRef}
            className="form-input"
            value={form.content}
            onChange={e => set('content', e.target.value)}
            placeholder="메모 내용 입력"
            style={{ minHeight: 100, maxHeight: 200, resize: 'none', overflowY: 'auto' }}
          />
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-secondary" style={{ flex: 1 }} onClick={onClose}>취소</button>
        <button className="btn btn-primary" style={{ flex: 2 }} onClick={handleSave}>저장</button>
      </div>
    </SwipeableModal>
  );
}

// ─── Note Detail Modal ────────────────────────────────────────────────────────
function NoteDetailModal({ note, onClose, onEdit, onDelete }) {
  const cat = CAT_COLORS[note.category] || CAT_COLORS['기타'];
  return (
    <SwipeableModal onClose={onClose}>
      <div className="modal-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
          <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700, background: cat.bg, color: cat.color, flexShrink: 0 }}>
            {note.category}
          </span>
          <span style={{ fontSize: 13, color: 'var(--text-4)', flexShrink: 0 }}>{fmtTimestamp(note.createdAt)}</span>
        </div>
        <button className="modal-close" onClick={onClose}>✕</button>
      </div>
      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-1)', lineHeight: 1.4 }}>{note.title}</div>
        {note.content ? (
          <div style={{ fontSize: 15, color: 'var(--text-2)', lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>{note.content}</div>
        ) : (
          <div style={{ fontSize: 14, color: 'var(--text-4)' }}>내용 없음</div>
        )}
        {note.updatedAt && note.updatedAt !== note.createdAt && (
          <div style={{ fontSize: 12, color: 'var(--text-4)' }}>수정됨 {fmtTimestamp(note.updatedAt)}</div>
        )}
      </div>
      <div className="modal-footer">
        <button
          style={{ flex: 1, padding: '13px 0', borderRadius: 'var(--radius)', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: 15, background: 'var(--red-light)', color: 'var(--red)' }}
          onClick={() => { if (window.confirm('메모를 삭제할까요?')) { onDelete(note.id); onClose(); } }}
        >삭제</button>
        <button className="btn btn-primary" style={{ flex: 2 }} onClick={() => { onEdit(note); onClose(); }}>수정</button>
      </div>
    </SwipeableModal>
  );
}

// ─── Notes Section (accordion) ────────────────────────────────────────────────
function NotesSection({ notes, addNote, editNote, deleteNote }) {
  const [open, setOpen]               = useState(false);
  const [showAdd, setShowAdd]         = useState(false);
  const [viewNote, setViewNote]       = useState(null);
  const [editingNote, setEditingNote] = useState(null);

  return (
    <div style={{ marginBottom: 16 }}>
      <div
        onClick={() => setOpen(v => !v)}
        style={{
          display: 'flex', alignItems: 'center', padding: '12px 16px',
          background: 'var(--surface)',
          borderRadius: open ? 'var(--radius-lg) var(--radius-lg) 0 0' : 'var(--radius-lg)',
          boxShadow: 'var(--shadow-sm)', cursor: 'pointer',
          borderBottom: open ? '1px solid var(--border)' : 'none',
        }}
      >
        <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-1)', flex: 1 }}>
          메모
          {notes.length > 0 && (
            <span style={{ marginLeft: 6, fontSize: 13, fontWeight: 400, color: 'var(--text-3)' }}>{notes.length}개</span>
          )}
        </span>
        {open && (
          <button
            onClick={e => { e.stopPropagation(); setShowAdd(true); }}
            style={{
              width: 28, height: 28, borderRadius: 8, background: 'var(--primary)', color: '#fff',
              fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: 'none', cursor: 'pointer', marginRight: 10, flexShrink: 0,
            }}
          >+</button>
        )}
        <span style={{ fontSize: 11, color: 'var(--text-3)', transform: open ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 0.2s', display: 'inline-block' }}>▼</span>
      </div>

      {open && (
        <div style={{ background: 'var(--surface)', borderRadius: '0 0 var(--radius-lg) var(--radius-lg)', boxShadow: 'var(--shadow-sm)', overflow: 'hidden' }}>
          {notes.length === 0 ? (
            <div style={{ padding: '20px 16px', textAlign: 'center', color: 'var(--text-4)', fontSize: 14 }}>
              메모가 없습니다. + 버튼으로 추가하세요
            </div>
          ) : (
            notes.map((note, idx) => {
              const cat = CAT_COLORS[note.category] || CAT_COLORS['기타'];
              return (
                <div
                  key={note.id}
                  onClick={() => setViewNote(note)}
                  style={{ padding: '12px 16px', cursor: 'pointer', borderBottom: idx < notes.length - 1 ? '1px solid var(--border)' : 'none' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: note.content ? 5 : 0 }}>
                    <span style={{ padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 700, background: cat.bg, color: cat.color, flexShrink: 0 }}>
                      {note.category}
                    </span>
                    <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-1)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {note.title}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--text-4)', flexShrink: 0 }}>{fmtTimestamp(note.createdAt)}</span>
                  </div>
                  {note.content && (
                    <div style={{ fontSize: 13, color: 'var(--text-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', paddingLeft: 2 }}>
                      {note.content}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {showAdd && <NoteModal onClose={() => setShowAdd(false)} onSave={addNote} />}
      {viewNote && (
        <NoteDetailModal
          note={viewNote}
          onClose={() => setViewNote(null)}
          onEdit={n => { setViewNote(null); setEditingNote(n); }}
          onDelete={deleteNote}
        />
      )}
      {editingNote && (
        <NoteModal note={editingNote} onClose={() => setEditingNote(null)} onSave={editNote} />
      )}
    </div>
  );
}

// ─── Date / Time pickers with cancel support ─────────────────────────────────
function DateField({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [temp, setTemp] = useState(value);
  const handleOpen = () => { setTemp(value); setOpen(true); };
  const handleConfirm = () => { onChange(temp); setOpen(false); };
  const handleCancel = () => setOpen(false);
  return (
    <>
      <div className="form-input" onClick={handleOpen} style={{ cursor: 'pointer', color: value ? 'var(--text-1)' : 'var(--text-4)', minHeight: 42, display: 'flex', alignItems: 'center' }}>
        {value || '날짜 선택'}
      </div>
      {open && createPortal(
        <div style={{ position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'flex-end' }} onClick={handleCancel}>
          <div style={{ width: '100%', background: 'var(--surface)', borderRadius: '16px 16px 0 0', paddingBottom: 'env(safe-area-inset-bottom, 16px)' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px', borderBottom: '1px solid var(--border)' }}>
              <button onClick={handleCancel} style={{ fontSize: 16, color: 'var(--text-3)', background: 'none', border: 'none', cursor: 'pointer' }}>취소</button>
              <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-1)' }}>날짜 선택</span>
              <button onClick={handleConfirm} style={{ fontSize: 16, color: 'var(--primary)', fontWeight: 700, background: 'none', border: 'none', cursor: 'pointer' }}>확인</button>
            </div>
            <div style={{ padding: '20px', display: 'flex', justifyContent: 'center' }}>
              <input type="date" value={temp} onChange={e => setTemp(e.target.value)} style={{ fontSize: 16, padding: '10px 12px', borderRadius: 8, border: '1.5px solid var(--border)', background: 'var(--bg)', color: 'var(--text-1)', width: '100%', maxWidth: 320 }} />
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

function TimeField({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [temp, setTemp] = useState(value);
  const handleOpen = () => { setTemp(value); setOpen(true); };
  const handleConfirm = () => { onChange(temp); setOpen(false); };
  const handleCancel = () => setOpen(false);
  return (
    <>
      <div className="form-input" onClick={handleOpen} style={{ cursor: 'pointer', color: value ? 'var(--text-1)' : 'var(--text-4)', minHeight: 42, display: 'flex', alignItems: 'center' }}>
        {value || '시간 선택'}
      </div>
      {open && createPortal(
        <div style={{ position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'flex-end' }} onClick={handleCancel}>
          <div style={{ width: '100%', background: 'var(--surface)', borderRadius: '16px 16px 0 0', paddingBottom: 'env(safe-area-inset-bottom, 16px)' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px', borderBottom: '1px solid var(--border)' }}>
              <button onClick={handleCancel} style={{ fontSize: 16, color: 'var(--text-3)', background: 'none', border: 'none', cursor: 'pointer' }}>취소</button>
              <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-1)' }}>시간 선택</span>
              <button onClick={handleConfirm} style={{ fontSize: 16, color: 'var(--primary)', fontWeight: 700, background: 'none', border: 'none', cursor: 'pointer' }}>확인</button>
            </div>
            <div style={{ padding: '20px', display: 'flex', justifyContent: 'center' }}>
              <input type="time" value={temp} onChange={e => setTemp(e.target.value)} style={{ fontSize: 16, padding: '10px 12px', borderRadius: 8, border: '1.5px solid var(--border)', background: 'var(--bg)', color: 'var(--text-1)', width: '100%', maxWidth: 320 }} />
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

// ─── Add Todo Modal ───────────────────────────────────────────────────────────
function AddTodoModal({ companies, sites, onClose, onSave }) {
  const [companyName, setCompanyName] = useState(companies[0]?.name || '');
  const [siteId, setSiteId] = useState('');
  const [form, setForm] = useState({ content: '', dueDate: '', dueTime: '', notifyDayBefore: true, notifyHourBefore: false });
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
        <div className="form-row">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">날짜</label>
            <DateField value={form.dueDate} onChange={v => set('dueDate', v)} />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">시간</label>
            <TimeField value={form.dueTime} onChange={v => set('dueTime', v)} />
          </div>
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">알림 설정</label>
          <div style={{ background: 'var(--bg)', borderRadius: 10, padding: '10px 12px', display: 'flex', gap: 20, flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13, color: 'var(--text-2)' }}>
              <input type="checkbox" checked={!!form.notifyDayBefore} onChange={e => set('notifyDayBefore', e.target.checked)} style={{ width: 16, height: 16, accentColor: 'var(--primary)', cursor: 'pointer' }} />
              하루 전 오후 9시
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13, color: 'var(--text-2)' }}>
              <input type="checkbox" checked={!!form.notifyHourBefore} onChange={e => set('notifyHourBefore', e.target.checked)} style={{ width: 16, height: 16, accentColor: 'var(--primary)', cursor: 'pointer' }} />
              1시간 전
            </label>
          </div>
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-secondary" style={{ flex: 1 }} onClick={onClose}>취소</button>
        <button className="btn btn-primary" style={{ flex: 2 }} onClick={handleSave}>저장</button>
      </div>
    </SwipeableModal>
  );
}

// ─── Edit Todo Modal ──────────────────────────────────────────────────────────
function EditTodoModal({ todo, onClose, onSave }) {
  const [form, setForm] = useState({ content: todo.content || '', dueDate: todo.dueDate || '', dueTime: todo.dueTime || '', notifyDayBefore: todo.notifyDayBefore ?? true, notifyHourBefore: todo.notifyHourBefore ?? false });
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
        <div className="form-row">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">날짜</label>
            <DateField value={form.dueDate} onChange={v => set('dueDate', v)} />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">시간</label>
            <TimeField value={form.dueTime} onChange={v => set('dueTime', v)} />
          </div>
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">알림 설정</label>
          <div style={{ background: 'var(--bg)', borderRadius: 10, padding: '10px 12px', display: 'flex', gap: 20, flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13, color: 'var(--text-2)' }}>
              <input type="checkbox" checked={!!form.notifyDayBefore} onChange={e => set('notifyDayBefore', e.target.checked)} style={{ width: 16, height: 16, accentColor: 'var(--primary)', cursor: 'pointer' }} />
              하루 전 오후 9시
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13, color: 'var(--text-2)' }}>
              <input type="checkbox" checked={!!form.notifyHourBefore} onChange={e => set('notifyHourBefore', e.target.checked)} style={{ width: 16, height: 16, accentColor: 'var(--primary)', cursor: 'pointer' }} />
              1시간 전
            </label>
          </div>
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-secondary" style={{ flex: 1 }} onClick={onClose}>취소</button>
        <button className="btn btn-primary" style={{ flex: 2 }} onClick={handleSave}>저장</button>
      </div>
    </SwipeableModal>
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

// ─── Todo Row ─────────────────────────────────────────────────────────────────
function TodoRow({ todo, onToggle, onEdit, isDone }) {
  const todayStr = toLocalDateStr();
  const isOverdue = !isDone && todo.dueDate && todo.dueDate < todayStr;

  return (
    <div
      style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', background: 'var(--surface)', opacity: isDone ? 0.55 : 1 }}
      onClick={onEdit}
    >
      <button
        onClick={(e) => { e.stopPropagation(); onToggle(todo); }}
        style={{
          width: 22, height: 22, borderRadius: 6, flexShrink: 0,
          border: `2px solid ${isDone ? 'var(--green)' : isOverdue ? 'var(--red)' : 'var(--border)'}`,
          background: isDone ? 'var(--green)' : 'transparent',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#fff', fontSize: 12, fontWeight: 700,
        }}
      >
        {isDone && '✓'}
      </button>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 16, fontWeight: 500, color: 'var(--text-3)', textDecoration: isDone ? 'line-through' : 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {todo.content}
        </div>
        <div style={{ fontSize: 14, marginTop: 2, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ color: 'var(--primary)', fontWeight: 600 }}>{todo.companyName}</span>
          <span style={{ color: 'var(--text-4)' }}>·</span>
          <span style={{ color: 'var(--text-3)' }}>{todo.siteName}</span>
          {todo.dueDate && (
            <span style={{ color: isOverdue ? 'var(--red)' : 'var(--text-4)', fontWeight: isOverdue ? 600 : 400 }}>
              {isOverdue && '⚠ '}{fmtDateTime(todo.dueDate, todo.dueTime)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Main Todos Page ──────────────────────────────────────────────────────────
export default function Todos() {
  const { todos, notes, companies, sites, addTodo, toggleTodo, editTodo, deleteTodo, addNote, editNote, deleteNote, refresh } = useData();
  const location = useLocation();
  const isActive = location.pathname === '/todos';
  const [showAdd, setShowAdd]         = useState(false);
  const [selectedTodo, setSelectedTodo] = useState(null);
  const [editingTodo, setEditingTodo] = useState(null);
  const [showDone, setShowDone]       = useState(false);

  const incompleteTodos = (todos || [])
    .filter(t => t.completed !== 'true')
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));

  const completedTodos = (todos || [])
    .filter(t => t.completed === 'true')
    .sort((a, b) => (b.dueDate || '').localeCompare(a.dueDate || ''));

  return (
    <PullToRefresh onRefresh={refresh}>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="page-title">할 일</div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 14, color: incompleteTodos.length > 0 ? 'var(--purple)' : 'var(--green)', fontWeight: 600 }}>
              {incompleteTodos.length > 0 ? `${incompleteTodos.length}개 남음` : '모두 완료'}
            </span>
          </div>
        </div>
      </div>

      <div style={{ padding: '0 16px' }}>
        <NotesSection notes={notes} addNote={addNote} editNote={editNote} deleteNote={deleteNote} />

        {incompleteTodos.length === 0 && completedTodos.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">✅</div>
            <div className="empty-text">등록된 할 일이 없습니다<br />아래 + 버튼으로 추가하세요</div>
          </div>
        ) : (
          <>
            {incompleteTodos.length > 0 ? (
              <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-lg)', overflow: 'hidden', boxShadow: 'var(--shadow-sm)', marginBottom: 12 }}>
                {incompleteTodos.map((todo, idx) => (
                  <SwipeableItem key={todo.id} onDelete={() => deleteTodo(todo.id)}>
                    <div style={{ borderBottom: idx < incompleteTodos.length - 1 ? '1px solid var(--border)' : 'none' }}>
                      <TodoRow todo={todo} onToggle={toggleTodo} onEdit={() => setSelectedTodo(todo)} isDone={false} />
                    </div>
                  </SwipeableItem>
                ))}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '20px 0 12px', color: 'var(--text-3)', fontSize: 14 }}>
                미완료 할 일이 없습니다 🎉
              </div>
            )}

            {completedTodos.length > 0 && (
              <div>
                <button
                  onClick={() => setShowDone(v => !v)}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', padding: '8px 2px', fontSize: 13, fontWeight: 600, color: 'var(--text-3)' }}
                >
                  <span style={{ display: 'inline-block', transform: showDone ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 0.2s', fontSize: 11 }}>▼</span>
                  완료됨 {completedTodos.length}개
                </button>
                {showDone && (
                  <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-lg)', overflow: 'hidden', boxShadow: 'var(--shadow-sm)' }}>
                    {completedTodos.map((todo, idx) => (
                      <SwipeableItem key={todo.id} onDelete={() => deleteTodo(todo.id)}>
                        <div style={{ borderBottom: idx < completedTodos.length - 1 ? '1px solid var(--border)' : 'none' }}>
                          <TodoRow todo={todo} onToggle={toggleTodo} onEdit={() => setSelectedTodo(todo)} isDone />
                        </div>
                      </SwipeableItem>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {isActive && createPortal(
        <button className="fab" onClick={() => setShowAdd(true)}>+</button>,
        document.body
      )}

      {showAdd && (
        <AddTodoModal companies={companies} sites={sites} onClose={() => setShowAdd(false)} onSave={addTodo} />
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
        <EditTodoModal todo={editingTodo} onClose={() => setEditingTodo(null)} onSave={editTodo} />
      )}
    </PullToRefresh>
  );
}
