import React, { useState, useRef } from 'react';
import { useData } from '../context/DataContext';
import PullToRefresh from '../components/PullToRefresh';
import { fmtDate } from '../utils/date';
import CommissionSection from '../components/CommissionSection';

function formatAmount(n) {
  const num = Number(n) || 0;
  if (num >= 100000000) return `${(num / 100000000).toFixed(1)}억원`;
  if (num >= 10000) return `${Math.floor(num / 10000).toLocaleString()}만원`;
  return `${num.toLocaleString()}원`;
}

const NUM = { fontVariantNumeric: 'tabular-nums' };

function InlineAmount({ value, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef(null);

  const startEdit = () => {
    setDraft(String(Number(value) || 0));
    setEditing(true);
    setTimeout(() => inputRef.current?.select(), 30);
  };

  const save = () => {
    onSave(Number(draft) || 0);
    setEditing(false);
  };

  if (editing) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <input
          ref={inputRef}
          type="number"
          inputMode="numeric"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
          autoFocus
          aria-label="수금액"
          style={{ ...NUM, width: 116, height: 32, padding: '0 8px', borderRadius: 8, border: '1.5px solid var(--primary)', fontSize: 13, fontWeight: 600, background: 'var(--surface)', color: 'var(--text-1)' }}
        />
        <button onMouseDown={e => e.preventDefault()} onClick={save} style={{ fontSize: 12, color: '#fff', background: 'var(--primary)', height: 32, padding: '0 10px', borderRadius: 8, fontWeight: 700 }}>확인</button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={startEdit}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minHeight: 32, background: 'none', fontSize: 12, fontWeight: 600, color: 'var(--text-3)' }}
    >
      금액 수정 <span style={{ fontSize: 10, color: 'var(--text-4)' }}>✎</span>
    </button>
  );
}

