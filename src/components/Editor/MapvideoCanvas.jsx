/**
 * MapvideoCanvas — Interactive SVG map with overlays for .mapvideo editor.
 */

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';

const MAP_BOUNDS = {
  world:       { minLng: -187.20, minLat: -93.47, maxLng: 187.20, maxLat: 87.12 },
  philippines: { minLng: 115.76,  minLat: 3.66,   maxLng: 128.24, maxLat: 21.34 },
  asean:       { minLng: 88.90,   minLat: -15.90, maxLng: 146.10, maxLat: 30.90 },
  asia:        { minLng: 21.90,   minLat: -16.80, maxLng: 183.10, maxLat: 76.80 },
  europe:      { minLng: -26.40,  minLat: 33.24,  maxLng: 46.40,  maxLat: 72.76 },
};

const TRANSPORT_EMOJI = { airplane: '✈', car: '🚗', boat: '⛵', rocket: '🚀' };
const MARKER_EMOJI = { pin: '📍', star: '⭐', flag: '🚩', diamond: '◆' };

function latLngToPercent(lat, lng, bounds, viewBoxInfo) {
  const { minLng, maxLng, minLat, maxLat } = bounds;
  if (!viewBoxInfo) {
    return {
      x: ((lng - minLng) / (maxLng - minLng)) * 100,
      y: ((maxLat - lat) / (maxLat - minLat)) * 100,
    };
  }
  const { vbX, vbY, vbW, vbH, fullW, fullH } = viewBoxInfo;
  const svgX = ((lng - minLng) / (maxLng - minLng)) * fullW;
  const svgY = ((maxLat - lat) / (maxLat - minLat)) * fullH;
  return { x: ((svgX - vbX) / vbW) * 100, y: ((svgY - vbY) / vbH) * 100 };
}

function computeCumulativeState(scenes, upToIdx) {
  const state = { highlights: {}, labels: [], markers: [], arrows: [], zoom: null };
  for (let i = 0; i <= upToIdx && i < scenes.length; i++) {
    const s = scenes[i];
    if (s.type === 'highlight') {
      for (const r of (s.regions || [])) state.highlights[r] = s.color || '#e94560';
    }
    if (s.type === 'label' && s.position) state.labels.push(s);
    if (s.type === 'marker' && s.position) state.markers.push(s);
    if (s.type === 'arrow' && s.from && s.to) state.arrows.push(s);
    if (s.type === 'zoom' && s.target) state.zoom = s;
  }
  return state;
}

function computeZoomViewBox(zoom, bounds, fullW, fullH) {
  const scale = Math.max(0.05, Math.min(1, zoom.scale || 1));
  const { lat, lng } = zoom.target;
  const { minLng, maxLng, minLat, maxLat } = bounds;
  const cx = ((lng - minLng) / (maxLng - minLng)) * fullW;
  const cy = ((maxLat - lat) / (maxLat - minLat)) * fullH;
  const vbW = fullW * scale;
  const vbH = fullH * scale;
  const baseX = Math.max(0, Math.min(fullW - vbW, cx - vbW / 2));
  const baseY = Math.max(0, Math.min(fullH - vbH, cy - vbH / 2));
  return { baseX, baseY, vbW, vbH, fullW, fullH };
}

