/**
 * InfographicCanvas — scaled positional canvas.
 *
 * Renders elements as absolutely-positioned divs inside a scale-transformed
 * container. The logical canvas is doc.width × doc.height; it is scaled to fit
 * the available viewport width.
 *
 * Snapping:
 *  - Grid snap  (G to toggle, default 10px): rounds x/y/w/h to grid
 *  - Smart guides (always on): snaps to edges + centers of sibling elements
 *    and shows guide lines while dragging
 */

import { useRef, useState, useEffect, useCallback } from 'react';
import DragResizeHandle from './DragResizeHandle.jsx';
import MapElement       from './elements/MapElement.jsx';
import ChartElement     from './elements/ChartElement.jsx';
import TextElement      from './elements/TextElement.jsx';
import LegendElement    from './elements/LegendElement.jsx';
import ImageElement     from './elements/ImageElement.jsx';

// ── Snap helpers ──────────────────────────────────────────────────────────────

const GRID = 10;
const SMART_THRESH = 6; // logical px within which smart snap activates

/** Snap a value to the nearest grid multiple. */
function snapGrid(v, grid) {
  return Math.round(v / grid) * grid;
}

/**
 * Given a moving element rect {x,y,w,h} and all sibling rects,
 * return { x, y, guides: [{axis,pos}] } with smart-snapped position and
 * guide lines to draw.
 *
 * Checks left/right/top/bottom edges and horizontal/vertical centers.
 */
function snapSmart(rect, siblings, thresh) {
  const { x, y, w, h } = rect;

  // Candidate snap lines for each axis
  const myX = [x, x + w / 2, x + w];       // left, centerX, right
  const myY = [y, y + h / 2, y + h];       // top,  centerY, bottom

  let bestDX = thresh + 1, bestDY = thresh + 1;
  let snapDX = 0, snapDY = 0;
  const guides = [];

  for (const s of siblings) {
    const sX = [s.x, s.x + s.w / 2, s.x + s.w];
    const sY = [s.y, s.y + s.h / 2, s.y + s.h];

    // X axis
    for (let mi = 0; mi < 3; mi++) {
      for (let si = 0; si < 3; si++) {
        const d = sX[si] - myX[mi];
        if (Math.abs(d) < Math.abs(bestDX)) {
          bestDX = d;
          snapDX = d;
        }
      }
    }

    // Y axis
    for (let mi = 0; mi < 3; mi++) {
      for (let si = 0; si < 3; si++) {
        const d = sY[si] - myY[mi];
        if (Math.abs(d) < Math.abs(bestDY)) {
          bestDY = d;
          snapDY = d;
        }
      }
    }
  }

  const finalDX = Math.abs(bestDX) <= thresh ? snapDX : 0;
  const finalDY = Math.abs(bestDY) <= thresh ? snapDY : 0;
  const nx = x + finalDX;
  const ny = y + finalDY;

  // Collect guide lines for snapped axes
  if (Math.abs(bestDX) <= thresh) {
    const snappedX = [nx, nx + w / 2, nx + w];
    for (const s of siblings) {
      const sX = [s.x, s.x + s.w / 2, s.x + s.w];
      for (const sv of sX) {
        for (const mv of snappedX) {
          if (Math.abs(sv - mv) < 0.5) {
            guides.push({ axis: 'v', pos: sv });
          }
        }
      }
    }
  }
  if (Math.abs(bestDY) <= thresh) {
    const snappedY = [ny, ny + h / 2, ny + h];
    for (const s of siblings) {
      const sY = [s.y, s.y + s.h / 2, s.y + s.h];
      for (const sv of sY) {
        for (const mv of snappedY) {
          if (Math.abs(sv - mv) < 0.5) {
            guides.push({ axis: 'h', pos: sv });
          }
        }
      }
    }
  }

  return { x: nx, y: ny, guides };
}

function ElementWidget({ el, scale, selected, onSelect, onMove, onMoveEnd, onResize, onDelete }) {
  const content = (() => {
    switch (el.type) {
      case 'map':    return <MapElement    data={el.data} w={el.w} h={el.h} />;
      case 'chart':  return <ChartElement  data={el.data} w={el.w} h={el.h} />;
      case 'text':   return <TextElement   data={el.data} />;
      case 'legend': return <LegendElement data={el.data} />;
      case 'image':  return <ImageElement  data={el.data} w={el.w} h={el.h} />;
      default:       return <div style={{ color: '#ef4444', fontSize: 11 }}>Unknown: {el.type}</div>;
    }
  })();

  return (
    <>
      {/* Element div */}
      <div
        style={{
          position: 'absolute',
          left: el.x, top: el.y,
          width: el.w, height: el.h,
          boxSizing: 'border-box',
          cursor: selected ? 'move' : 'pointer',
          outline: selected ? 'none' : '1px dashed transparent',
          userSelect: 'none',
        }}
        onPointerDown={e => { e.stopPropagation(); onSelect(el.id); }}
      >
        {content}
      </div>

      {/* Resize/move overlay when selected */}
      {selected && (
        <DragResizeHandle
          x={el.x} y={el.y} w={el.w} h={el.h}
          scale={scale}
          onMove={(dx, dy) => onMove(el.id, dx, dy)}
          onMoveEnd={onMoveEnd}
          onResize={(anchor, dx, dy) => onResize(el.id, anchor, dx, dy)}
          onDelete={() => onDelete(el.id)}
        />
      )}

    </>
  );
}

