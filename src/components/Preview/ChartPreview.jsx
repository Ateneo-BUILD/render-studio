/**
 * ChartPreview — custom D3-powered chart library for Render Studio
 *
 * Supported spec types:
 *   bar        — animated horizontal bar chart
 *   racingbar  — racing bar chart with play/pause controls
 *   voronoi    — animated Voronoi tessellation with moving points
 *
 * Spec DSL (JSON):
 *
 * Bar:
 *   { "type": "bar", "title": "My Chart",
 *     "data": [{ "label": "A", "value": 100, "color": "#4299e1" }, ...] }
 *
 * Racing Bar:
 *   { "type": "racingbar", "title": "Top Cities", "topN": 8, "fps": 2,
 *     "frames": [{ "year": 2020, "data": [{ "label": "Manila", "value": 1.8 }, ...] }, ...] }
 *
 * Voronoi:
 *   { "type": "voronoi", "title": "Voronoi", "points": 30, "speed": 1.0 }
 */

import { useRef, useEffect, useState, useMemo } from 'react';
import * as d3 from 'd3';

// ─── Colour helpers ───────────────────────────────────────────────────────────

const PALETTE = d3.schemeTableau10;

function pickColor(d, i, colorMap) {
  return d.color || colorMap?.[d.label] || PALETTE[i % PALETTE.length];
}

