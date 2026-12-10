import React, { useMemo, useState } from 'react';
import { useData } from '../context/DataContext';
import SwipeableModal from './SwipeableModal';
import { fmtDate } from '../utils/date';
import { readQuoteAmount } from '../utils/readQuote';
import {
  OWNER_OPTIONS, OWNER_STYLE, getImageList,
  commissionPeriod, siteCommission, salaryBreakdown,
} from '../utils/siteFields';

const won = (n) => `${Math.round(Number(n) || 0).toLocaleString()}원`;
const NUM = { fontVariantNumeric: 'tabular-nums' };
const isEmpty = (v) => v === '' || v == null;

function shortDate(str) {
  const [, m, d] = str.split('-').map(Number);
  return `${m}월 ${d}일`;
}

// 오늘 기준 다음 월급(5일) 지급월
function defaultPayMonth() {
  const now = new Date();
  let y = now.getFullYear();
  let m = now.getMonth() + 1;
  if (now.getDate() > 5) { m += 1; if (m > 12) { m = 1; y += 1; } }
  return { year: y, month: m };
}

const Chevron = ({ dir }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d={dir < 0 ? 'M10 3L5 8l5 5' : 'M6 3l5 5-5 5'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function SubTitle({ children, right }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '18px 0 8px' }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-3)' }}>{children}</div>
      {right}
    </div>
  );
}

function Row({ label, sub, value, strong, color }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, padding: '8px 0' }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: strong ? 700 : 600, color: strong ? 'var(--text-1)' : 'var(--text-2)' }}>{label}</div>
        {sub && <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 3, lineHeight: 1.5, whiteSpace: 'pre-line', textWrap: 'pretty' }}>{sub}</div>}
      </div>
      <div style={{ ...NUM, fontSize: strong ? 17 : 15, fontWeight: strong ? 800 : 700, color: color || 'var(--text-1)', whiteSpace: 'nowrap' }}>{value}</div>
    </div>
  );
}

