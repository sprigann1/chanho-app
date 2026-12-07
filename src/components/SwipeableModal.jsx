import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';

export default function SwipeableModal({ onClose, children }) {
  const [visible, setVisible]     = useState(false);
  const [dragY, setDragY]         = useState(0);
  const [dragging, setDragging]   = useState(false);
  const [closing, setClosing]     = useState(false);
  const [returning, setReturning] = useState(false);

  const draggingRef     = useRef(false);
  const dragYRef        = useRef(0);
  const startYRef       = useRef(0);
  const handleRef       = useRef(null);
  const returnTimerRef  = useRef(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true));
    // Lock body scroll so page behind overlay can't scroll during drag
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      cancelAnimationFrame(id);
      document.body.style.overflow = prev;
      if (returnTimerRef.current) clearTimeout(returnTimerRef.current);
    };
  }, []);

  // Non-passive touchmove listener so we can call preventDefault,
  // which stops the browser from scrolling the page while dragging.
  useEffect(() => {
    const el = handleRef.current;
    if (!el) return;
    const handleMove = (e) => {
      if (!draggingRef.current) return;
      e.preventDefault();
      const delta = Math.max(0, e.touches[0].clientY - startYRef.current);
      dragYRef.current = delta;
      setDragY(delta);
    };
    el.addEventListener('touchmove', handleMove, { passive: false });
    return () => el.removeEventListener('touchmove', handleMove);
  }, []);

  const triggerClose = () => {
    if (closing) return;
    setClosing(true);
    setTimeout(onClose, 280);
  };

  const onTouchStart = (e) => {
    if (returnTimerRef.current) clearTimeout(returnTimerRef.current);
    startYRef.current   = e.touches[0].clientY;
    draggingRef.current = true;
    setDragging(true);
    setReturning(false);
  };

  const onTouchEnd = () => {
    draggingRef.current = false;
    setDragging(false);
    if (dragYRef.current > 80) {
      triggerClose();
    } else {
      setReturning(true);
      dragYRef.current = 0;
      setDragY(0);
      returnTimerRef.current = setTimeout(() => setReturning(false), 420);
    }
  };

  const sheetTransform = closing
    ? 'translateY(100%)'
    : visible
    ? `translateY(${dragY}px)`
    : 'translateY(100%)';

  const sheetTransition = dragging
    ? 'none'
    : closing
    ? 'transform 0.28s ease-in'
    : returning
    ? 'transform 0.42s cubic-bezier(0.34, 1.56, 0.64, 1)'
    : 'transform 0.38s cubic-bezier(0.32, 0.72, 0, 1)';

  return createPortal(
    <div
      className="modal-overlay"
      onClick={e => e.target === e.currentTarget && triggerClose()}
    >
      <div
        className="modal-sheet"
        style={{ animation: 'none', transform: sheetTransform, transition: sheetTransition }}
      >
        {/* Drag zone: full 50px top area for easy touch, wider handle bar */}
        <div
          ref={handleRef}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            height: 50,
            cursor: 'grab',
            userSelect: 'none',
            touchAction: 'none',
            flexShrink: 0,
          }}
        >
          <div style={{ width: 120, height: 5, borderRadius: 3, background: 'var(--border)' }} />
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}
