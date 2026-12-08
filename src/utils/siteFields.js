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
