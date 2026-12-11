// 견적서 이미지에서 커미션 기준금액 읽기 (서버 /api/read-quote 호출)
export async function readQuoteAmount(urls) {
  const list = (urls || []).filter(Boolean).slice(0, 6);
  if (list.length === 0) throw new Error('견적서 이미지가 없습니다');
  const res = await fetch('/api/read-quote', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ urls: list }),
  });
  let data = null;
  try { data = await res.json(); } catch {}
  if (!res.ok || !data || typeof data.commissionBase !== 'number') {
    throw new Error(data?.error || '견적서를 읽지 못했습니다');
  }
  return data; // { supplyTotal, excludedItems, commissionBase, note }
}
