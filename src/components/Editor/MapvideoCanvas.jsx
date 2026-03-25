/**
 * MapvideoCanvas — Interactive SVG map with overlays for .mapvideo editor.
 *
 * Loads the SVG map, applies styling, shows cumulative state (highlights,
 * labels, markers, arrows), and supports click-to-place.
 */

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';

// ── Map bounds (equirectangular projection) ──────────────────────────────────
const MAP_BOUNDS = {
  world:       { minLng: -180, minLat: -90,  maxLng: 180, maxLat: 90 },
  philippines: { minLng: 116,  minLat: 4,    maxLng: 128, maxLat: 21 },
  asean:       { minLng: 90,   minLat: -15,  maxLng: 145, maxLat: 30 },
  asia:        { minLng: 25,   minLat: -15,  maxLng: 180, maxLat: 75 },
  europe:      { minLng: -25,  minLat: 34,   maxLng: 45,  maxLat: 72 },
};

function latLngToPercent(lat, lng, bounds) {
  const { minLng, maxLng, minLat, maxLat } = bounds;
  const x = ((lng - minLng) / (maxLng - minLng)) * 100;
  const y = ((maxLat - lat) / (maxLat - minLat)) * 100;
  return { x, y };
}

// ── Compute cumulative state up to a scene index ─────────────────────────────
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

