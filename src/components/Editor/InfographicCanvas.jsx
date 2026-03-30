/**
 * InfographicCanvas — scaled positional canvas.
 *
 * Renders elements as absolutely-positioned divs inside a scale-transformed
 * container. The logical canvas is doc.width × doc.height; it is scaled to fit
 * the available viewport width.
 */

import { useRef, useState, useEffect, useCallback } from 'react';
import DragResizeHandle from './DragResizeHandle.jsx';
import MapElement       from './elements/MapElement.jsx';
import ChartElement     from './elements/ChartElement.jsx';
import TextElement      from './elements/TextElement.jsx';
import LegendElement    from './elements/LegendElement.jsx';

function ElementWidget({ el, scale, selected, onSelect, onMove, onResize, onDelete }) {
  const content = (() => {
    switch (el.type) {
      case 'map':    return <MapElement    data={el.data} w={el.w} h={el.h} />;
      case 'chart':  return <ChartElement  data={el.data} w={el.w} h={el.h} />;
      case 'text':   return <TextElement   data={el.data} />;
      case 'legend': return <LegendElement data={el.data} />;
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
          onResize={(anchor, dx, dy) => onResize(el.id, anchor, dx, dy)}
          onDelete={() => onDelete(el.id)}
        />
      )}
    </>
  );
}

export default function InfographicCanvas({ doc, selectedId, onSelect, onUpdateElement, onDeleteElement, canvasRef }) {
  const wrapRef     = useRef(null);
  const [scale, setScale] = useState(1);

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

  const handleMove = useCallback((id, dx, dy) => {
    const el = doc.elements.find(e => e.id === id);
    if (!el) return;
    onUpdateElement(id, {
      x: Math.round(Math.max(0, el.x + dx)),
      y: Math.round(Math.max(0, el.y + dy)),
    });
  }, [doc.elements, onUpdateElement]);

  const handleResize = useCallback((id, anchor, dx, dy) => {
    const el = doc.elements.find(e => e.id === id);
    if (!el) return;
    const MIN = 40;
    let { x, y, w, h } = el;

    if (anchor.includes('e')) { w = Math.max(MIN, w + dx); }
    if (anchor.includes('s')) { h = Math.max(MIN, h + dy); }
    if (anchor.includes('w')) { const nw = Math.max(MIN, w - dx); x += (w - nw); w = nw; }
    if (anchor.includes('n')) { const nh = Math.max(MIN, h - dy); y += (h - nh); h = nh; }

    onUpdateElement(id, { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
  }, [doc.elements, onUpdateElement]);

  return (
    <div
      ref={wrapRef}
      className="infographic-canvas-wrap"
      onPointerDown={() => onSelect(null)}
    >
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
            onResize={handleResize}
            onDelete={onDeleteElement}
          />
        ))}
      </div>
    </div>
  );
}
