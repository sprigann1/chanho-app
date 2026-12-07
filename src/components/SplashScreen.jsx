import React, { useEffect, useState, useRef } from 'react';

export default function SplashScreen({ onRemove }) {
  const [hiding, setHiding] = useState(false);
  const called = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setHiding(true), 1500);
    return () => clearTimeout(t);
  }, []);

  const handleTransitionEnd = (e) => {
    if (e.propertyName !== 'opacity' || !hiding || called.current) return;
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
        transition: 'opacity 0.4s ease-out',
        willChange: 'opacity',
      }}
      onTransitionEnd={handleTransitionEnd}
    >
      <img
        src="/icon-512x512.png"
        alt="보운창호"
        style={{
          width: 180,
          height: 180,
          objectFit: 'contain',
          display: 'block',
          transform: 'none',
          transition: 'none',
        }}
      />
    </div>
  );
}
