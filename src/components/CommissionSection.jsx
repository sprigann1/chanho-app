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

function Row({ label, value, strong, sub, color }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, padding: '6px 0' }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: strong ? 15 : 14, fontWeight: strong ? 800 : 600, color: 'var(--text-1)' }}>{label}</div>
        {sub && <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 2 }}>{sub}</div>}
      </div>
      <div style={{ fontSize: strong ? 17 : 15, fontWeight: strong ? 800 : 700, color: color || 'var(--text-1)', whiteSpace: 'nowrap' }}>{value}</div>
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

function BaseAmountEditor({ value, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const has = value !== '' && value != null;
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
        style={{ width: 120, padding: '4px 8px', borderRadius: 6, border: '1.5px solid var(--primary)', fontSize: 13, fontWeight: 600 }}
      />
    );
  }
  return (
    <span
      onClick={() => { setDraft(has ? String(value) : ''); setEditing(true); }}
      style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600, color: has ? 'var(--text-2)' : 'var(--red)' }}
    >
      {has ? `기준 ${won(value)}` : '기준금액 없음'} <span style={{ fontSize: 10, color: 'var(--text-3)' }}>✎</span>
    </span>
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
  const ownerOf = (s) => companyByName[s.companyName]?.owner || '';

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

  const totals = useMemo(() => {
    const t = { 회사: { base: 0, fee: 0, n: 0 }, 본인: { base: 0, fee: 0, n: 0 }, commission: 0, missingBase: 0, missingOwner: 0 };
    list.forEach(s => {
      const owner = ownerOf(s);
      const key = owner === '본인' ? '본인' : '회사';
      const fee = siteCommission(s, owner, salary);
      t[key].base += Number(s.commissionBase) || 0;
      t[key].fee += fee;
      t[key].n += 1;
      t.commission += fee;
      if (s.commissionBase === '' || s.commissionBase == null) t.missingBase += 1;
    });
    t.missingOwner = groups.filter(g => !g.company?.owner).length;
    return t;
  }, [list, groups, salary, companyByName]); // eslint-disable-line react-hooks/exhaustive-deps

  const pb = salaryBreakdown(totals.commission, salary);

  const goPay = (dir) => setPay(p => {
    let m = p.month + dir; let y = p.year;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    return { year: y, month: m };
  });

  const readOne = async (site) => {
    const urls = getImageList(site, 'quote');
    if (!urls.length) return false;
    setReadingIds(prev => new Set(prev).add(site.id));
    try {
      const r = await readQuoteAmount(urls);
      await updateSite({ id: site.id, commissionBase: r.commissionBase });
      return true;
    } catch (err) {
      showToast(`${site.siteName}: ${err.message || '견적서를 읽지 못했습니다'}`);
      return false;
    } finally {
      setReadingIds(prev => { const n = new Set(prev); n.delete(site.id); return n; });
    }
  };

  // 기준금액이 비어 있고 견적서가 있는 현장만 순서대로 읽어서 채움
  const readable = list.filter(s => (s.commissionBase === '' || s.commissionBase == null) && getImageList(s, 'quote').length > 0);
  const readAllMissing = async () => {
    if (!readable.length || bulk) return;
    setBulk({ done: 0, total: readable.length });
    let ok = 0;
    for (let i = 0; i < readable.length; i++) {
      if (await readOne(readable[i])) ok += 1;
      setBulk({ done: i + 1, total: readable.length });
    }
    setBulk(null);
    showToast(`견적서 ${ok}개를 읽어 기준금액을 채웠습니다`);
  };

  const navBtn = { fontSize: 20, fontWeight: 700, color: 'var(--text-2)', padding: '4px 8px', background: 'none' };
  const insuranceMissing = !(Number(salary.insurance) > 0);

  return (
    <div style={{ padding: '0 16px 20px' }}>
      <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-sm)', padding: '14px 16px' }}>
        {/* 헤더 */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-1)' }}>영업수수료</div>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <button style={navBtn} onClick={() => goPay(-1)} aria-label="이전 달">&lt;</button>
            <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-1)' }}>{pay.year}년 {pay.month}월 5일</span>
            <button style={navBtn} onClick={() => goPay(1)} aria-label="다음 달">&gt;</button>
            <button onClick={() => setShowSettings(true)} aria-label="월급 설정" style={{ fontSize: 18, padding: '4px 2px 4px 6px', background: 'none', color: 'var(--text-3)' }}>⚙</button>
          </div>
        </div>
        <div style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 2 }}>
          {shortDate(start)} ~ {shortDate(end)} 시공 현장 {list.length}건
        </div>

        {/* 요약 */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12 }}>
          <div style={{ background: 'var(--bg)', borderRadius: 10, padding: '10px 12px' }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-3)' }}>총 영업수수료</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--primary)', marginTop: 2 }}>{won(totals.commission)}</div>
          </div>
          <div style={{ background: 'var(--bg)', borderRadius: 10, padding: '10px 12px' }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-3)' }}>이번 달 총 수령</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-1)', marginTop: 2 }}>{won(pb.total)}</div>
          </div>
        </div>

        {(totals.missingBase > 0 || totals.missingOwner > 0 || insuranceMissing) && (
          <div style={{ fontSize: 12, color: 'var(--red)', marginTop: 8, lineHeight: 1.5 }}>
            {totals.missingBase > 0 && <div>· 기준금액 없는 현장 {totals.missingBase}건 (수수료 0원으로 계산)</div>}
            {totals.missingOwner > 0 && <div>· 업체구분 미지정 {totals.missingOwner}곳 (회사 {salary.companyRate}%로 계산)</div>}
            {insuranceMissing && <div>· ⚙ 설정에서 4대보험 공제액을 입력하세요</div>}
          </div>
        )}

        <button
          onClick={() => setOpen(o => !o)}
          style={{ width: '100%', marginTop: 10, padding: '8px 0', fontSize: 13, fontWeight: 600, color: 'var(--text-2)', background: 'none' }}
        >
          {open ? '접기 ▲' : '자세히 보기 ▼'}
        </button>

        {open && (
          <>
            {/* 월급 내역 */}
            <div style={{ borderTop: '1.5px solid var(--border)', paddingTop: 8, marginTop: 4 }}>
              {OWNER_OPTIONS.map(o => (
                <Row
                  key={o}
                  label={`${o} 업체 현장 ${totals[o].n}건 × ${o === '본인' ? salary.ownRate : salary.companyRate}%`}
                  sub={`기준금액 합계 ${won(totals[o].base)}`}
                  value={won(totals[o].fee)}
                />
              ))}
              <Row label="총 영업수수료" value={won(totals.commission)} strong color="var(--primary)" />
            </div>
            <div style={{ borderTop: '1.5px solid var(--border)', paddingTop: 8, marginTop: 8 }}>
              <Row
                label="통장 입금"
                sub={`${won(salary.reportedSalary)} − 4대보험 ${won(salary.insurance)} · 기본급 ${won(salary.baseSalary)} + 현금 ${won(salary.cashBonus)} + 수수료 ${won(pb.commissionInDeposit)} 포함`}
                value={won(pb.deposit)}
              />
              <Row
                label="따로 받을 수수료"
                sub={`총수수료 − 통장에 포함된 수수료 ${won(pb.commissionInDeposit)}`}
                value={won(pb.extraCommission)}
                color={pb.extraCommission < 0 ? 'var(--red)' : undefined}
              />
              <Row label="이번 달 총 수령" value={won(pb.total)} strong />
            </div>

            {/* 현장 목록 */}
            <div style={{ borderTop: '1.5px solid var(--border)', paddingTop: 10, marginTop: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-1)' }}>업체별 수수료</div>
                {readable.length > 0 && (
                  <button
                    onClick={readAllMissing}
                    disabled={!!bulk}
                    style={{ fontSize: 12, fontWeight: 700, padding: '6px 10px', borderRadius: 8, background: 'var(--primary-light)', color: 'var(--primary)', opacity: bulk ? 0.6 : 1 }}
                  >
                    {bulk ? `읽는 중 ${bulk.done}/${bulk.total}` : `견적서 읽기 (${readable.length}건)`}
                  </button>
                )}
              </div>
              {list.length === 0 && (
                <div style={{ fontSize: 13, color: 'var(--text-3)', padding: '12px 0', textAlign: 'center' }}>이 기간에 시공한 현장이 없습니다</div>
              )}
              {groups.map(g => {
                const owner = g.company?.owner || '';
                const groupFee = g.sites.reduce((sum, x) => sum + siteCommission(x, owner, salary), 0);
                return (
                  <div key={g.name} style={{ marginTop: 10, background: 'var(--bg)', borderRadius: 10, padding: '10px 12px' }}>
                    {/* 업체 + 업체구분 (그 업체의 모든 현장에 적용) */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 1 }}>{g.sites.length}건 · {won(groupFee)}</div>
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
                                style={{
                                  fontSize: 12, fontWeight: 700, padding: '5px 10px', borderRadius: 6,
                                  background: active ? st.bg : 'var(--surface)', color: active ? st.color : 'var(--text-3)',
                                  border: `1.5px solid ${active ? st.color : 'var(--border)'}`,
                                }}
                              >
                                {o} {o === '본인' ? salary.ownRate : salary.companyRate}%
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
                        <div key={s.id} style={{ padding: '8px 0 0', marginTop: 8, borderTop: '1px solid var(--border)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.siteName}</div>
                              <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 1 }}>시공 {fmtDate(s.constructDate)}</div>
                            </div>
                            <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-1)', flexShrink: 0 }}>{won(siteCommission(s, owner, salary))}</div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6, marginTop: 4 }}>
                            <BaseAmountEditor value={s.commissionBase} onSave={n => updateSite({ id: s.id, commissionBase: n })} />
                            {hasQuote && (
                              <button
                                onClick={() => readOne(s)}
                                disabled={reading || !!bulk}
                                aria-label="견적서에서 다시 읽기"
                                style={{ fontSize: 12, fontWeight: 700, padding: '4px 8px', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-2)', opacity: (reading || bulk) ? 0.5 : 1 }}
                              >
                                {reading ? '읽는 중' : '읽기'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {showSettings && (
        <SalarySettingsModal salary={salary} onClose={() => setShowSettings(false)} onSave={saveSalary} />
      )}
    </div>
  );
}
