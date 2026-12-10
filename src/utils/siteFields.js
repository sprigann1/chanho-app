import { toLocalDateStr } from './date';

// ─── 사춤현황 / 시공팀 ──────────────────────────────────────────────────────────
export const SACHUM_OPTIONS = ['사춤예약', '사춤완료', '사춤없음'];
export const SACHUM_STYLE = {
  '사춤예약': { bg: '#EFF6FF', color: '#2563EB' },
  '사춤완료': { bg: '#DCFCE7', color: '#16A34A' },
  '사춤없음': { bg: '#F2F4F6', color: '#6B7280' },
};

export const TEAM_OPTIONS = ['병도', '진진', '정품', 'EM', '윈', '태성'];
// 팀별 색상
export const TEAM_STYLES = {
  '병도': { bg: '#EEF2FF', color: '#4F46E5' },
  '진진': { bg: '#FDF2F8', color: '#DB2777' },
  '정품': { bg: '#ECFDF5', color: '#059669' },
  'EM':   { bg: '#FEFCE8', color: '#CA8A04' },
  '윈':   { bg: '#ECFEFF', color: '#0891B2' },
  '태성': { bg: '#F5F3FF', color: '#7C3AED' },
};
const TEAM_FALLBACK = { bg: '#F5F3FF', color: '#7C3AED' };
export function teamStyle(team) {
  return TEAM_STYLES[team] || TEAM_FALLBACK;
}

// ─── 실측지 / 견적서 이미지 (단일 → 복수 호환) ─────────────────────────────────
// 기존 데이터(measureImageUrl 단일 필드)는 그대로 읽고, 새 데이터는 *Urls 배열을 사용
export function getImageList(site, kind) {
  const arr = site?.[`${kind}ImageUrls`];
  if (Array.isArray(arr)) return arr.filter(Boolean);
  const single = site?.[`${kind}ImageUrl`];
  return single ? [single] : [];
}

export function getSiteImages(site) {
  const label = (base, list, i) => (list.length > 1 ? `${base} ${i + 1}` : base);
  const m = getImageList(site, 'measure');
  const q = getImageList(site, 'quote');
  return [
    ...m.map((url, i) => ({ url, label: label('실측지', m, i), kind: 'measure' })),
    ...q.map((url, i) => ({ url, label: label('견적서', q, i), kind: 'quote' })),
  ];
}

// ─── 진행중 현장 정렬 규칙 ─────────────────────────────────────────────────────
// 1. 실측일·시공일 중 가장 빠른 날짜 기준
// 2. 같은 날짜면 실측일 우선
// 3. 오늘 이전(이미 지난) 실측일·시공일은 무시
// 4. 완료되지 않은 AS의 AS 날짜도 포함 (같은 날짜면 실측 → 시공 → AS 순)
export function scheduleKey(site, todayStr = toLocalDateStr()) {
  const candidates = [];
  if (site.measureDate && site.measureDate >= todayStr) {
    candidates.push({ date: site.measureDate, rank: 0, time: site.measureTime || '' });
  }
  if (site.constructDate && site.constructDate >= todayStr) {
    candidates.push({ date: site.constructDate, rank: 1, time: site.constructTime || '' });
  }
  if (site.asDate && hasAS(site)) {
    candidates.push({ date: site.asDate, rank: 2, time: site.asTime || '' });
  }
  if (candidates.length === 0) return null;
  candidates.sort(compareKey);
  return candidates[0];
}

function compareKey(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.rank !== b.rank) return a.rank - b.rank;
  return (a.time || '99:99').localeCompare(b.time || '99:99');
}

export function compareBySchedule(todayStr = toLocalDateStr()) {
  return (a, b) => {
    const ka = scheduleKey(a, todayStr);
    const kb = scheduleKey(b, todayStr);
    if (ka && kb) return compareKey(ka, kb);
    if (ka) return -1;
    if (kb) return 1;
    return 0;
  };
}

// ─── AS ───────────────────────────────────────────────────────────────────────
export const AS_COLOR = '#EF4444';
export const AS_DONE = 'AS완료';
// AS 내용이 적혀 있는지
export function hasASContent(site) {
  return typeof site?.asContent === 'string' && site.asContent.trim() !== '';
}
// 처리해야 할(완료 안 된) AS인지 — 전체현황 AS 수, 진행중 표시 기준
export function hasAS(site) {
  return hasASContent(site) && site.asStatus !== AS_DONE;
}

// ─── 영업수수료 ──────────────────────────────────────────────────────────────
// 업체구분 (업체의 새 필드 owner) — 그 업체의 모든 현장(앞으로 들어올 현장 포함)에 같은 요율 적용
export const OWNER_OPTIONS = ['회사', '본인'];
export const OWNER_STYLE = {
  '회사': { bg: '#EFF6FF', color: '#2563EB' },
  '본인': { bg: '#FFF7ED', color: '#EA580C' },
};

export const DEFAULT_SALARY = {
  baseSalary: 2200000,      // 원래 기본급
  reportedSalary: 3500000,  // 대출 때문에 잡아 둔 기본급 (통장 입금 기준)
  cashBonus: 300000,        // 현금으로 받는 금액
  insurance: 0,             // 4대보험 공제액 (명세서 금액)
  companyRate: 3,           // 회사 현장 수수료율 (%)
  ownRate: 4,               // 본인 현장 수수료율 (%)
};

// 지급월(year, month: 1~12) 월급의 정산 기간: 두 달 전 24일 ~ 한 달 전 23일
// 예) 2026년 11월 5일 월급 → 2026-09-24 ~ 2026-10-23
export function commissionPeriod(year, month) {
  const d = (y, m, day) => {
    const dt = new Date(y, m - 1, day);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  };
  return { start: d(year, month - 2, 24), end: d(year, month - 1, 23) };
}

// owner: 현장이 속한 업체의 구분 ('회사' | '본인' | '' = 미지정 → 회사 요율)
export function commissionRate(owner, salary) {
  return owner === '본인' ? Number(salary.ownRate) || 0 : Number(salary.companyRate) || 0;
}

export function siteCommission(site, owner, salary) {
  const base = Number(site.commissionBase) || 0;
  return Math.round(base * commissionRate(owner, salary) / 100);
}

// 월급 내역 (원래 기본급 + 현금 + 총수수료 − 4대보험 = 받을 돈)
export function salaryBreakdown(totalCommission, salary) {
  const base = Number(salary.baseSalary) || 0;
  const reported = Number(salary.reportedSalary) || 0;
  const cash = Number(salary.cashBonus) || 0;
  const insurance = Number(salary.insurance) || 0;
  const commissionInDeposit = Math.max(0, reported - base - cash); // 통장 입금에 이미 들어 있는 수수료
  const deposit = reported - insurance;                            // 통장 입금
  const extraCommission = totalCommission - commissionInDeposit;   // 따로 받을 수수료
  return { deposit, commissionInDeposit, extraCommission, total: deposit + extraCommission };
}