export default function MapvideoCanvas({ doc, activeSceneIdx, clickMode, onMapClick, onRegionIds }) {
  const [svgText, setSvgText] = useState('');
  const [panOffset, setPanOffset] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const svgWrapRef = useRef(null);
  const containerRef = useRef(null);
  const panOffsetRef = useRef(null);
  const zoomVbRef = useRef(null);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, moved: false });

  const mapName = doc.map || 'world';
  const bounds = MAP_BOUNDS[mapName] || MAP_BOUNDS.world;
  const style = doc.style || {};

  // ── Load SVG ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    setSvgText('');
    fetch(`/api/mapvideo/map/${mapName}`)
      .then(r => r.ok ? r.text() : '')
      .then(text => {
        setSvgText(text);
        const idSet = new Set();
        const re = /\bid="([^"]+)"/g; let m;
        while ((m = re.exec(text)) !== null) idSet.add(m[1]);
        onRegionIds?.([...idSet].sort());
      })
      .catch(() => setSvgText(''));
  }, [mapName, onRegionIds]);

  // Reset pan when switching to a different scene
  useEffect(() => {
    panOffsetRef.current = null;
    setPanOffset(null);
  }, [activeSceneIdx]);

  const cumState = useMemo(
    () => computeCumulativeState(doc.scenes || [], activeSceneIdx),
    [doc.scenes, activeSceneIdx],
  );

  // Keep zoom viewport dims in a ref for the drag handler
  useEffect(() => {
    if (!cumState.zoom?.target || !svgText) { zoomVbRef.current = null; return; }
    const origVb = svgText.match(/viewBox="([^"]*)"/)?.[1];
    if (!origVb) { zoomVbRef.current = null; return; }
    const [, , fullW, fullH] = origVb.split(/\s+/).map(Number);
    zoomVbRef.current = computeZoomViewBox(cumState.zoom, bounds, fullW, fullH);
  }, [cumState.zoom, svgText, bounds]);

  // ── SVG string: styles + highlights + zoom/pan viewBox ───────────────────────
  // panOffset state is in deps so this re-runs after drag ends (to sync final position)
  const styledSvg = useMemo(() => {
    if (!svgText) return '';
    const landColor = style.landColor || '#5b8a72';
    const borderColor = style.borderColor || '#8fbca7';
    // Replace existing fill/stroke attributes, or inject them if absent
    let processed = svgText
      .replace(/<path\b([^>]*)\bfill="[^"]*"/g, `<path$1fill="${landColor}"`)
      .replace(/<path\b([^>]*)\bstroke="[^"]*"/g, `<path$1stroke="${borderColor}"`);
    // For paths that had no fill/stroke (e.g. mapshaper output without -style), inject defaults
    processed = processed
      .replace(/<path\b(?=[^>]*>)(?![^>]*\bfill=)/g, `<path fill="${landColor}" stroke="${borderColor}" stroke-width="0.5" `)
      .replace(/<path\b(?=[^>]*>)(?![^>]*\bstroke=)/g, `<path stroke="${borderColor}" stroke-width="0.5" `);

    for (const [regionId, color] of Object.entries(cumState.highlights)) {
      const re = new RegExp(`(<path\\b[^>]*\\bid="${regionId}"[^>]*\\bfill=")([^"]*)(")`, 'g');
      processed = processed.replace(re, `$1${color}$3`);
    }

    if (cumState.zoom?.target) {
      const vbMatch = processed.match(/viewBox="([^"]*)"/);
      if (vbMatch) {
        const [, , origW, origH] = vbMatch[1].split(/\s+/).map(Number);
        const { baseX, baseY, vbW, vbH } = computeZoomViewBox(cumState.zoom, bounds, origW, origH);
        const po = panOffsetRef.current;
        const vbX = po !== null ? Math.max(0, Math.min(origW - vbW, po.x)) : baseX;
        const vbY = po !== null ? Math.max(0, Math.min(origH - vbH, po.y)) : baseY;
        processed = processed.replace(
          /viewBox="[^"]*"/,
          `viewBox="${vbX.toFixed(1)} ${vbY.toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}"`
        );
      }
    }
    return processed;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [svgText, style.landColor, style.borderColor, cumState.highlights, cumState.zoom, bounds, panOffset]);

  // Overlay positioning — updated after drag ends (panOffset state)
  const viewBoxInfo = useMemo(() => {
    if (!cumState.zoom?.target || !svgText) return null;
    const origVb = svgText.match(/viewBox="([^"]*)"/)?.[1];
    if (!origVb) return null;
    const [, , fullW, fullH] = origVb.split(/\s+/).map(Number);
    const { baseX, baseY, vbW, vbH } = computeZoomViewBox(cumState.zoom, bounds, fullW, fullH);
    const po = panOffsetRef.current;
    const vbX = po !== null ? Math.max(0, Math.min(fullW - vbW, po.x)) : baseX;
    const vbY = po !== null ? Math.max(0, Math.min(fullH - vbH, po.y)) : baseY;
    return { vbX, vbY, vbW, vbH, fullW, fullH };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cumState.zoom, svgText, bounds, panOffset]);

  // ── Drag-to-pan: attach document listeners from mousedown ───────────────────
  // This is the traditional, most reliable drag pattern.
  const handleMouseDown = useCallback((e) => {
    if (e.button !== 0 || clickMode) return;
    const zv = zoomVbRef.current;
    if (!zv) {
      console.log('[PAN] no zoom — pan disabled');
      return;
    }
    const svgEl = svgWrapRef.current?.querySelector('svg');
    if (!svgEl) { console.log('[PAN] no svgEl'); return; }

    console.log('[PAN] mousedown — starting drag');
    const drag = { startX: e.clientX, startY: e.clientY, moved: false };
    e.preventDefault(); // prevent text selection during drag

    const onMove = (me) => {
      const dx = me.clientX - drag.startX;
      const dy = me.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      const rect = svgEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      if (!drag.moved) { drag.moved = true; setIsDragging(true); }
      const svgDx = (dx / rect.width) * zv.vbW;
      const svgDy = (dy / rect.height) * zv.vbH;
      const cur = panOffsetRef.current ?? { x: zv.baseX, y: zv.baseY };
      const newX = Math.max(0, Math.min(zv.fullW - zv.vbW, cur.x - svgDx));
      const newY = Math.max(0, Math.min(zv.fullH - zv.vbH, cur.y - svgDy));
      panOffsetRef.current = { x: newX, y: newY };
      svgEl.setAttribute('viewBox', `${newX.toFixed(1)} ${newY.toFixed(1)} ${zv.vbW.toFixed(1)} ${zv.vbH.toFixed(1)}`);
      drag.startX = me.clientX;
      drag.startY = me.clientY;
    };

    const onUp = () => {
      console.log('[PAN] mouseup — moved:', drag.moved);
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      dragRef.current.moved = drag.moved;
      setIsDragging(false);
      if (drag.moved && panOffsetRef.current) {
        setPanOffset({ ...panOffsetRef.current });
      }
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }, [clickMode]);

  // ── Click-to-place ───────────────────────────────────────────────────────────
  const handleClick = useCallback((e) => {
    // Was this a drag? Suppress click.
    if (dragRef.current.moved) {
      dragRef.current.moved = false;
      return;
    }
    dragRef.current.moved = false;
    if (!clickMode || !svgWrapRef.current) return;

    const svgEl = svgWrapRef.current.querySelector('svg');
    if (!svgEl) return;
    const rect = svgEl.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;

    // Read the LIVE viewBox (may have been panned via direct DOM setAttribute)
    const vb = svgEl.getAttribute('viewBox');
    const origVb = svgText.match(/viewBox="([^"]*)"/)?.[1];
    if (!vb || !origVb) return;
    const [vbX, vbY, vbW] = vb.split(/\s+/).map(Number);
    const [, , fullW, fullH] = origVb.split(/\s+/).map(Number);
    const vbH = vb.split(/\s+/).map(Number)[3];
    const { minLng, maxLng, minLat, maxLat } = bounds;

    const svgX = vbX + px * vbW;
    const svgY = vbY + py * vbH;
    const lng = minLng + (svgX / fullW) * (maxLng - minLng);
    const lat = maxLat - (svgY / fullH) * (maxLat - minLat);

    // Lock the current view position so updating the zoom target doesn't jump the map
    const currentVb = svgEl.getAttribute('viewBox').split(/\s+/).map(Number);
    panOffsetRef.current = { x: currentVb[0], y: currentVb[1] };
    setPanOffset({ x: currentVb[0], y: currentVb[1] });

    onMapClick?.({ lat: +lat.toFixed(1), lng: +lng.toFixed(1) });
  }, [clickMode, bounds, onMapClick, svgText]);

  const isZoomed = !!cumState.zoom?.target;
  const cursor = clickMode ? 'crosshair' : isZoomed ? (isDragging ? 'grabbing' : 'grab') : 'default';

  return (
    <div className="mapvideo-canvas-area" style={{ background: style.bgColor || '#0f172a' }}>
      {!svgText ? (
        <div style={{ color: 'var(--color-dim)', fontSize: 12, textAlign: 'center', paddingTop: 40 }}>
          Loading map...
        </div>
      ) : (
        <div
          ref={containerRef}
          className="mapvideo-svg-container"
          style={{ cursor, userSelect: 'none' }}
          onClick={handleClick}
          onMouseDown={handleMouseDown}
        >
          <div ref={svgWrapRef} className="mapvideo-svg-wrap">
            <div dangerouslySetInnerHTML={{ __html: styledSvg }} />

            {cumState.markers.map((m, i) => {
              const pos = latLngToPercent(m.position.lat, m.position.lng, bounds, viewBoxInfo);
              const color = m.color || style.highlightColor || '#e94560';
              const icon = m.icon || 'circle';
              const emoji = MARKER_EMOJI[icon];
              return (
                <div key={`mk-${i}`} style={{ position: 'absolute', left: `${pos.x}%`, top: `${pos.y}%`, pointerEvents: 'none' }}>
                  {emoji ? (
                    <div className="mapvideo-overlay-marker-icon" style={{ color }}>{emoji}</div>
                  ) : (
                    <div className="mapvideo-overlay-marker" style={{ background: color }} />
                  )}
                  {m.label && (
                    <div className="mapvideo-overlay-marker-label">{m.label}</div>
                  )}
                </div>
              );
            })}

            {cumState.labels.map((l, i) => {
              const pos = latLngToPercent(l.position.lat, l.position.lng, bounds, viewBoxInfo);
              return (
                <div key={`lbl-${i}`} className="mapvideo-overlay-label"
                  style={{ left: `${pos.x}%`, top: `${pos.y}%`, color: l.color || style.labelColor || '#ffffff', fontSize: `${(l.fontSize || 18) * 0.6}px` }}>
                  {l.text}
                </div>
              );
            })}

            <svg className="mapvideo-overlay-svg" viewBox="0 0 100 100" preserveAspectRatio="none"
              style={{ pointerEvents: 'none' }}>
              <defs>
                {/* Smaller filled triangle arrowhead; orient="auto" aligns it to the path tangent */}
                <marker id="mv-arrowhead" markerWidth="4" markerHeight="4" refX="3.5" refY="2" orient="auto">
                  <path d="M0,0 L4,2 L0,4 Z" fill="currentColor" />
                </marker>
              </defs>
              {cumState.arrows.map((a, i) => {
                const from = latLngToPercent(a.from.lat, a.from.lng, bounds, viewBoxInfo);
                const to = latLngToPercent(a.to.lat, a.to.lng, bounds, viewBoxInfo);
                const color = a.color || style.highlightColor || '#e94560';
                const showArrow = (a.transport || 'arrow') === 'arrow';
                const dash = a.dashStyle || 'solid';
                const dashArray = dash === 'dotted' ? '0.4 1.2' : dash === 'dashed' ? '2.5 1.5' : undefined;
                if (a.curved) {
                  const mx = (from.x + to.x) / 2;
                  const my = Math.min(from.y, to.y) - 8;
                  return (
                    <path key={`arr-${i}`} d={`M${from.x},${from.y} Q${mx},${my} ${to.x},${to.y}`}
                      fill="none" stroke={color} strokeWidth="0.4"
                      strokeDasharray={dashArray}
                      markerEnd={showArrow ? 'url(#mv-arrowhead)' : undefined}
                      style={{ color }} />
                  );
                }
                return (
                  <line key={`arr-${i}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y}
                    stroke={color} strokeWidth="0.4"
                    strokeDasharray={dashArray}
                    markerEnd={showArrow ? 'url(#mv-arrowhead)' : undefined}
                    style={{ color }} />
                );
              })}
            </svg>

            {/* Transport icons on arrow paths */}
            {cumState.arrows.map((a, i) => {
              const t = a.transport || 'arrow';
              if (t === 'arrow') return null;
              const emoji = TRANSPORT_EMOJI[t];
              if (!emoji) return null;
              const from = latLngToPercent(a.from.lat, a.from.lng, bounds, viewBoxInfo);
              const to = latLngToPercent(a.to.lat, a.to.lng, bounds, viewBoxInfo);
              // Position at ~60% along the path
              const px = from.x + (to.x - from.x) * 0.6;
              const py = a.curved
                ? (from.y + to.y) / 2 * 0.6 + Math.min(from.y, to.y) * 0.4 - 3
                : from.y + (to.y - from.y) * 0.6;
              return (
                <div key={`tr-${i}`} className="mapvideo-transport-icon"
                  style={{ left: `${px}%`, top: `${py}%` }}>
                  {emoji}
                </div>
              );
            })}
          </div>

          {clickMode && (
            <div className="mapvideo-click-hint">
              Click on the map to set {clickMode} position
            </div>
          )}
        </div>
      )}
    </div>
  );
}