export default function InfographicCanvas({ doc, selectedId, onSelect, onUpdateElement, onDeleteElement, canvasRef, readOnly = false }) {
  const wrapRef        = useRef(null);
  const [scale, setScale]   = useState(1);
  const [gridOn, setGridOn] = useState(true);
  const [guides, setGuides] = useState([]); // [{axis:'v'|'h', pos}]

  // Compute scale to fit width
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const compute = () => {
      const { width } = el.getBoundingClientRect();
      setScale(Math.min(width / doc.width, 1));
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [doc.width]);

  // G key toggles grid snap (disabled in readOnly mode)
  useEffect(() => {
    if (readOnly) return;
    const handler = (e) => {
      if (e.key === 'g' || e.key === 'G') {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
        setGridOn(v => !v);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [readOnly]);

  const handleMove = useCallback((id, dx, dy) => {
    const el = doc.elements.find(e => e.id === id);
    if (!el) return;

    let nx = Math.max(0, el.x + dx);
    let ny = Math.max(0, el.y + dy);

    // Smart guides — snap to siblings
    const siblings = doc.elements.filter(e => e.id !== id);
    const { x: sx, y: sy, guides: newGuides } = snapSmart(
      { x: nx, y: ny, w: el.w, h: el.h }, siblings, SMART_THRESH
    );
    nx = sx; ny = sy;
    setGuides(newGuides);

    // Grid snap (applied after smart so smart takes precedence)
    if (gridOn && newGuides.length === 0) {
      nx = snapGrid(nx, GRID);
      ny = snapGrid(ny, GRID);
    }

    onUpdateElement(id, { x: Math.round(Math.max(0, nx)), y: Math.round(Math.max(0, ny)) });
  }, [doc.elements, onUpdateElement, gridOn]);

  const handleMoveEnd = useCallback(() => setGuides([]), []);

  const handleResize = useCallback((id, anchor, dx, dy) => {
    const el = doc.elements.find(e => e.id === id);
    if (!el) return;
    const MIN = 40;
    let { x, y, w, h } = el;

    if (anchor.includes('e')) { w = Math.max(MIN, w + dx); }
    if (anchor.includes('s')) { h = Math.max(MIN, h + dy); }
    if (anchor.includes('w')) { const nw = Math.max(MIN, w - dx); x += (w - nw); w = nw; }
    if (anchor.includes('n')) { const nh = Math.max(MIN, h - dy); y += (h - nh); h = nh; }

    if (gridOn) {
      x = snapGrid(x, GRID); y = snapGrid(y, GRID);
      w = snapGrid(w, GRID); h = snapGrid(h, GRID);
      w = Math.max(MIN, w);  h = Math.max(MIN, h);
    }

    onUpdateElement(id, { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
  }, [doc.elements, onUpdateElement, gridOn]);

  return (
    <div
      ref={wrapRef}
      className={`infographic-canvas-wrap${readOnly ? ' read-only' : ''}`}
      onPointerDown={readOnly ? undefined : () => onSelect(null)}
      style={readOnly ? { padding: 0, overflow: 'hidden', background: 'transparent' } : undefined}
    >
      {/* Grid / snap indicator — hidden in readOnly */}
      {!readOnly && (
        <div className="ig-snap-badge" title="Press G to toggle grid snap">
          <span className={`ig-snap-dot${gridOn ? ' on' : ''}`} />
          Grid {gridOn ? 'on' : 'off'} (G)
        </div>
      )}

      {/* Actual canvas at logical size, scaled to fit */}
      <div
        ref={canvasRef}
        className="infographic-canvas"
        onPointerDown={e => e.stopPropagation()}
        style={{
          width:  doc.width,
          height: doc.height,
          background: doc.background || '#0f172a',
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          position: 'relative',
          flexShrink: 0,
        }}
      >
        {doc.elements.map(el => (
          <ElementWidget
            key={el.id}
            el={el}
            scale={scale}
            selected={selectedId === el.id}
            onSelect={onSelect}
            onMove={handleMove}
            onMoveEnd={handleMoveEnd}
            onResize={handleResize}
            onDelete={onDeleteElement}
          />
        ))}

        {/* Smart guide lines */}
        {guides.map((g, i) => (
          g.axis === 'v'
            ? <div key={i} className="ig-guide ig-guide-v" style={{ left: g.pos }} />
            : <div key={i} className="ig-guide ig-guide-h" style={{ top:  g.pos }} />
        ))}
      </div>
    </div>
  );
}