const Chevron = ({ dir }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d={dir < 0 ? 'M10 3L5 8l5 5' : 'M6 3l5 5-5 5'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// 미수금: 현장 상태 색(실측예정 파랑) / 수금완료: 수금완료 상태 색(주황)
const TONE_UNPAID = { color: '#3B82F6', light: 'var(--primary-light)' };
const TONE_PAID   = { color: '#D97706', light: 'var(--orange-light)' };

const amountOf = (s) => Number(s.collectedAmount) || 0;
const isPaid = (s) => s.status === '수금완료';

export default function Collections() {
  const { sites, updateSite, refresh } = useData();
  const now = new Date();
  const [monthYear, setMonthYear] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [activeBadge, setActiveBadge] = useState(null);

  const goMonth = (dir) => {
    setMonthYear(prev => {
      let m = prev.month + dir;
      let y = prev.year;
      if (m < 0) { m = 11; y--; }
      if (m > 11) { m = 0; y++; }
      return { year: y, month: m };
    });
    setActiveBadge(null);
  };

  const monthPrefix = `${monthYear.year}-${String(monthYear.month + 1).padStart(2, '0')}`;
  const byConstruct = (a, b) => (a.constructDate || '').localeCompare(b.constructDate || '');

  // 수금액(견적 합계)이 있는 현장만 — 현장상태가 '수금완료'면 수금완료, 아니면 미수금
  const withAmount = sites.filter(s => s.status !== '취소' && amountOf(s) > 0);
  const allUnpaid  = withAmount.filter(s => !isPaid(s)).sort(byConstruct);
  const allPaid    = withAmount.filter(isPaid).sort(byConstruct);
  const monthSites = withAmount.filter(s => s.constructDate?.startsWith(monthPrefix));
  const monthUnpaid = monthSites.filter(s => !isPaid(s)).sort(byConstruct);
  const monthPaid   = monthSites.filter(isPaid).sort(byConstruct);
  const sum = (arr) => arr.reduce((t, s) => t + amountOf(s), 0);

  const mn = monthYear.month + 1;
  const badges = [
    { key: 'total-uncollected', label: '전체 미수금',      tone: TONE_UNPAID, sites: allUnpaid,   isCollected: false },
    { key: 'total-collected',   label: '전체 수금완료',    tone: TONE_PAID,   sites: allPaid,     isCollected: true },
    { key: 'month-uncollected', label: `${mn}월 미수금`,   tone: TONE_UNPAID, sites: monthUnpaid, isCollected: false },
    { key: 'month-collected',   label: `${mn}월 수금완료`, tone: TONE_PAID,   sites: monthPaid,   isCollected: true },
  ].map(b => ({ ...b, amount: sum(b.sites) }));

  const activeBadgeData = badges.find(b => b.key === activeBadge) || badges[2];
  const displaySites    = activeBadgeData.sites;
  const isCollectedView = activeBadgeData.isCollected;
  const displayColor    = activeBadgeData.tone.color;
  const displayLabel    = activeBadgeData.label;
  const displayTotal    = activeBadgeData.amount;
  const isMonthView     = activeBadgeData.key.startsWith('month');

  // 업체별 그룹핑
  const companyMap   = {};
  const companyOrder = [];
  displaySites.forEach(s => {
    const name = s.companyName || '기타';
    if (!companyMap[name]) {
      companyMap[name] = { sites: [], total: 0 };
      companyOrder.push(name);
    }
    companyMap[name].sites.push(s);
    companyMap[name].total += amountOf(s);
  });

  const handleUpdateAmount = (site, val) => {
    // 바꾼 칸만 저장 (현장 전체를 덮어쓰지 않음)
    if (amountOf(site) === val) return;
    updateSite({ id: site.id, collectedAmount: val });
  };

  return (
    <PullToRefresh onRefresh={refresh}>
      <div className="page-header">
        <div className="page-title">수금 현황</div>
      </div>

      {/* 요약 카드 4개 */}
      <div style={{ padding: '0 16px 16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {badges.map(badge => {
          const isActive = activeBadgeData.key === badge.key;
          const { color, light } = badge.tone;
          return (
            <button
              key={badge.key}
              type="button"
              onClick={() => setActiveBadge(badge.key)}
              aria-pressed={isActive}
              className="collect-card"
              style={{
                textAlign: 'left',
                background: isActive ? light : 'var(--surface)',
                borderRadius: 'var(--radius-lg)', padding: '14px 14px 12px',
                boxShadow: isActive ? `inset 0 0 0 2px ${color}` : 'var(--shadow-sm)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: color, flexShrink: 0 }} />
                <span style={{ fontSize: 13, fontWeight: 600, color: isActive ? color : 'var(--text-2)' }}>{badge.label}</span>
              </div>
              <div style={{ ...NUM, fontSize: 19, fontWeight: 800, color: 'var(--text-1)', letterSpacing: '-0.4px', marginTop: 8, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {formatAmount(badge.amount)}
              </div>
              <div style={{ ...NUM, fontSize: 12, fontWeight: 500, color: 'var(--text-3)', marginTop: 2 }}>{badge.sites.length}건</div>
            </button>
          );
        })}
      </div>

      {/* 영업수수료 */}
      <CommissionSection />

      {/* 목록 헤더 */}
      <div style={{ padding: '0 16px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: displayColor, flexShrink: 0 }} />
              <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-1)', textWrap: 'balance' }}>{displayLabel}</span>
            </div>
            <div style={{ ...NUM, fontSize: 13, color: 'var(--text-3)', marginTop: 4 }}>
              {displaySites.length}건 · <span style={{ fontWeight: 700, color: displayColor }}>{formatAmount(displayTotal)}</span>
            </div>
          </div>
          {isMonthView && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <button className="cal-icon-btn" style={{ width: 32, height: 32 }} onClick={() => goMonth(-1)} aria-label="이전 달"><Chevron dir={-1} /></button>
              <div style={{ ...NUM, textAlign: 'center', minWidth: 44 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-3)', lineHeight: 1.2 }}>{monthYear.year}</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-1)', lineHeight: 1.3 }}>{mn}월</div>
              </div>
              <button className="cal-icon-btn" style={{ width: 32, height: 32 }} onClick={() => goMonth(1)} aria-label="다음 달"><Chevron dir={1} /></button>
            </div>
          )}
        </div>

        {/* 업체별 목록 */}
        {companyOrder.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">✓</div>
            <div className="empty-text">
              {displayLabel}<br />항목이 없습니다
            </div>
          </div>
        ) : (
          companyOrder.map(companyName => {
            const group = companyMap[companyName];
            return (
              <div key={companyName} style={{ marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, margin: '0 2px 8px' }}>
                  <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-1)' }}>{companyName}</span>
                  <span style={{ ...NUM, fontSize: 13, fontWeight: 600, color: 'var(--text-3)' }}>{formatAmount(group.total)}</span>
                </div>

                <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-lg)', overflow: 'hidden', boxShadow: 'var(--shadow-sm)' }}>
                  {group.sites.map((s, idx) => (
                    <div
                      key={s.id}
                      style={{
                        padding: '14px 16px',
                        borderBottom: idx < group.sites.length - 1 ? '1px solid var(--border)' : 'none',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {s.siteName}
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 10px', marginTop: 4 }}>
                            {s.constructDate && (
                              <span style={{ fontSize: 13, color: 'var(--text-3)', fontWeight: 500 }}>시공 {fmtDate(s.constructDate)}</span>
                            )}
                            {s.collectDate && (
                              <span style={{ fontSize: 13, color: '#F59E0B', fontWeight: 500 }}>수금예정 {fmtDate(s.collectDate)}</span>
                            )}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <div style={{ ...NUM, fontSize: 16, fontWeight: 800, color: displayColor }}>
                            {formatAmount(amountOf(s))}
                          </div>
                          {!isCollectedView && (
                            <InlineAmount value={s.collectedAmount} onSave={val => handleUpdateAmount(s, val)} />
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </PullToRefresh>
  );
}