export default function MapvideoCanvas({ doc, activeSceneIdx, clickMode, onMapClick, onRegionIds }) {
  const [svgText, setSvgText] = useState('');
  const svgWrapRef = useRef(null);
  const mapName = doc.map || 'world';
  const bounds = MAP_BOUNDS[mapName] || MAP_BOUNDS.world;
  const style = doc.style || {};

  // ── Load SVG ────────────────────────────────────────────────────────────────
  useEffect(() => {
    setSvgText('');
    fetch(`/api/mapvideo/map/${mapName}`)
      .then(r => r.ok ? r.text() : '')
      .then(text => {
        setSvgText(text);
        // Extract unique region IDs from paths
        const idSet = new Set();
        const re = /\bid="([^"]+)"/g;
        let m;
        while ((m = re.exec(text)) !== null) idSet.add(m[1]);
        onRegionIds?.([...idSet].sort());
      })
      .catch(() => setSvgText(''));
  }, [mapName, onRegionIds]);

  // ── Process SVG: apply styles + highlights ──────────────────────────────────
  const cumState = useMemo(
    () => computeCumulativeState(doc.scenes || [], activeSceneIdx),
    [doc.scenes, activeSceneIdx],
  );

  const styledSvg = useMemo(() => {
    if (!svgText) return '';
    const landColor = style.landColor || '#5b8a72';
    const borderColor = style.borderColor || '#8fbca7';

    let processed = svgText;
    processed = processed.replace(/<path\b([^>]*)\bfill="[^"]*"/g, `<path$1fill="${landColor}"`);
    processed = processed.replace(/<path\b([^>]*)\bstroke="[^"]*"/g, `<path$1stroke="${borderColor}"`);

    // Apply highlight overrides (global flag to handle duplicate IDs)
    for (const [regionId, color] of Object.entries(cumState.highlights)) {
      const re = new RegExp(`(<path\\b[^>]*\\bid="${regionId}"[^>]*\\bfill=")([^"]*)(")`, 'g');
      processed = processed.replace(re, `$1${color}$3`);
    }

    // Apply zoom by adjusting viewBox
    if (cumState.zoom && cumState.zoom.target) {
      const vbMatch = processed.match(/viewBox="([^"]*)"/);
      if (vbMatch) {
        const [, vb] = vbMatch;
        const [, , origW, origH] = vb.split(/\s+/).map(Number);
        const scale = Math.max(0.05, Math.min(1, cumState.zoom.scale || 1));
        const { lat, lng } = cumState.zoom.target;
        // Convert lat/lng to SVG coordinates
        const { minLng, maxLng, minLat, maxLat } = bounds;
        const cx = ((lng - minLng) / (maxLng - minLng)) * origW;
        const cy = ((maxLat - lat) / (maxLat - minLat)) * origH;
        const newW = origW * scale;
        const newH = origH * scale;
        const newX = Math.max(0, Math.min(origW - newW, cx - newW / 2));
        const newY = Math.max(0, Math.min(origH - newH, cy - newH / 2));
        processed = processed.replace(
          /viewBox="[^"]*"/,
          `viewBox="${newX.toFixed(1)} ${newY.toFixed(1)} ${newW.toFixed(1)} ${newH.toFixed(1)}"`
        );
      }
    }

    return processed;
  }, [svgText, style.landColor, style.borderColor, cumState.highlights, cumState.zoom, bounds]);

  // ── Click handler — uses the actual SVG element for accurate coordinates ───
  const handleClick = useCallback((e) => {
    if (!clickMode || !svgWrapRef.current) return;
    // Find the actual SVG element inside the wrapper
    const svgEl = svgWrapRef.current.querySelector('svg');
    if (!svgEl) return;
    const rect = svgEl.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const { minLng, maxLng, minLat, maxLat } = bounds;
    const lng = minLng + px * (maxLng - minLng);
    const lat = maxLat - py * (maxLat - minLat);
    onMapClick?.({ lat: +lat.toFixed(1), lng: +lng.toFixed(1) });
  }, [clickMode, bounds, onMapClick]);

  return (
    <div
      className="mapvideo-canvas-area"
      style={{ background: style.bgColor || '#0f172a' }}
    >
      {!svgText ? (
        <div style={{ color: 'var(--color-dim)', fontSize: 12, textAlign: 'center', paddingTop: 40 }}>
          Loading map...
        </div>
      ) : (
        <div
          className="mapvideo-svg-container"
          style={{ cursor: clickMode ? 'crosshair' : 'default' }}
          onClick={handleClick}
        >
          {/* SVG map + overlays wrapper — overlays positioned relative to this */}
          <div ref={svgWrapRef} className="mapvideo-svg-wrap">
            <div dangerouslySetInnerHTML={{ __html: styledSvg }} />

            {/* Overlay: markers */}
            {cumState.markers.map((m, i) => {
              const pos = latLngToPercent(m.position.lat, m.position.lng, bounds);
              return (
                <div
                  key={`mk-${i}`}
                  className="mapvideo-overlay-marker"
                  style={{ left: `${pos.x}%`, top: `${pos.y}%`, background: m.color || style.highlightColor || '#e94560' }}
                />
              );
            })}

            {/* Overlay: labels */}
            {cumState.labels.map((l, i) => {
              const pos = latLngToPercent(l.position.lat, l.position.lng, bounds);
              return (
                <div
                  key={`lbl-${i}`}
                  className="mapvideo-overlay-label"
                  style={{ left: `${pos.x}%`, top: `${pos.y}%`, color: l.color || style.labelColor || '#ffffff' }}
                >
                  {l.text}
                </div>
              );
            })}

            {/* Overlay: arrows */}
            <svg className="mapvideo-overlay-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
              <defs>
                <marker id="mv-arrowhead" markerWidth="6" markerHeight="4" refX="5" refY="2" orient="auto">
                  <path d="M0,0 L6,2 L0,4" fill="currentColor" />
                </marker>
              </defs>
              {cumState.arrows.map((a, i) => {
                const from = latLngToPercent(a.from.lat, a.from.lng, bounds);
                const to = latLngToPercent(a.to.lat, a.to.lng, bounds);
                const color = a.color || style.highlightColor || '#e94560';
                if (a.curved) {
                  const mx = (from.x + to.x) / 2;
                  const my = Math.min(from.y, to.y) - 8;
                  return (
                    <path
                      key={`arr-${i}`}
                      d={`M${from.x},${from.y} Q${mx},${my} ${to.x},${to.y}`}
                      fill="none" stroke={color} strokeWidth="0.4"
                      markerEnd="url(#mv-arrowhead)" style={{ color }}
                    />
                  );
                }
                return (
                  <line
                    key={`arr-${i}`}
                    x1={from.x} y1={from.y} x2={to.x} y2={to.y}
                    stroke={color} strokeWidth="0.4"
                    markerEnd="url(#mv-arrowhead)" style={{ color }}
                  />
                );
              })}
            </svg>
          </div>

          {/* Click mode hint */}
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