function formatValue(v) {
  if (v == null) return '';
  const abs = Math.abs(v);
  if (abs >= 1e9) return `${(v / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return String(v);
}

// ─── Bar Chart ────────────────────────────────────────────────────────────────

function BarChart({ spec }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !spec.data?.length) return;

    const sorted = [...spec.data].sort((a, b) => b.value - a.value);
    const { width } = el.getBoundingClientRect();
    const W = Math.max(300, width);
    const margin = { top: 16, right: 70, bottom: 12, left: 120 };
    const barH = 30;
    const innerH = sorted.length * (barH + 8);
    const H = innerH + margin.top + margin.bottom;

    d3.select(el).selectAll('*').remove();

    const svg = d3.select(el)
      .append('svg')
      .attr('width', W)
      .attr('height', H);

    const g = svg.append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const innerW = W - margin.left - margin.right;
    const maxVal = d3.max(sorted, d => d.value) || 1;

    const x = d3.scaleLinear().domain([0, maxVal]).range([0, innerW]);
    const y = d3.scaleBand()
      .domain(sorted.map(d => d.label))
      .range([0, innerH])
      .padding(0.22);

    // Y-axis labels
    g.selectAll('.bar-label')
      .data(sorted)
      .join('text')
      .attr('class', 'bar-label')
      .attr('x', -8)
      .attr('y', d => y(d.label) + y.bandwidth() / 2 + 4)
      .attr('text-anchor', 'end')
      .attr('fill', '#a0a0a0')
      .attr('font-size', '12px')
      .text(d => d.label);

    // Bars
    g.selectAll('.bar')
      .data(sorted)
      .join('rect')
      .attr('class', 'bar')
      .attr('y', d => y(d.label))
      .attr('x', 0)
      .attr('height', y.bandwidth())
      .attr('width', 0)
      .attr('rx', 3)
      .attr('fill', (d, i) => pickColor(d, i))
      .transition()
      .duration(700)
      .delay((d, i) => i * 55)
      .attr('width', d => x(d.value));

    // Value labels
    g.selectAll('.val-label')
      .data(sorted)
      .join('text')
      .attr('class', 'val-label')
      .attr('y', d => y(d.label) + y.bandwidth() / 2 + 4)
      .attr('x', d => x(d.value) + 6)
      .attr('fill', '#777')
      .attr('font-size', '11px')
      .attr('opacity', 0)
      .text(d => formatValue(d.value))
      .transition()
      .duration(700)
      .delay((d, i) => i * 55 + 200)
      .attr('opacity', 1);

  }, [spec]);

  return <div ref={ref} className="chart-canvas" />;
}

// ─── Racing Bar Chart ─────────────────────────────────────────────────────────

function RacingBar({ spec }) {
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [frame, setFrame]     = useState(0);

  const frames = spec.frames || [];
  const topN   = Math.min(spec.topN || 10, 15);
  const fps    = Math.max(0.5, Math.min(spec.fps || 2, 10));

  // Build a stable colour map across all labels
  const colorMap = useMemo(() => {
    const map = {};
    let i = 0;
    frames.forEach(fr => {
      fr.data.forEach(d => {
        if (!map[d.label]) map[d.label] = d.color || PALETTE[i++ % PALETTE.length];
      });
    });
    return map;
  }, [frames]);

  // Draw current frame
  useEffect(() => {
    const el = ref.current;
    if (!el || !frames.length) return;

    const currentData = frames[frame];
    if (!currentData) return;

    const sorted = [...currentData.data]
      .sort((a, b) => b.value - a.value)
      .slice(0, topN);

    const { width } = el.getBoundingClientRect();
    const W = Math.max(300, width);
    const margin = { top: 16, right: 80, bottom: 16, left: 130 };
    const barH = 32;
    const innerH = sorted.length * (barH + 6);
    const H = innerH + margin.top + margin.bottom;
    const innerW = W - margin.left - margin.right;

    const maxVal = (d3.max(sorted, d => d.value) || 1) * 1.08;
    const x = d3.scaleLinear().domain([0, maxVal]).range([0, innerW]);
    const y = d3.scaleBand()
      .domain(sorted.map(d => d.label))
      .range([0, innerH])
      .padding(0.22);

    const dur = Math.round((1000 / fps) * 0.82);
    const t = d3.transition().duration(dur).ease(d3.easeLinear);

    // Create SVG once
    let svg = d3.select(el).select('svg');
    if (svg.empty()) {
      svg = d3.select(el).append('svg');
      svg.append('g').attr('class', 'main-g');
    }
    svg.attr('width', W).attr('height', H);

    const g = svg.select('g.main-g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    // Bars
    g.selectAll('.rbar')
      .data(sorted, d => d.label)
      .join(
        enter => enter.append('rect').attr('class', 'rbar')
          .attr('y', innerH).attr('x', 0).attr('height', barH).attr('rx', 3)
          .attr('fill', d => colorMap[d.label]).attr('width', 0),
        update => update,
        exit => exit.transition(t).attr('opacity', 0).attr('y', innerH).remove()
      )
      .transition(t)
      .attr('y', d => y(d.label))
      .attr('height', y.bandwidth())
      .attr('width', d => x(d.value))
      .attr('fill', d => colorMap[d.label]);

    // Left labels
    g.selectAll('.rlabel')
      .data(sorted, d => d.label)
      .join(
        enter => enter.append('text').attr('class', 'rlabel')
          .attr('x', -8).attr('y', innerH).attr('text-anchor', 'end')
          .attr('fill', '#a0a0a0').attr('font-size', '12px').attr('opacity', 0),
        update => update,
        exit => exit.transition(t).attr('opacity', 0).remove()
      )
      .transition(t)
      .attr('y', d => y(d.label) + y.bandwidth() / 2 + 4)
      .attr('opacity', 1)
      .text(d => d.label);

    // Value labels right
    g.selectAll('.rval')
      .data(sorted, d => d.label)
      .join(
        enter => enter.append('text').attr('class', 'rval')
          .attr('x', 6).attr('y', innerH).attr('fill', '#777')
          .attr('font-size', '11px').attr('opacity', 0),
        update => update,
        exit => exit.transition(t).attr('opacity', 0).remove()
      )
      .transition(t)
      .attr('x', d => x(d.value) + 6)
      .attr('y', d => y(d.label) + y.bandwidth() / 2 + 4)
      .attr('opacity', 1)
      .text(d => formatValue(d.value));

    // Year / date label
    let yearLabel = svg.select('.year-label');
    if (yearLabel.empty()) {
      yearLabel = svg.append('text').attr('class', 'year-label')
        .attr('font-size', '30px')
        .attr('fill', 'rgba(255,255,255,0.12)')
        .attr('font-weight', '700')
        .attr('text-anchor', 'end');
    }
    yearLabel
      .attr('x', W - 12)
      .attr('y', H - 8)
      .text(currentData.year ?? currentData.date ?? `Frame ${frame + 1}`);

  }, [spec, frame, topN, fps, frames, colorMap]);

  // Auto-play interval
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setFrame(f => {
        if (f >= frames.length - 1) { setPlaying(false); return f; }
        return f + 1;
      });
    }, 1000 / fps);
    return () => clearInterval(id);
  }, [playing, frames.length, fps]);

  const atEnd = frame >= frames.length - 1;

  return (
    <div className="chart-racing-wrap">
      <div ref={ref} className="chart-canvas" />
      <div className="chart-controls">
        <button className="chart-btn" title="Rewind" onClick={() => { setFrame(0); setPlaying(false); }}>⏮</button>
        <button className="chart-btn" title="Step back" onClick={() => setFrame(f => Math.max(0, f - 1))}>⏪</button>
        <button className="chart-btn primary" title={playing ? 'Pause' : 'Play'}
          onClick={() => { if (atEnd) setFrame(0); setPlaying(p => !p); }}>
          {playing ? '⏸' : '▶'}
        </button>
        <button className="chart-btn" title="Step forward" onClick={() => setFrame(f => Math.min(frames.length - 1, f + 1))}>⏩</button>
        <span className="chart-frame-info">
          {currentFrameLabel(frames, frame)} &nbsp;·&nbsp; {frame + 1}/{frames.length}
        </span>
      </div>
    </div>
  );
}

function currentFrameLabel(frames, i) {
  const f = frames[i];
  if (!f) return '';
  return f.year ?? f.date ?? '';
}

// ─── Voronoi Chart ────────────────────────────────────────────────────────────

function VoronoiChart({ spec }) {
  const ref    = useRef(null);
  const rafRef = useRef(null);
  const ptsRef = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const W = el.offsetWidth  || 480;
    const H = el.offsetHeight || 320;
    const n = Math.min(Math.max(spec.points || 25, 3), 120);
    const speed = Math.max(0.2, Math.min(spec.speed || 1.0, 5));

    d3.select(el).selectAll('*').remove();

    const svg = d3.select(el)
      .append('svg')
      .attr('width', W)
      .attr('height', H);

    const cellLayer = svg.append('g');
    const dotLayer  = svg.append('g');

    // Initialise points + velocities
    ptsRef.current = Array.from({ length: n }, (_, i) => ({
      x: Math.random() * W,
      y: Math.random() * H,
      vx: (Math.random() - 0.5) * 2.4 * speed,
      vy: (Math.random() - 0.5) * 2.4 * speed,
      color: PALETTE[i % PALETTE.length],
    }));

    const tick = () => {
      const pts = ptsRef.current;

      pts.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x <= 0 || p.x >= W) { p.vx *= -1; p.x = Math.max(0, Math.min(W, p.x)); }
        if (p.y <= 0 || p.y >= H) { p.vy *= -1; p.y = Math.max(0, Math.min(H, p.y)); }
      });

      const delaunay = d3.Delaunay.from(pts.map(p => [p.x, p.y]));
      const voronoi  = delaunay.voronoi([0, 0, W, H]);

      cellLayer.selectAll('path')
        .data(pts)
        .join('path')
        .attr('d', (d, i) => voronoi.renderCell(i))
        .attr('fill', d => d.color)
        .attr('fill-opacity', 0.28)
        .attr('stroke', '#1a1a1a')
        .attr('stroke-width', 1.5);

      dotLayer.selectAll('circle')
        .data(pts)
        .join('circle')
        .attr('cx', d => d.x)
        .attr('cy', d => d.y)
        .attr('r', 3.5)
        .attr('fill', d => d.color)
        .attr('fill-opacity', 0.85);

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [spec]);

  return <div ref={ref} className="chart-canvas chart-voronoi" />;
}

// ─── Public component ─────────────────────────────────────────────────────────

export default function ChartPreview({ content }) {
  const spec = useMemo(() => {
    try { return JSON.parse(content || '{}'); }
    catch { return null; }
  }, [content]);

  if (!spec) {
    return (
      <div className="chart-error">
        <strong>JSON parse error</strong>
        <p>Fix the syntax in your <code>.chart</code> file to see a preview.</p>
      </div>
    );
  }

  if (!spec.type) {
    return (
      <div className="chart-hint">
        <p>Add a <code>"type"</code> field to your chart spec:</p>
        <pre>{`"type": "bar"        — animated bar chart
"type": "racingbar"  — racing bar with play/pause
"type": "voronoi"    — animated Voronoi tessellation`}</pre>
      </div>
    );
  }

  return (
    <div className="chart-preview-wrap">
      {spec.title && <div className="chart-title">{spec.title}</div>}

      {spec.type === 'bar'       && <BarChart    spec={spec} />}
      {spec.type === 'racingbar' && <RacingBar   spec={spec} />}
      {spec.type === 'voronoi'   && <VoronoiChart spec={spec} />}

      {!['bar', 'racingbar', 'voronoi'].includes(spec.type) && (
        <div className="chart-error">
          Unknown type: <code>{spec.type}</code>.<br />
          Supported: <code>bar</code>, <code>racingbar</code>, <code>voronoi</code>.
        </div>
      )}
    </div>
  );
}
