/**
 * MapElement — choropleth map widget for InfographicCanvas.
 *
 * Fetches the SVG from /api/mapvideo/map/:name, injects it into the DOM,
 * then runs a D3 scaleSequential pass to fill each <path> by its data value.
 */

import { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';

const INTERPOLATORS = {
  blues:   d3.interpolateBlues,
  reds:    d3.interpolateReds,
  greens:  d3.interpolateGreens,
  oranges: d3.interpolateOranges,
  purples: d3.interpolatePurples,
  viridis: d3.interpolateViridis,
  plasma:  d3.interpolatePlasma,
  custom:  null, // uses colorRange
};

export default function MapElement({ data, w, h }) {
  const containerRef = useRef(null);
  const [svgText, setSvgText] = useState(null);
  const [error, setError]     = useState(null);

  const mapName = data.map || 'world';

  // Fetch SVG once per map name
  useEffect(() => {
    setSvgText(null);
    setError(null);
    fetch(`/api/mapvideo/map/${encodeURIComponent(mapName)}`)
      .then(r => {
        if (!r.ok) throw new Error(`Map not found: ${mapName}`);
        return r.text();
      })
      .then(setSvgText)
      .catch(e => setError(e.message));
  }, [mapName]);

  // Inject SVG into DOM
  useEffect(() => {
    if (!svgText || !containerRef.current) return;
    containerRef.current.innerHTML = svgText;
    const svgEl = containerRef.current.querySelector('svg');
    if (!svgEl) return;
    svgEl.setAttribute('width',  '100%');
    svgEl.setAttribute('height', '100%');
    svgEl.style.display = 'block';
    svgEl.style.overflow = 'visible';
  }, [svgText]);

  // Apply choropleth coloring whenever data or SVG changes
  useEffect(() => {
    if (!svgText || !containerRef.current) return;
    const svgEl = containerRef.current.querySelector('svg');
    if (!svgEl) return;

    const values   = data.values || {};
    const allVals  = Object.values(values).filter(v => typeof v === 'number' && isFinite(v));
    const nullColor = data.nullColor || '#334155';

    if (allVals.length === 0) {
      d3.select(svgEl).selectAll('path')
        .attr('fill', nullColor)
        .attr('stroke', data.strokeColor || '#1e293b')
        .attr('stroke-width', '0.5');
      return;
    }

    const extent = d3.extent(allVals);

    let colorFn;
    const palette = data.colorScale || 'blues';
    if (palette === 'custom' && data.colorRange?.length === 2) {
      colorFn = d3.scaleSequential()
        .domain(extent)
        .interpolator(d3.interpolateRgb(data.colorRange[0], data.colorRange[1]));
    } else {
      const interp = INTERPOLATORS[palette] || d3.interpolateBlues;
      colorFn = d3.scaleSequential().domain(extent).interpolator(interp);
    }

    d3.select(svgEl).selectAll('path')
      .attr('fill', function () {
        const id  = this.getAttribute('id') || this.getAttribute('data-id');
        const val = values[id];
        return val != null ? colorFn(val) : nullColor;
      })
      .attr('stroke', data.strokeColor || '#1e293b')
      .attr('stroke-width', '0.5')
      .each(function () {
        // Native tooltip
        const id  = this.getAttribute('id') || this.getAttribute('data-id');
        const val = values[id];
        let title = this.querySelector('title');
        if (!title) { title = document.createElementNS('http://www.w3.org/2000/svg', 'title'); this.appendChild(title); }
        title.textContent = val != null
          ? `${id}: ${val.toLocaleString()}${data.unit ? ' ' + data.unit : ''}`
          : id || '';
      });
  }, [svgText, data]);

  if (error) {
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center',
                    justifyContent: 'center', color: '#b91c1c', fontSize: 12,
                    background: 'rgba(248, 113, 113, 0.08)',
                    border: '1px dashed rgba(248, 113, 113, 0.4)', borderRadius: 4 }}>
        Map error: {error}
      </div>
    );
  }

  if (!svgText) {
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center',
                    justifyContent: 'center', color: '#64748b', fontSize: 12 }}>
        Loading map…
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: '100%', overflow: 'hidden', borderRadius: 4 }}
    />
  );
}
