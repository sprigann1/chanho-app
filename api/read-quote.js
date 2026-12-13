// 견적서(엑셀 캡처 이미지)에서 수수료 기준금액을 읽는 서버 기능 (Vercel Function)
// 기준금액 = 부가세 제외 합계(공급가) − 인상비·양중비·철거비·사다리·사춤
// OpenAI 키는 Vercel 환경변수 OPENAI_API_KEY 에 둔다 (앱 화면 코드에는 넣지 않음).

import crypto from 'node:crypto';

const ALLOWED_PREFIX = 'https://firebasestorage.googleapis.com/v0/b/chanho-app.firebasestorage.app/o/sites%2F';
const MAX_IMAGES = 6;

const PROMPT = `너는 창호 시공 견적서를 읽는 도우미야. 이미지는 엑셀로 만든 견적서를 캡처한 것이고, 여러 장이면 한 견적서의 여러 페이지야.
아래 값을 원 단위 정수로 찾아줘.

1. supplyTotal: 부가세(VAT)를 제외한 견적 합계 금액 (공급가액 합계).
   - "공급가액", "합계(VAT 별도)", "소계" 등으로 적힌 부가세 제외 총액을 우선 사용해.
   - 부가세 포함 총액만 있으면 1.1로 나눠 반올림해.
   - 할인(네고)이 적용된 최종 금액이 따로 있으면 할인 후 금액을 사용해.
   - 보통 표 아래쪽 "소계" 금액이고, "부가세 별도"면 소계가 부가세 제외 금액이야.
2. excludedItems: 아래 종류에 해당하는 품목을 하나씩 [{name: 견적서에 적힌 품목명, amount: 금액}]으로. 없으면 빈 배열.
   - 인상비, 양중비, 사다리(사다리차·스카이·윈치 포함), 철거(철거비·기존창 철거 등), 사춤
   - 같은 품목을 두 번 넣지 마.
금액은 표의 "금액" 열 값을 사용해. 규격·수량·단가 숫자와 헷갈리지 마.

확실하지 않으면 가장 그럴듯한 값을 넣고, note에 짧게 이유를 적어.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    supplyTotal: { type: 'integer' },
    excludedItems: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: { name: { type: 'string' }, amount: { type: 'integer' } },
        required: ['name', 'amount'],
      },
    },
    note: { type: 'string' },
  },
  required: ['supplyTotal', 'excludedItems', 'note'],
};

// 로그인 토큰 확인: Google이 서명한 Firebase 로그인 토큰이고, 주인 계정(OWNER_UID)인지 본다.
const PROJECT_ID = 'chanho-app';
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let jwksCache = { keys: null, at: 0 };

async function getJwk(kid) {
  if (!jwksCache.keys || Date.now() - jwksCache.at > 3600_000 || !jwksCache.keys.some(k => k.kid === kid)) {
    const r = await fetch(JWKS_URL);
    if (!r.ok) throw new Error('jwks fetch failed');
    jwksCache = { keys: (await r.json()).keys || [], at: Date.now() };
  }
  return jwksCache.keys.find(k => k.kid === kid);
}

async function verifyOwner(authHeader) {
  const m = /^Bearer (.+)$/.exec(authHeader || '');
  if (!m) return false;
  const owner = process.env.OWNER_UID;
  if (!owner) throw new Error('OWNER_UID not set');
  const [h, p, s] = m[1].split('.');
  if (!h || !p || !s) return false;
  const header = JSON.parse(Buffer.from(h, 'base64url').toString());
  const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
  if (header.alg !== 'RS256') return false;
  const jwk = await getJwk(header.kid);
  if (!jwk) return false;
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${h}.${p}`),
    crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(s, 'base64url'));
  const now = Math.floor(Date.now() / 1000);
  return ok && payload.aud === PROJECT_ID && payload.iss === `https://securetoken.google.com/${PROJECT_ID}`
    && payload.exp > now && payload.sub === owner;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST만 가능합니다' });

  try {
    if (!(await verifyOwner(req.headers.authorization))) return res.status(401).json({ error: '로그인이 필요합니다' });
  } catch (e) {
    console.error('auth check failed', e.message);
    return res.status(500).json({ error: '로그인 확인 설정이 아직 끝나지 않았습니다' });
  }

  const key = process.env.OPENAI_API_KEY;
  if (!key) return res.status(500).json({ error: 'OpenAI 키가 설정되지 않았습니다' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const urls = Array.isArray(body?.urls) ? body.urls : [];
  if (urls.length === 0 || urls.length > MAX_IMAGES || !urls.every(u => typeof u === 'string' && u.startsWith(ALLOWED_PREFIX))) {
    return res.status(400).json({ error: '견적서 이미지 주소가 올바르지 않습니다' });
  }

  try {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-5.4-mini',
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: PROMPT },
            ...urls.map(url => ({ type: 'image_url', image_url: { url, detail: 'high' } })),
          ],
        }],
        response_format: { type: 'json_schema', json_schema: { name: 'quote_amount', strict: true, schema: SCHEMA } },
      }),
    });
    const data = await r.json();
    if (!r.ok) {
      console.error('OpenAI error', r.status, data?.error?.message);
      return res.status(502).json({ error: '견적서를 읽지 못했습니다' });
    }
    const parsed = JSON.parse(data.choices?.[0]?.message?.content || '{}');
    const supplyTotal = Math.max(0, Math.round(Number(parsed.supplyTotal) || 0));
    const excludedItems = (Array.isArray(parsed.excludedItems) ? parsed.excludedItems : [])
      .map(it => ({ name: String(it?.name || ''), amount: Math.max(0, Math.round(Number(it?.amount) || 0)) }))
      .filter(it => it.amount > 0);
    const excludedTotal = excludedItems.reduce((sum, it) => sum + it.amount, 0);
    return res.status(200).json({
      supplyTotal,
      excludedItems,
      commissionBase: Math.max(0, supplyTotal - excludedTotal),
      note: parsed.note || '',
    });
  } catch (e) {
    console.error('read-quote failed', e);
    return res.status(500).json({ error: '견적서를 읽지 못했습니다' });
  }
}
