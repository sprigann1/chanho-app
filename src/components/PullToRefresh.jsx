import React, { useEffect, useRef, useState } from 'react';

const THRESHOLD = 80;  // px of raw drag before triggering refresh
const MAX_PULL  = 60;  // max indicator height in px

export default function PullToRefresh({ onRefresh, children }) {
  const scrollRef    = useRef(null);
  const startY       = useRef(null);
  const pullDist     = useRef(0);
  const refreshingRef = useRef(false);
  const [pullY, setPullY]         = useState(0);   // indicator height
  const [refreshing, setRefreshing] = useState(false);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const onStart = (e) => {
      if (el.scrollTop > 0 || refreshingRef.current) return;
      startY.current  = e.touches[0].clientY;
      pullDist.current = 0;
    };

    const onMove = (e) => {
      if (startY.current === null || refreshingRef.current) return;
      if (el.scrollTop > 0) { startY.current = null; return; }

      const dy = e.touches[0].clientY - startY.current;
      if (dy <= 0) { startY.current = null; return; }

      // Prevent native scroll so pull indicator can show
      e.preventDefault();
      pullDist.current = dy;
      setPullY(Math.min(dy * 0.55, MAX_PULL));
    };

    const onEnd = () => {
      if (startY.current === null) return;
      const dist = pullDist.current;
      startY.current   = null;
      pullDist.current = 0;

      if (dist >= THRESHOLD && !refreshingRef.current) {
        refreshingRef.current = true;
        setRefreshing(true);
        setPullY(MAX_PULL);
        Promise.resolve(onRefreshRef.current()).finally(() => {
          refreshingRef.current = false;
          setRefreshing(false);
          setPullY(0);
        });
      } else {
        setPullY(0);
      }
    };

    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove',  onMove,  { passive: false });
    el.addEventListener('touchend',   onEnd,   { passive: true });
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove',  onMove);
      el.removeEventListener('touchend',   onEnd);
    };
  }, []);

  return (
    <div ref={scrollRef} className="page">
      {/* Pull indicator */}
      {(pullY > 0 || refreshing) && (
        <div
          style={{
            height: pullY,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            transition: refreshing ? 'none' : 'height 0.15s ease-out',
          }}
        >
          <div
            className="spinner"
            style={{
              opacity: refreshing ? 1 : pullY / MAX_PULL,
              transform: `scale(${refreshing ? 1 : 0.7 + 0.3 * (pullY / MAX_PULL)})`,
              transition: refreshing ? 'none' : 'opacity 0.1s, transform 0.1s',
            }}
          />
        </div>
      )}
      {children}
    </div>
  );
}