function SalarySettingsModal({ salary, onClose, onSave }) {
  const [form, setForm] = useState({ ...salary });
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const fields = [
    ['baseSalary', '원래 기본급 (원)'],
    ['reportedSalary', '통장 입금 기준 기본급 (원) · 대출용'],
    ['cashBonus', '현금으로 받는 금액 (원)'],
    ['insurance', '4대보험 공제액 (원) · 급여명세서 금액'],
  ];
  const submit = (e) => {
    e.preventDefault();
    const out = {};
    [...fields.map(f => f[0]), 'companyRate', 'ownRate'].forEach(k => { out[k] = Number(form[k]) || 0; });
    onSave(out);
    onClose();
  };
  return (
    <SwipeableModal onClose={onClose}>
      <div className="modal-header">
        <span className="modal-title">월급 설정</span>
        <button className="modal-close" onClick={onClose}>✕</button>
      </div>
      <form onSubmit={submit}>
        <div className="modal-body">
          {fields.map(([k, label]) => (
            <div className="form-group" key={k}>
              <label className="form-label">{label}</label>
              <input className="form-input" type="number" inputMode="numeric" value={form[k]} onChange={e => set(k, e.target.value)} />
            </div>
          ))}
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">회사 현장 수수료율 (%)</label>
              <input className="form-input" type="number" step="0.1" value={form.companyRate} onChange={e => set('companyRate', e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">본인 현장 수수료율 (%)</label>
              <input className="form-input" type="number" step="0.1" value={form.ownRate} onChange={e => set('ownRate', e.target.value)} />
            </div>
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

// 금액 탭해서 바로 고치기
function AmountEditor({ label, value, onSave, emptyText }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const has = !isEmpty(value) && !(emptyText && !(Number(value) > 0));
  if (editing) {
    const save = () => {
      setEditing(false);
      if (draft.trim() === '') return;
      const n = Number(draft) || 0;
      if (n !== Number(value)) onSave(n);
    };
    return (
      <input
        type="number"
        inputMode="numeric"
        autoFocus
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
        aria-label={label}
        style={{ ...NUM, width: 116, height: 32, padding: '0 8px', borderRadius: 8, border: '1.5px solid var(--primary)', fontSize: 13, fontWeight: 600, background: 'var(--surface)', color: 'var(--text-1)' }}
      />
    );
  }
  return (
    <button
      type="button"
      onClick={() => { setDraft(has ? String(value) : ''); setEditing(true); }}
      style={{ ...NUM, display: 'inline-flex', alignItems: 'center', gap: 4, minHeight: 32, padding: '0 2px', background: 'none', fontSize: 12, fontWeight: 600, color: has ? 'var(--text-2)' : 'var(--red)' }}
    >
      <span style={{ color: 'var(--text-3)', fontWeight: 500 }}>{label}</span>
      {has ? won(value) : (emptyText || '없음')}
      <span style={{ fontSize: 10, color: 'var(--text-4)' }}>✎</span>
    </button>
  );
}

export default function CommissionSection() {
  const { sites, companies, updateSite, updateCompany, salary, saveSalary, showToast } = useData();
  const [pay, setPay] = useState(defaultPayMonth);
  const [open, setOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [readingIds, setReadingIds] = useState(() => new Set());
  const [bulk, setBulk] = useState(null); // { done, total }

  const { start, end } = commissionPeriod(pay.year, pay.month);

  const list = useMemo(() => sites
    .filter(s => s.status !== '취소' && s.constructDate && s.constructDate >= start && s.constructDate <= end)
    .sort((a, b) => a.constructDate.localeCompare(b.constructDate)),
  [sites, start, end]);

  // 업체 이름 → 업체 (현장은 업체 이름으로 연결됨)
  const companyByName = useMemo(() => {
    const m = {};
    companies.forEach(c => { m[c.name] = c; });
    return m;
  }, [companies]);

  // 업체별로 묶기
  const groups = useMemo(() => {
    const m = new Map();
    list.forEach(s => {
      const name = s.companyName || '기타';
      if (!m.has(name)) m.set(name, { name, company: companyByName[name], sites: [] });
      m.get(name).sites.push(s);
    });
    return [...m.values()];
  }, [list, companyByName]);

  // 회사/본인별 합계: 견적 합계(수금액, 양중비·철거 포함) / 기준금액(제외 후) / 수수료
  const totals = useMemo(() => {
    const t = {
      회사: { gross: 0, base: 0, fee: 0, n: 0 },
      본인: { gross: 0, base: 0, fee: 0, n: 0 },
      commission: 0, missingBase: 0, missingOwner: 0,
    };
    groups.forEach(g => {
      const owner = g.company?.owner || '';
      const key = owner === '본인' ? '본인' : '회사';
      if (!owner) t.missingOwner += 1;
      g.sites.forEach(s => {
        const fee = siteCommission(s, owner, salary);
        t[key].gross += Number(s.collectedAmount) || 0;
        t[key].base += Number(s.commissionBase) || 0;
        t[key].fee += fee;
        t[key].n += 1;
        t.commission += fee;
        if (isEmpty(s.commissionBase)) t.missingBase += 1;
      });
    });
    return t;
  }, [groups, salary]);

  const pb = salaryBreakdown(totals.commission, salary);

  const goPay = (dir) => setPay(p => {
    let m = p.month + dir; let y = p.year;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    return { year: y, month: m };
  });

  // onlyMissing: 비어 있는 칸만 채움 (일괄 읽기). 개별 '읽기'는 기준금액을 다시 읽어 덮어씀.
  const readOne = async (site, onlyMissing) => {
    const urls = getImageList(site, 'quote');
    if (!urls.length) return false;
    setReadingIds(prev => new Set(prev).add(site.id));
    try {
      const r = await readQuoteAmount(urls);
      const patch = {};
      if (!onlyMissing || isEmpty(site.commissionBase)) patch.commissionBase = r.commissionBase;
      if (!(Number(site.collectedAmount) > 0)) patch.collectedAmount = r.supplyTotal;
      if (Object.keys(patch).length) await updateSite({ id: site.id, ...patch });
      return true;
    } catch (err) {
      showToast(`${site.siteName}: ${err.message || '견적서를 읽지 못했습니다'}`);
      return false;
    } finally {
      setReadingIds(prev => { const n = new Set(prev); n.delete(site.id); return n; });
    }
  };

  // 기준금액이나 수금액이 비어 있고 견적서가 있는 현장
  const readable = list.filter(s =>
    (isEmpty(s.commissionBase) || !(Number(s.collectedAmount) > 0)) && getImageList(s, 'quote').length > 0);
  const readAllMissing = async () => {
    if (!readable.length || bulk) return;
    setBulk({ done: 0, total: readable.length });
    let ok = 0;
    for (let i = 0; i < readable.length; i++) {
      if (await readOne(readable[i], true)) ok += 1;
      setBulk({ done: i + 1, total: readable.length });
    }
    setBulk(null);
    showToast(`견적서 ${ok}개를 읽어 빈 금액을 채웠습니다`);
  };

  const insuranceMissing = !(Number(salary.insurance) > 0);
  const warnings = [
    totals.missingBase > 0 && `기준금액 없는 현장 ${totals.missingBase}건 · 수수료 0원으로 계산`,
    totals.missingOwner > 0 && `업체구분 미지정 ${totals.missingOwner}곳 · 회사 ${salary.companyRate}%로 계산`,
    insuranceMissing && '설정(⚙)에서 4대보험 공제액을 입력하세요',
  ].filter(Boolean);

  const rateOf = (o) => (o === '본인' ? salary.ownRate : salary.companyRate);
  const cell = { ...NUM, fontSize: 14, fontWeight: 700, color: 'var(--text-1)', textAlign: 'right', padding: '9px 0', whiteSpace: 'nowrap' };
  const headCell = { fontSize: 12, fontWeight: 700, textAlign: 'right', padding: '0 0 6px' };
  const rowLabel = { fontSize: 13, fontWeight: 600, color: 'var(--text-2)', padding: '9px 0' };

  return (
    <div style={{ padding: '0 16px 24px' }}>
      <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-sm)', padding: '16px 16px 6px' }}>
        {/* 헤더 */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--text-1)' }}>영업수수료</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <button className="cal-icon-btn" style={{ width: 32, height: 32 }} onClick={() => goPay(-1)} aria-label="이전 달 월급"><Chevron dir={-1} /></button>
            <div style={{ ...NUM, textAlign: 'center', minWidth: 58 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-3)', lineHeight: 1.2 }}>{pay.year}</div>
              <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-1)', lineHeight: 1.3 }}>{pay.month}월 5일</div>
            </div>
            <button className="cal-icon-btn" style={{ width: 32, height: 32 }} onClick={() => goPay(1)} aria-label="다음 달 월급"><Chevron dir={1} /></button>
            <button className="cal-icon-btn" style={{ width: 32, height: 32, marginLeft: 2 }} onClick={() => setShowSettings(true)} aria-label="월급 설정">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </button>
          </div>
        </div>

        <div style={{ ...NUM, fontSize: 12, color: 'var(--text-3)', marginTop: 6 }}>
          {shortDate(start)} ~ {shortDate(end)} 시공 현장 {list.length}건
        </div>

        {/* 요약 */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12 }}>
          {[
            { label: '총 영업수수료', value: totals.commission, dot: 'var(--primary)' },
            { label: '이번 달 총 수령', value: pb.total, dot: 'var(--green)' },
          ].map(t => (
            <div key={t.label} style={{ background: 'var(--bg)', borderRadius: 12, padding: '12px 14px', minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: t.dot, flexShrink: 0 }} />
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-2)' }}>{t.label}</span>
              </div>
              <div style={{ ...NUM, fontSize: 19, fontWeight: 800, color: 'var(--text-1)', marginTop: 6, letterSpacing: '-0.3px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{won(t.value)}</div>
            </div>
          ))}
        </div>

        {warnings.length > 0 && (
          <div style={{ marginTop: 10, background: 'var(--red-light)', borderRadius: 10, padding: '8px 12px' }}>
            {warnings.map(w => (
              <div key={w} style={{ fontSize: 12, fontWeight: 500, color: 'var(--red)', lineHeight: 1.6 }}>· {w}</div>
            ))}
          </div>
        )}

        {open && (
          <>
            {/* 수수료 계산 — 회사 / 본인 */}
            <SubTitle>수수료 계산</SubTitle>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', columnGap: 16, borderBottom: '1px solid var(--border)' }}>
              <div />
              {OWNER_OPTIONS.map(o => (
                <div key={o} style={{ ...headCell, color: OWNER_STYLE[o].color }}>{o} {rateOf(o)}% · {totals[o].n}건</div>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', columnGap: 16 }}>
              <div style={rowLabel}>견적 합계<div style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-3)', marginTop: 2 }}>양중비·철거 포함</div></div>
              {OWNER_OPTIONS.map(o => <div key={o} style={cell}>{won(totals[o].gross)}</div>)}
              <div style={{ ...rowLabel, borderTop: '1px solid var(--border)' }}>기준금액<div style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-3)', marginTop: 2 }}>양중비·철거 제외</div></div>
              {OWNER_OPTIONS.map(o => <div key={o} style={{ ...cell, borderTop: '1px solid var(--border)' }}>{won(totals[o].base)}</div>)}
              <div style={{ ...rowLabel, borderTop: '1px solid var(--border)', color: 'var(--text-1)', fontWeight: 700 }}>수수료</div>
              {OWNER_OPTIONS.map(o => <div key={o} style={{ ...cell, borderTop: '1px solid var(--border)', color: 'var(--primary)' }}>{won(totals[o].fee)}</div>)}
            </div>

            {/* 월급 내역 */}
            <SubTitle>월급 내역</SubTitle>
            <Row label="통장 입금" value={won(pb.deposit)} />
            <Row
              label="따로 받을 수수료"
              value={won(pb.extraCommission)}
              color={pb.extraCommission < 0 ? 'var(--red)' : undefined}
            />
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
              marginTop: 8, padding: '14px 16px', borderRadius: 12,
              background: 'var(--primary)', color: '#fff',
            }}>
              <span style={{ fontSize: 14, fontWeight: 700 }}>이번 달 총 수령</span>
              <span style={{ ...NUM, fontSize: 19, fontWeight: 800, letterSpacing: '-0.3px', whiteSpace: 'nowrap' }}>{won(pb.total)}</span>
            </div>

            {/* 업체별 */}
            <SubTitle
              right={readable.length > 0 && (
                <button
                  onClick={readAllMissing}
                  disabled={!!bulk}
                  style={{ fontSize: 12, fontWeight: 700, height: 30, padding: '0 10px', borderRadius: 8, background: 'var(--primary-light)', color: 'var(--primary)', opacity: bulk ? 0.6 : 1 }}
                >
                  {bulk ? `읽는 중 ${bulk.done}/${bulk.total}` : `빈 금액 견적서로 채우기 (${readable.length})`}
                </button>
              )}
            >
              업체별
            </SubTitle>
            {list.length === 0 && (
              <div style={{ fontSize: 13, color: 'var(--text-3)', padding: '16px 0', textAlign: 'center' }}>이 기간에 시공한 현장이 없습니다</div>
            )}
            {groups.map(g => {
              const owner = g.company?.owner || '';
              const groupFee = g.sites.reduce((sum, x) => sum + siteCommission(x, owner, salary), 0);
              return (
                <div key={g.name} style={{ marginBottom: 10, background: 'var(--surface)', borderRadius: 12, overflow: 'hidden', boxShadow: '0 0 0 1px var(--border)' }}>
                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
                    padding: '10px 12px', background: 'var(--bg)',
                    borderLeft: `4px solid ${owner ? OWNER_STYLE[owner].color : 'var(--text-4)'}`,
                  }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.name}</div>
                      <div style={{ ...NUM, fontSize: 12, color: 'var(--text-3)', marginTop: 2 }}>{g.sites.length}건 · 수수료 {won(groupFee)}</div>
                    </div>
                    {g.company ? (
                      <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                        {OWNER_OPTIONS.map(o => {
                          const active = owner === o;
                          const st = OWNER_STYLE[o];
                          return (
                            <button
                              key={o}
                              onClick={() => { if (!active) updateCompany({ id: g.company.id, owner: o }); }}
                              aria-pressed={active}
                              style={{
                                fontSize: 12, fontWeight: 700, height: 30, padding: '0 10px', borderRadius: 8,
                                background: active ? st.bg : 'var(--surface)', color: active ? st.color : 'var(--text-3)',
                                border: `1.5px solid ${active ? st.color : 'var(--border)'}`,
                                transitionProperty: 'background-color, color, border-color', transitionDuration: '150ms',
                              }}
                            >
                              {o} {rateOf(o)}%
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <span style={{ fontSize: 12, color: 'var(--text-3)' }}>업체 없음</span>
                    )}
                  </div>
                  {g.sites.map(s => {
                    const reading = readingIds.has(s.id);
                    const hasQuote = getImageList(s, 'quote').length > 0;
                    return (
                      <div key={s.id} style={{ padding: '10px 12px 6px', borderTop: '1px solid var(--border)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                          <div style={{ minWidth: 0, fontSize: 14, fontWeight: 600, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.siteName}</div>
                          <div style={{ ...NUM, fontSize: 14, fontWeight: 700, color: 'var(--text-1)', flexShrink: 0 }}>{won(siteCommission(s, owner, salary))}</div>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 2 }}>시공 {fmtDate(s.constructDate)}</div>
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 10, marginTop: 2 }}>
                          <AmountEditor label="견적" value={s.collectedAmount} emptyText="없음" onSave={n => updateSite({ id: s.id, collectedAmount: n })} />
                          <AmountEditor label="기준" value={s.commissionBase} onSave={n => updateSite({ id: s.id, commissionBase: n })} />
                          {hasQuote && (
                            <button
                              onClick={() => readOne(s, false)}
                              disabled={reading || !!bulk}
                              aria-label="견적서에서 다시 읽기"
                              style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 700, height: 30, padding: '0 10px', borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-2)', opacity: (reading || bulk) ? 0.5 : 1 }}
                            >
                              {reading ? '읽는 중' : '다시 읽기'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </>
        )}

        <button
          onClick={() => setOpen(o => !o)}
          aria-expanded={open}
          style={{ width: '100%', height: 44, marginTop: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, fontSize: 13, fontWeight: 600, color: 'var(--text-3)', background: 'none' }}
        >
          {open ? '접기' : '자세히 보기'}
          <span style={{ display: 'inline-flex', transform: `rotate(${open ? -90 : 90}deg)`, transitionProperty: 'transform', transitionDuration: '150ms' }}><Chevron dir={1} /></span>
        </button>
      </div>

      {showSettings && (
        <SalarySettingsModal salary={salary} onClose={() => setShowSettings(false)} onSave={saveSalary} />
      )}
    </div>
  );
}
