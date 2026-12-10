import React, { useEffect, useState } from 'react';

// 현재 실행 중인 번들 파일명 (배포 빌드에서만 존재, 개발 서버에서는 null)
function currentBundle() {
  const el = document.querySelector('script[type="module"][src*="/assets/"]');
  return el ? new URL(el.src, location.href).pathname : null;
}

async function latestBundle() {
  const res = await fetch(`/index.html?v=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) return null;
  const html = await res.text();
  const m = html.match(/src="(\/assets\/[^"]+\.js)"/);
  return m ? m[1] : null;
}

// 예전에 설치된 서비스워커·화면 파일 캐시 정리 (서버 데이터·localStorage는 건드리지 않음)
function cleanupLegacyServiceWorkers() {
  try {
    navigator.serviceWorker?.getRegistrations?.()
      .then(regs => regs.forEach(r => r.unregister()))
      .catch(() => {});
  } catch {}
  try {
    window.caches?.keys?.()
      .then(keys => keys.forEach(k => window.caches.delete(k)))
      .catch(() => {});
  } catch {}
}

// 앱이 다시 열릴 때 새 버전이 배포됐는지 확인하고, 있으면 업데이트 안내를 띄움.
// 입력 중인 내용이 사라지지 않도록 자동 새로고침은 하지 않고 버튼을 눌렀을 때만 새로고침.
export default function UpdateBanner() {
  const [hasUpdate, setHasUpdate] = useState(false);

  useEffect(() => {
    cleanupLegacyServiceWorkers();
    const running = currentBundle();
    if (!running) return undefined;

    let checking = false;
    const check = async () => {
      if (checking || document.visibilityState !== 'visible') return;
      checking = true;
      try {
        const latest = await latestBundle();
        if (latest && latest !== running) setHasUpdate(true);
      } catch {} finally { checking = false; }
    };

    check();
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', check);
    window.addEventListener('pageshow', check);
    const timer = setInterval(check, 5 * 60 * 1000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', check);
      window.removeEventListener('pageshow', check);
      clearInterval(timer);
    };
  }, []);

  if (!hasUpdate) return null;
  return (
    <div style={{
      position: 'fixed', left: '50%', transform: 'translateX(-50%)',
      top: 'calc(env(safe-area-inset-top, 0px) + 10px)',
      width: 'calc(100% - 32px)', maxWidth: 448, zIndex: 3000,
      background: 'var(--text-1)', color: 'var(--surface)',
      borderRadius: 14, boxShadow: 'var(--shadow-lg)',
      padding: '10px 10px 10px 16px', display: 'flex', alignItems: 'center', gap: 10,
    }}>
      <span style={{ flex: 1, fontSize: 14, fontWeight: 600 }}>새 버전이 있습니다</span>
      <button
        onClick={() => setHasUpdate(false)}
        style={{ fontSize: 13, fontWeight: 600, padding: '8px 10px', borderRadius: 8, color: 'var(--surface)', background: 'transparent', opacity: 0.7 }}
      >
        나중에
      </button>
      <button
        onClick={() => location.reload()}
        style={{ fontSize: 14, fontWeight: 700, padding: '8px 14px', borderRadius: 8, background: 'var(--primary)', color: '#fff' }}
      >
        업데이트
      </button>
    </div>
  );
}
