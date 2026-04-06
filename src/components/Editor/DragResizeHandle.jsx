/**
 * DragResizeHandle — drag-to-move + 8-point resize overlay for infographic elements.
 *
 * Wraps a positioned element and intercepts pointer events to produce
 * onMove(dx, dy) and onResize(anchor, dw, dh) callbacks in logical canvas pixels.
 */

import { useRef, useCallback } from 'react';

const HANDLES = ['nw','n','ne','e','se','s','sw','w'];

const CURSOR = {
  nw: 'nw-resize', n: 'n-resize', ne: 'ne-resize',
  e:  'e-resize',  se: 'se-resize', s: 's-resize',
  sw: 'sw-resize', w: 'w-resize',
};

export default function DragResizeHandle({ x, y, w, h, scale, onMove, onMoveEnd, onResize, onDelete }) {
  const dragRef      = useRef(null);
  const onMoveRef    = useRef(onMove);
  const onMoveEndRef = useRef(onMoveEnd);
  const onResizeRef  = useRef(onResize);
  onMoveRef.current    = onMove;
  onMoveEndRef.current = onMoveEnd;
  onResizeRef.current  = onResize;

  const startDrag = useCallback((e, type) => {
    e.stopPropagation();
    e.preventDefault();
    dragRef.current = { type, startX: e.clientX, startY: e.clientY };

    const onMove_ = (me) => {
      const { type, startX, startY } = dragRef.current;
      const dx = (me.clientX - startX) / scale;
      const dy = (me.clientY - startY) / scale;
      if (type === 'move') {
        onMoveRef.current(dx, dy);
      } else {
        onResizeRef.current(type, dx, dy);
      }
      dragRef.current.startX = me.clientX;
      dragRef.current.startY = me.clientY;
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove_);
      window.removeEventListener('pointerup',   onUp);
      onMoveEndRef.current?.();
    };

    window.addEventListener('pointermove', onMove_);
    window.addEventListener('pointerup',   onUp);
  }, [scale]);

  const S = 7; // handle size px

  const handlePos = (anchor) => {
    const cx = { nw: 0, n: w/2, ne: w, e: w,  se: w,  s: w/2, sw: 0,   w: 0   }[anchor];
    const cy = { nw: 0, n: 0,   ne: 0, e: h/2, se: h,  s: h,   sw: h,   w: h/2 }[anchor];
    return { left: cx - S/2, top: cy - S/2 };
  };

  return (
    <div
      style={{
        position: 'absolute', left: x, top: y, width: w, height: h,
        boxSizing: 'border-box',
        outline: '1.5px solid #06b6d4',
        cursor: 'move',
        pointerEvents: 'all',
        zIndex: 10,
      }}
      onPointerDown={e => startDrag(e, 'move')}
    >
      {/* Resize handles */}
      {HANDLES.map(anchor => {
        const pos = handlePos(anchor);
        return (
          <div
            key={anchor}
            onPointerDown={e => startDrag(e, anchor)}
            style={{
              position: 'absolute',
              left:   pos.left,
              top:    pos.top,
              width:  S,
              height: S,
              background: '#ffffff',
              border: '1.5px solid #06b6d4',
              borderRadius: 1,
              cursor: CURSOR[anchor],
              pointerEvents: 'all',
              boxSizing: 'border-box',
            }}
          />
        );
      })}

      {/* Delete button */}
      <div
        onPointerDown={e => { e.stopPropagation(); onDelete(); }}
        style={{
          position: 'absolute',
          top: -20, right: 0,
          background: '#f87171',
          color: '#ffffff',
          fontSize: 10,
          fontWeight: 700,
          fontFamily: '"DM Sans", system-ui, sans-serif',
          padding: '1px 5px',
          borderRadius: 3,
          cursor: 'pointer',
          userSelect: 'none',
          lineHeight: '16px',
        }}
      >
        ✕
      </div>
    </div>
  );
}
