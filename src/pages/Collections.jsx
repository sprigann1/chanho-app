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

function formatAmountShort(n) {
  const num = Number(n) || 0;
  if (num >= 100000000) return `${(num / 100000000).toFixed(1)}억`;
  if (num >= 10000) return `${Math.floor(num / 10000).toLocaleString()}만`;
  return num.toLocaleString();
}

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
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
          autoFocus
          style={{ width: 90, padding: '4px 8px', borderRadius: 6, border: '1.5px solid var(--primary)', fontSize: 13, fontWeight: 600 }}
        />
        <button onClick={save} style={{ fontSize: 12, color: '#fff', background: 'var(--primary)', padding: '4px 8px', borderRadius: 6, fontWeight: 600 }}>확인</button>
      </div>
    );
  }

  return (
    <div
      onClick={startEdit}
      style={{ display: 'flex', alignItems: 'center', gap: 3, cursor: 'pointer', color: '#16A34A', fontWeight: 600, fontSize: 14 }}
    >
      수금 {formatAmountShort(value)}원
      <span style={{ fontSize: 10, color: 'var(--text-3)' }}>✎</span>
    </div>
  );
}

// 배지 색상 — 미수금: 실측예정(#3B82F6), 수금완료: 수금완료(#D97706)
const BADGE_UNCOLLECTED = { bg: '#3B82F6', text: '#FFFFFF', displayColor: '#3B82F6' };
const BADGE_COLLECTED   = { bg: '#D97706', text: '#FFFFFF', displayColor: '#D97706' };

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

  // ── 전체 현황 ────────────────────────────────────────────────────────────────
  const totalCollected   = sites.reduce((s, x) => s + (Number(x.collectedAmount) || 0), 0);
  const totalContract    = sites.reduce((s, x) => s + (Number(x.contractAmount) || 0), 0);
  const totalUncollected = totalContract - totalCollected;

  // ── 해당월 시공 현황 ─────────────────────────────────────────────────────────
  const monthSitesAll = sites
    .filter(s => s.constructDate?.startsWith(monthPrefix))
    .map(s => ({
      ...s,
      uncollected: (Number(s.contractAmount) || 0) - (Number(s.collectedAmount) || 0),
    }));

  const monthCollectedTotal   = monthSitesAll.reduce((sum, s) => sum + (Number(s.collectedAmount) || 0), 0);
  const monthUncollectedTotal = monthSitesAll.reduce((sum, s) => sum + Math.max(0, s.uncollected), 0);

  const monthUncollectedSites = monthSitesAll
    .filter(s => s.uncollected > 0)
    .sort((a, b) => (a.constructDate || '').localeCompare(b.constructDate || ''));

  const monthCollectedSites = monthSitesAll
    .filter(s => s.uncollected <= 0 && Number(s.collectedAmount) > 0)
    .sort((a, b) => (a.constructDate || '').localeCompare(b.constructDate || ''));

  const allUncollectedSites = sites
    .map(s => ({ ...s, uncollected: (Number(s.contractAmount) || 0) - (Number(s.collectedAmount) || 0) }))
    .filter(s => s.uncollected > 0)
    .sort((a, b) => (a.constructDate || '').localeCompare(b.constructDate || ''));

  const allCollectedSites = sites
    .map(s => ({ ...s, uncollected: (Number(s.contractAmount) || 0) - (Number(s.collectedAmount) || 0) }))
    .filter(s => s.uncollected <= 0 && Number(s.collectedAmount) > 0)
    .sort((a, b) => (a.constructDate || '').localeCompare(b.constructDate || ''));

  const mn = monthYear.month + 1;
  // 왼쪽: 미수금, 오른쪽: 수금완료
  const badges = [
    { key: 'total-uncollected', label: '전체 미수금',      amount: totalUncollected,      scheme: BADGE_UNCOLLECTED, sites: allUncollectedSites,   isCollected: false },
    { key: 'total-collected',   label: '전체 수금완료',    amount: totalCollected,        scheme: BADGE_COLLECTED,   sites: allCollectedSites,     isCollected: true },
    { key: 'month-uncollected', label: `${mn}월 미수금`,   amount: monthUncollectedTotal, scheme: BADGE_UNCOLLECTED, sites: monthUncollectedSites, isCollected: false },
    { key: 'month-collected',   label: `${mn}월 수금완료`, amount: monthCollectedTotal,   scheme: BADGE_COLLECTED,   sites: monthCollectedSites,   isCollected: true },
  ];

  const activeBadgeData = badges.find(b => b.key === activeBadge);
  const displaySites    = activeBadgeData ? activeBadgeData.sites : monthUncollectedSites;
  const isCollectedView = activeBadgeData?.isCollected ?? false;
  const displayColor    = activeBadgeData ? activeBadgeData.scheme.displayColor : BADGE_UNCOLLECTED.displayColor;
  const displayLabel    = activeBadgeData ? activeBadgeData.label : `${mn}월 미수금`;
  const displayTotal    = displaySites.reduce(
    (sum, s) => sum + (isCollectedView ? (Number(s.collectedAmount) || 0) : s.uncollected),
    0
  );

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
    companyMap[name].total += isCollectedView ? (Number(s.collectedAmount) || 0) : s.uncollected;
  });

  const handleUpdateAmount = (site, val) => {
    // 바꾼 칸만 저장 (현장 전체를 덮어쓰지 않음)
    if ((Number(site.collectedAmount) || 0) === val) return;
    updateSite({ id: site.id, collectedAmount: val });
  };

  const navBtn = {
    fontSize: 20, fontWeight: 700, color: 'var(--text-2)',
    padding: '4px 5px', background: 'none', letterSpacing: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  };

  return (
    <PullToRefresh onRefresh={refresh}>
      <div className="page-header">
        <div className="page-title">수금 현황</div>
      </div>

      {/* 4개 배지 */}
      <div style={{ padding: '0 16px 16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {badges.map(badge => {
          const isActive = activeBadge === badge.key;
          const { bg, text, displayColor: dc } = badge.scheme;
          return (
            <div
              key={badge.key}
              onClick={() => setActiveBadge(isActive ? null : badge.key)}
              style={{
                background: bg,
                borderRadius: 'var(--radius-lg)', padding: '10px 12px',
                outline: isActive ? `3px solid ${dc}` : '2px solid transparent',
                outlineOffset: isActive ? 2 : 0,
                cursor: 'pointer',
                transition: 'outline 0.15s',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 600, color: text, marginBottom: 4 }}>{badge.label}</div>
              <div style={{ fontSize: 15, fontWeight: 800, color: text, letterSpacing: '-0.5px', lineHeight: 1.4 }}>
                {formatAmount(badge.amount)} ({badge.sites.length}건)
              </div>
            </div>
          );
        })}
      </div>

      {/* 영업수수료 */}
      <CommissionSection />

      {/* 달별 탐색 + 목록 */}
      <div style={{ padding: '0 16px' }}>
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          paddingBottom: 12, marginBottom: 16,
          borderBottom: '2px solid var(--border)',
        }}>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-1)' }}>
            {displayLabel}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
            <button style={navBtn} onClick={() => goMonth(-1)}>&lt;</button>
            <span style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-1)', letterSpacing: 0 }}>
              {monthYear.year}년{monthYear.month + 1}월
            </span>
            <button style={navBtn} onClick={() => goMonth(1)}>&gt;</button>
          </div>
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
                <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: 19, fontWeight: 800, color: 'var(--text-1)' }}>{companyName}</span>
                </div>

                <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-lg)', overflow: 'hidden', boxShadow: 'var(--shadow-sm)' }}>
                  {group.sites.map((s, idx) => (
                    <div
                      key={s.id}
                      style={{
                        padding: '14px 16px',
                        borderBottom: idx < group.sites.length - 1 ? '1.5px solid var(--border)' : 'none',
                        background: 'var(--surface)',
                      }}
                    >
                      {/* 현장명 + 금액 */}
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 8 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-1)', marginBottom: 5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {s.siteName}
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px 10px' }}>
                            {s.constructDate && (
                              <span style={{ fontSize: 14, color: '#34D399', fontWeight: 500 }}>
                                시공 {fmtDate(s.constructDate)}
                              </span>
                            )}
                            {s.collectDate && (
                              <span style={{ fontSize: 14, color: '#F59E0B', fontWeight: 500 }}>
                                수금예정 {fmtDate(s.collectDate)}
                              </span>
                            )}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 12 }}>
                          <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 2 }}>
                            {isCollectedView ? '수금완료' : '미수금'}
                          </div>
                          <div style={{ fontSize: 17, fontWeight: 800, color: displayColor }}>
                            {isCollectedView ? formatAmount(s.collectedAmount) : formatAmount(s.uncollected)}
                          </div>
                        </div>
                      </div>

                      {/* 계약 정보 + 수금액 수정 (미수금 뷰에만) */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ fontSize: 15, fontWeight: 500, color: 'var(--text-2)' }}>
                          계약 {formatAmountShort(s.contractAmount)}원
                        </div>
                        {!isCollectedView && (
                          <InlineAmount
                            value={s.collectedAmount}
                            onSave={val => handleUpdateAmount(s, val)}
                          />
                        )}
                      </div>

                      {/* 수금 진행 바 */}
                      {Number(s.contractAmount) > 0 && (
                        <div style={{ marginTop: 8, height: 4, background: 'var(--border)', borderRadius: 2, overflow: 'hidden' }}>
                          <div style={{
                            height: '100%', borderRadius: 2,
                            width: `${Math.min(100, Math.round((Number(s.collectedAmount) || 0) / Number(s.contractAmount) * 100))}%`,
                            background: '#16A34A', transition: 'width 0.4s ease',
                          }} />
                        </div>
                      )}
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
