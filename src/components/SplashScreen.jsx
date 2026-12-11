import React, { useEffect, useState, useRef } from 'react';

export default function SplashScreen({ onRemove }) {
  const [hiding, setHiding] = useState(false);
  const called = useRef(false);

  const [loaded, setLoaded] = useState(false);

  // 로고가 화면에 뜬 뒤부터 2.2초 보여줌 (로고가 늦게 오면 최대 4초 뒤엔 닫음)
  useEffect(() => {
    const t = setTimeout(() => setHiding(true), loaded ? 2200 : 4000);
    return () => clearTimeout(t);
  }, [loaded]);

  const handleTransitionEnd = (e) => {
    if (e.target !== e.currentTarget || e.propertyName !== 'opacity' || !hiding || called.current) return;
    called.current = true;
    onRemove();
  };

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: '#ffffff',
        display: 'flex',
        alignItems: 'center', justifyContent: 'center',
        opacity: hiding ? 0 : 1,
        transition: 'opacity 0.5s ease-out',
        willChange: 'opacity',
      }}
      onTransitionEnd={handleTransitionEnd}
    >
      {/* 안드로이드가 먼저 띄우는 시작 화면(원형 아이콘)과 같은 모양·크기로 맞춰
          원형 → 사각으로 바뀌어 보이지 않게 함 */}
      <div style={{ width: 160, height: 160, borderRadius: '50%', overflow: 'hidden', position: 'relative' }}>
        <img
          src="/icon-512x512.png?v=5"
          onLoad={() => setLoaded(true)}
          alt="보운창호"
          style={{ position: 'absolute', width: 240, height: 240, left: -40, top: -40, display: 'block' }}
        />
      </div>
    </div>
  );
}
