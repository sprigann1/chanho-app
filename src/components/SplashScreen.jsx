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
      <img
        src="/splash-logo.png?v=3"
        onLoad={() => setLoaded(true)}
        alt="보운창호"
        style={{
          width: 148,
          height: 148,
          objectFit: 'contain',
          display: 'block',
          filter: 'drop-shadow(0 12px 24px rgba(15, 94, 78, 0.22))',
          opacity: loaded ? 1 : 0,
          transform: loaded ? 'scale(1)' : 'scale(0.94)',
          transition: 'opacity 0.35s ease-out, transform 0.35s ease-out',
        }}
      />
    </div>
  );
}
