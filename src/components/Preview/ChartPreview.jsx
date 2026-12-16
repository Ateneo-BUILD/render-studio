/**
 * ChartPreview — custom D3-powered chart library for Render Studio
 *
 * Supported spec types:
 *   bar        — animated horizontal bar chart
 *   racingbar  — racing bar chart with play/pause controls
 *   voronoi    — animated Voronoi tessellation with moving points
 *   heatmap    — colour-coded matrix grid
 *   gauge      — radial gauge / KPI dial
 *   funnel     — funnel / conversion chart
 *
 * Interactive simulation types (templates/starters):
 *   queuing       — M/M/c queue discrete-event simulation
 *   montecarlo-pi — Monte Carlo estimation of π
 *   burnrate      — Startup cash burn & runway
 *   sir           — SIR epidemic compartment model
 *   bubble     — bubble (scatter with size) chart
 *   sankey     — flow / Sankey diagram
 *   choropleth — map with region colours
 *   line       — multi-series line / time series
 *   pie        — pie or donut chart
 *   stackedbar — grouped or stacked bar chart
 *   radar      — spider / radar polygon chart
 *   treemap    — nested rectangle hierarchy
 *   kpi        — big number with trend indicator
 *   pictorial  — isotype / pictogram bar chart with stacked icons
 *
 * Spec DSL (JSON):
 *
 * Bar:
 *   { "type": "bar", "title": "...", "data": [{ "label": "A", "value": 100 }] }
 * Heatmap:
 *   { "type": "heatmap", "title": "...", "rows": ["Mon","Tue"], "cols": ["9am","10am"],
 *     "data": [[1,2],[3,4]], "colorRange": ["#f0f9ff","#1e40af"] }
 * Gauge:
 *   { "type": "gauge", "title": "...", "value": 72, "min": 0, "max": 100, "unit": "%",
 *     "zones": [{ "from": 0, "to": 50, "color": "#ef4444" }, ...] }
 * Funnel:
 *   { "type": "funnel", "title": "...", "data": [{ "label": "Visits", "value": 10000 }] }
 * Bubble:
 *   { "type": "bubble", "title": "...", "xLabel": "X", "yLabel": "Y",
 *     "data": [{ "label": "A", "x": 10, "y": 20, "size": 5 }] }
 * Sankey:
 *   { "type": "sankey", "title": "...",
 *     "nodes": ["A","B","C"], "links": [{ "source": 0, "target": 2, "value": 10 }] }
 * Choropleth:
 *   { "type": "choropleth", "title": "...", "map": "world",
 *     "data": { "US": 100, "CN": 80 }, "colorRange": ["#dbeafe","#1e3a8a"] }
 */

import { useRef, useEffect, useState, useMemo } from 'react';
import * as d3 from 'd3';
import { QueueingChart, MonteCarloChart, BurnRateChart, SIRChart } from './SimCharts.jsx';
import PostCard from './PostCard.jsx';

// ─── Size helper — all charts call this for consistent spec.width/height ─────

function chartSize(el, spec, defaultRatio = 0.55) {
  const { width: containerW } = el.getBoundingClientRect();
  const W = spec.width || Math.max(300, containerW);
  const H = spec.height || Math.round(W * defaultRatio);
  return { W, H };
}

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

// ─── Style resolver ───────────────────────────────────────────────────────────
// Merges spec.style with defaults.  All chart components call resolveStyle() to
// get typed tokens instead of hardcoded color/size literals.

function resolveStyle(style = {}) {
  return {
    fontFamily:  style.fontFamily  ?? 'inherit',
    titleSize:   style.titleSize   ?? 15,
    titleColor:  style.titleColor  ?? '#e2e8f0',
    titleWeight: style.titleWeight ?? '600',
    labelSize:   style.labelSize   ?? 10,
    labelColor:  style.labelColor  ?? '#94a3b8',
    valueSize:   style.valueSize   ?? 12,
    valueColor:  style.valueColor  ?? '#e2e8f0',
    dimColor:    style.dimColor    ?? '#64748b',
  };
}

// ─── Bar Chart ────────────────────────────────────────────────────────────────

function BarChart({ spec }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !spec.data?.length) return;
    const st = resolveStyle(spec?.style);

    const sorted = [...spec.data].sort((a, b) => b.value - a.value);
    const { W } = chartSize(el, spec);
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
      .attr('fill', st.labelColor)
      .attr('font-size', `${st.valueSize}px`)
      .attr('font-family', st.fontFamily)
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
      .attr('fill', st.dimColor)
      .attr('font-size', `${st.labelSize + 1}px`)
      .attr('font-family', st.fontFamily)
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
    const st = resolveStyle(spec?.style);

    const currentData = frames[frame];
    if (!currentData) return;

    const sorted = [...currentData.data]
      .sort((a, b) => b.value - a.value)
      .slice(0, topN);

    const { W } = chartSize(el, spec);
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
          .attr('font-family', st.fontFamily)
          .attr('fill', st.labelColor).attr('font-size', `${st.valueSize}px`).attr('opacity', 0),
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
          .attr('x', 6).attr('y', innerH).attr('fill', st.dimColor)
          .attr('font-size', `${st.labelSize + 1}px`).attr('opacity', 0).attr('font-family', st.fontFamily),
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

    const { W, H } = chartSize(el, spec, 0.67);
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

// ─── Heatmap ─────────────────────────────────────────────────────────────────

function HeatmapChart({ spec }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !spec.data?.length) return;
    const st = resolveStyle(spec?.style);

    const rows = spec.rows || spec.data.map((_, i) => `Row ${i + 1}`);
    const cols = spec.cols || (spec.data[0] || []).map((_, i) => `Col ${i + 1}`);
    const flat = [];
    spec.data.forEach((row, ri) => {
      row.forEach((val, ci) => flat.push({ row: ri, col: ci, value: val }));
    });

    const allVals = flat.map(d => d.value);
    const minV = d3.min(allVals) ?? 0;
    const maxV = d3.max(allVals) ?? 1;

    const { W } = chartSize(el, spec);
    const margin = { top: 40, right: 16, bottom: 16, left: 80 };
    const cellW = Math.min(48, (W - margin.left - margin.right) / cols.length);
    const cellH = Math.min(36, 280 / rows.length);
    const innerW = cols.length * cellW;
    const innerH = rows.length * cellH;
    const H = innerH + margin.top + margin.bottom;

    const colorRange = spec.colorRange || ['#f0f9ff', '#1e40af'];
    const color = d3.scaleLinear().domain([minV, maxV]).range(colorRange);

    d3.select(el).selectAll('*').remove();
    const svg = d3.select(el).append('svg').attr('width', margin.left + innerW + margin.right).attr('height', H);
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    // Column labels
    g.selectAll('.col-label')
      .data(cols).join('text').attr('class', 'col-label')
      .attr('x', (_, i) => i * cellW + cellW / 2).attr('y', -6)
      .attr('text-anchor', 'middle').attr('fill', st.labelColor).attr('font-size', `${st.labelSize}px`)
      .attr('font-family', st.fontFamily)
      .text(d => d);

    // Row labels
    g.selectAll('.row-label')
      .data(rows).join('text').attr('class', 'row-label')
      .attr('x', -8).attr('y', (_, i) => i * cellH + cellH / 2 + 4)
      .attr('text-anchor', 'end').attr('fill', st.labelColor).attr('font-size', `${st.labelSize + 1}px`)
      .attr('font-family', st.fontFamily)
      .text(d => d);

    // Cells
    g.selectAll('.cell')
      .data(flat).join('rect').attr('class', 'cell')
      .attr('x', d => d.col * cellW).attr('y', d => d.row * cellH)
      .attr('width', cellW - 1.5).attr('height', cellH - 1.5)
      .attr('rx', 2).attr('fill', d => color(d.value))
      .attr('opacity', 0)
      .transition().duration(400).delay((_, i) => i * 8).attr('opacity', 1);

    // Value labels inside cells
    g.selectAll('.cell-val')
      .data(flat).join('text').attr('class', 'cell-val')
      .attr('x', d => d.col * cellW + cellW / 2).attr('y', d => d.row * cellH + cellH / 2 + 4)
      .attr('text-anchor', 'middle').attr('font-size', Math.min(10, cellH * 0.4) + 'px')
      .attr('fill', d => d3.lab(color(d.value)).l > 55 ? '#1e293b' : '#f8fafc')
      .text(d => formatValue(d.value));

  }, [spec]);

  return <div ref={ref} className="chart-canvas" />;
}

// ─── Gauge ───────────────────────────────────────────────────────────────────

function GaugeChart({ spec }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const st = resolveStyle(spec?.style);
    const value = spec.value ?? 0;
    const min   = spec.min ?? 0;
    const max   = spec.max ?? 100;
    const unit  = spec.unit ?? '';
    const zones = spec.zones || [
      { from: min, to: min + (max - min) * 0.33, color: '#ef4444' },
      { from: min + (max - min) * 0.33, to: min + (max - min) * 0.66, color: '#f59e0b' },
      { from: min + (max - min) * 0.66, to: max, color: '#22c55e' },
    ];

    const { W: size } = chartSize(el, spec, 0.78);
    const cx = size / 2, cy = size * 0.48;
    const radius = size * 0.34;
    const arcWidth = radius * 0.22;
    const startAngle = -Math.PI * 0.75;
    const endAngle   =  Math.PI * 0.75;
    const angleScale = d3.scaleLinear().domain([min, max]).range([startAngle, endAngle]).clamp(true);

    d3.select(el).selectAll('*').remove();
    const svg = d3.select(el).append('svg').attr('width', size).attr('height', size * 0.78);

    const arc = d3.arc().innerRadius(radius - arcWidth).outerRadius(radius);

    // Zone arcs
    zones.forEach(z => {
      svg.append('path')
        .attr('transform', `translate(${cx},${cy})`)
        .attr('d', arc({ startAngle: angleScale(z.from), endAngle: angleScale(z.to) }))
        .attr('fill', z.color).attr('opacity', 0.3);
    });

    // Value arc
    const valAngle = angleScale(value);
    svg.append('path')
      .attr('transform', `translate(${cx},${cy})`)
      .attr('d', arc({ startAngle, endAngle: startAngle }))
      .attr('fill', zones.find(z => value >= z.from && value <= z.to)?.color || '#3b82f6')
      .transition().duration(900).ease(d3.easeCubicOut)
      .attrTween('d', () => {
        const interp = d3.interpolate(startAngle, valAngle);
        return t => arc({ startAngle, endAngle: interp(t) });
      });

    // Needle
    const needleLen = radius * 0.72;
    svg.append('line')
      .attr('x1', cx).attr('y1', cy).attr('x2', cx).attr('y2', cy - needleLen)
      .attr('stroke', '#e2e8f0').attr('stroke-width', 2).attr('stroke-linecap', 'round')
      .attr('transform', `rotate(${startAngle * 180 / Math.PI}, ${cx}, ${cy})`)
      .transition().duration(900).ease(d3.easeCubicOut)
      .attr('transform', `rotate(${valAngle * 180 / Math.PI}, ${cx}, ${cy})`);

    svg.append('circle').attr('cx', cx).attr('cy', cy).attr('r', 5).attr('fill', '#cbd5e1');

    // Value text
    svg.append('text').attr('x', cx).attr('y', cy + radius * 0.45)
      .attr('text-anchor', 'middle').attr('font-size', Math.max(size * 0.1, st.valueSize) + 'px')
      .attr('font-weight', '700').attr('fill', st.valueColor).attr('font-family', st.fontFamily)
      .text(`${value}${unit}`);

    // Min / Max labels
    svg.append('text').attr('x', cx - radius * 0.85).attr('y', cy + radius * 0.2)
      .attr('text-anchor', 'middle').attr('font-size', `${st.labelSize}px`).attr('fill', st.dimColor)
      .attr('font-family', st.fontFamily).text(min);
    svg.append('text').attr('x', cx + radius * 0.85).attr('y', cy + radius * 0.2)
      .attr('text-anchor', 'middle').attr('font-size', `${st.labelSize}px`).attr('fill', st.dimColor)
      .attr('font-family', st.fontFamily).text(max);

  }, [spec]);

  return <div ref={ref} className="chart-canvas" />;
}

// ─── Funnel ──────────────────────────────────────────────────────────────────

function FunnelChart({ spec }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !spec.data?.length) return;
    const st = resolveStyle(spec?.style);

    const data = spec.data;
    const maxVal = d3.max(data, d => d.value) || 1;
    const { W } = chartSize(el, spec);
    const margin = { top: 12, right: 24, bottom: 12, left: 24 };
    const stepH = 44;
    const gap = 4;
    const innerW = W - margin.left - margin.right;
    const H = data.length * (stepH + gap) + margin.top + margin.bottom;

    d3.select(el).selectAll('*').remove();
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H);
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    data.forEach((d, i) => {
      const frac = d.value / maxVal;
      const barW = innerW * Math.max(0.08, frac);
      const x = (innerW - barW) / 2;
      const y = i * (stepH + gap);
      const color = d.color || PALETTE[i % PALETTE.length];

      // Trapezoid bar
      const nextFrac = data[i + 1] ? Math.max(0.08, data[i + 1].value / maxVal) : frac * 0.7;
      const nextW = innerW * nextFrac;
      const x1 = x, x2 = x + barW;
      const nx1 = (innerW - nextW) / 2, nx2 = nx1 + nextW;
      g.append('polygon')
        .attr('points', `${x1},${y} ${x2},${y} ${nx2},${y + stepH} ${nx1},${y + stepH}`)
        .attr('fill', color).attr('opacity', 0)
        .transition().duration(500).delay(i * 80).attr('opacity', 0.85);

      // Label
      g.append('text')
        .attr('x', innerW / 2).attr('y', y + stepH / 2 + 1)
        .attr('text-anchor', 'middle').attr('dominant-baseline', 'middle')
        .attr('fill', '#fff').attr('font-size', `${st.valueSize}px`).attr('font-weight', '600')
        .attr('font-family', st.fontFamily).attr('opacity', 0)
        .text(`${d.label}  ${formatValue(d.value)}`)
        .transition().duration(400).delay(i * 80 + 200).attr('opacity', 1);

      // Conversion rate
      if (i > 0) {
        const pct = ((d.value / data[i - 1].value) * 100).toFixed(1);
        g.append('text')
          .attr('x', innerW - 4).attr('y', y + 4)
          .attr('text-anchor', 'end').attr('fill', st.dimColor).attr('font-size', `${st.labelSize}px`)
          .attr('font-family', st.fontFamily).text(`${pct}%`);
      }
    });

  }, [spec]);

  return <div ref={ref} className="chart-canvas" />;
}

// ─── Bubble Chart ────────────────────────────────────────────────────────────

function BubbleChart({ spec }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !spec.data?.length) return;
    const st = resolveStyle(spec?.style);

    const data = spec.data;
    const { W, H } = chartSize(el, spec, 0.65);
    const margin = { top: 16, right: 24, bottom: 40, left: 50 };
    const innerW = W - margin.left - margin.right;
    const innerH = H - margin.top - margin.bottom;

    const xExtent = d3.extent(data, d => d.x);
    const yExtent = d3.extent(data, d => d.y);
    const sizeExtent = d3.extent(data, d => d.size ?? 1);

    const x = d3.scaleLinear().domain([xExtent[0] * 0.9, xExtent[1] * 1.1]).range([0, innerW]);
    const y = d3.scaleLinear().domain([yExtent[0] * 0.9, yExtent[1] * 1.1]).range([innerH, 0]);
    const r = d3.scaleSqrt().domain([sizeExtent[0], sizeExtent[1]]).range([4, 32]);

    d3.select(el).selectAll('*').remove();
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H);
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    // Axes
    g.append('g').attr('transform', `translate(0,${innerH})`).call(d3.axisBottom(x).ticks(6))
      .selectAll('text').attr('fill', st.labelColor).attr('font-size', `${st.labelSize}px`).attr('font-family', st.fontFamily);
    g.append('g').call(d3.axisLeft(y).ticks(6))
      .selectAll('text').attr('fill', st.labelColor).attr('font-size', `${st.labelSize}px`).attr('font-family', st.fontFamily);
    g.selectAll('.domain, .tick line').attr('stroke', '#334155');

    // Axis labels
    if (spec.xLabel) {
      svg.append('text').attr('x', margin.left + innerW / 2).attr('y', H - 4)
        .attr('text-anchor', 'middle').attr('fill', st.labelColor).attr('font-size', `${st.labelSize + 1}px`)
        .attr('font-family', st.fontFamily).text(spec.xLabel);
    }
    if (spec.yLabel) {
      svg.append('text').attr('x', 14).attr('y', margin.top + innerH / 2)
        .attr('text-anchor', 'middle').attr('fill', st.labelColor).attr('font-size', `${st.labelSize + 1}px`)
        .attr('font-family', st.fontFamily)
        .attr('transform', `rotate(-90, 14, ${margin.top + innerH / 2})`)
        .text(spec.yLabel);
    }

    // Bubbles
    g.selectAll('.bubble')
      .data(data).join('circle').attr('class', 'bubble')
      .attr('cx', d => x(d.x)).attr('cy', d => y(d.y))
      .attr('r', 0)
      .attr('fill', (d, i) => pickColor(d, i)).attr('fill-opacity', 0.7)
      .attr('stroke', (d, i) => pickColor(d, i)).attr('stroke-width', 1.5).attr('stroke-opacity', 0.9)
      .transition().duration(600).delay((_, i) => i * 40)
      .attr('r', d => r(d.size ?? 1));

    // Labels
    g.selectAll('.b-label')
      .data(data).join('text').attr('class', 'b-label')
      .attr('x', d => x(d.x)).attr('y', d => y(d.y) - r(d.size ?? 1) - 4)
      .attr('text-anchor', 'middle').attr('fill', st.labelColor).attr('font-size', `${st.labelSize}px`)
      .attr('font-family', st.fontFamily).text(d => d.label || '');

  }, [spec]);

  return <div ref={ref} className="chart-canvas" />;
}

// ─── Sankey Diagram ──────────────────────────────────────────────────────────

function SankeyChart({ spec }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !spec.nodes?.length || !spec.links?.length) return;
    const st = resolveStyle(spec?.style);

    const { W, H } = chartSize(el, spec, 0.55);
    const margin = { top: 12, right: 16, bottom: 12, left: 16 };

    const nodes = spec.nodes.map((n, i) => ({ name: typeof n === 'string' ? n : n.name, index: i }));
    const links = spec.links.map(l => ({ source: l.source, target: l.target, value: l.value }));

    // Simple Sankey layout (no d3-sankey dependency)
    // Group nodes into columns by topological depth
    const adj = new Map();
    nodes.forEach(n => adj.set(n.index, { depth: 0, sources: [], targets: [] }));
    links.forEach(l => {
      adj.get(l.target).sources.push(l.source);
      adj.get(l.source).targets.push(l.target);
    });
    // BFS to assign depths
    const visited = new Set();
    const queue = nodes.filter(n => adj.get(n.index).sources.length === 0).map(n => n.index);
    if (queue.length === 0) queue.push(0); // fallback
    queue.forEach(idx => visited.add(idx));
    let head = 0;
    while (head < queue.length) {
      const idx = queue[head++];
      const info = adj.get(idx);
      info.targets.forEach(t => {
        const tInfo = adj.get(t);
        tInfo.depth = Math.max(tInfo.depth, info.depth + 1);
        if (!visited.has(t)) { visited.add(t); queue.push(t); }
      });
    }

    const maxDepth = d3.max(nodes, n => adj.get(n.index).depth) || 1;
    const innerW = W - margin.left - margin.right;
    const innerH = H - margin.top - margin.bottom;
    const colW = 18;
    const colSpacing = (innerW - colW) / Math.max(1, maxDepth);

    // Layout nodes vertically within each column
    const columns = Array.from({ length: maxDepth + 1 }, () => []);
    nodes.forEach(n => columns[adj.get(n.index).depth].push(n));
    columns.forEach(col => {
      const totalVal = col.reduce((s, n) => {
        const val = d3.sum(links.filter(l => l.source === n.index || l.target === n.index), l => l.value);
        return s + Math.max(1, val);
      }, 0);
      let y = 0;
      col.forEach(n => {
        const val = d3.sum(links.filter(l => l.source === n.index || l.target === n.index), l => l.value) || 1;
        const h = Math.max(8, (val / totalVal) * innerH * 0.85);
        n.x = adj.get(n.index).depth * colSpacing;
        n.y = y;
        n.h = h;
        y += h + 6;
      });
      // Centre column vertically
      const totalH = y - 6;
      const offset = (innerH - totalH) / 2;
      col.forEach(n => n.y += Math.max(0, offset));
    });

    d3.select(el).selectAll('*').remove();
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H);
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    // Links as curved paths
    links.forEach((l, li) => {
      const sNode = nodes[l.source];
      const tNode = nodes[l.target];
      if (!sNode || !tNode) return;
      const sy = sNode.y + sNode.h / 2;
      const ty = tNode.y + tNode.h / 2;
      const sx = sNode.x + colW;
      const tx = tNode.x;
      const thickness = Math.max(2, Math.min(sNode.h, tNode.h) * 0.6);
      g.append('path')
        .attr('d', `M${sx},${sy} C${(sx + tx) / 2},${sy} ${(sx + tx) / 2},${ty} ${tx},${ty}`)
        .attr('stroke', PALETTE[li % PALETTE.length]).attr('stroke-width', thickness)
        .attr('fill', 'none').attr('stroke-opacity', 0)
        .transition().duration(600).delay(li * 50).attr('stroke-opacity', 0.35);
    });

    // Node rects
    nodes.forEach((n, i) => {
      g.append('rect')
        .attr('x', n.x).attr('y', n.y).attr('width', colW).attr('height', n.h)
        .attr('rx', 3).attr('fill', PALETTE[i % PALETTE.length]).attr('opacity', 0.85);
      g.append('text')
        .attr('x', n.x + (adj.get(n.index).depth === maxDepth ? -6 : colW + 6))
        .attr('y', n.y + n.h / 2 + 4)
        .attr('text-anchor', adj.get(n.index).depth === maxDepth ? 'end' : 'start')
        .attr('fill', st.valueColor).attr('font-size', `${st.labelSize + 1}px`)
        .attr('font-family', st.fontFamily).text(n.name);
    });

  }, [spec]);

  return <div ref={ref} className="chart-canvas" />;
}

// ─── Line Chart ──────────────────────────────────────────────────────────────

function LineChart({ spec }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !spec.series?.length) return;
    const st = resolveStyle(spec?.style);

    const series = spec.series; // [{ label, data: [{x,y}] or values:[N], color }]
    const labels = spec.labels; // optional x-axis labels
    const { W, H } = chartSize(el, spec, 0.55);
    const margin = { top: 16, right: 20, bottom: 36, left: 50 };
    const innerW = W - margin.left - margin.right;
    const innerH = H - margin.top - margin.bottom;

    // Normalise data: accept values[] (indexed) or data[{x,y}]
    const normSeries = series.map(s => {
      if (s.data) return s;
      return { ...s, data: (s.values || []).map((v, i) => ({ x: i, y: v })) };
    });

    const allX = normSeries.flatMap(s => s.data.map(d => d.x));
    const allY = normSeries.flatMap(s => s.data.map(d => d.y));
    const x = d3.scaleLinear().domain(d3.extent(allX)).range([0, innerW]);
    const y = d3.scaleLinear().domain([Math.min(0, d3.min(allY)), d3.max(allY) * 1.1]).range([innerH, 0]);

    d3.select(el).selectAll('*').remove();
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H);
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    // Grid
    g.append('g').attr('transform', `translate(0,${innerH})`).call(d3.axisBottom(x).ticks(6).tickFormat(i => labels?.[i] ?? i))
      .selectAll('text').attr('fill', st.labelColor).attr('font-size', `${st.labelSize}px`).attr('font-family', st.fontFamily);
    g.append('g').call(d3.axisLeft(y).ticks(5))
      .selectAll('text').attr('fill', st.labelColor).attr('font-size', `${st.labelSize}px`).attr('font-family', st.fontFamily);
    g.selectAll('.domain, .tick line').attr('stroke', '#334155');

    // Lines + dots
    const line = d3.line().x(d => x(d.x)).y(d => y(d.y)).curve(d3.curveMonotoneX);
    normSeries.forEach((s, si) => {
      const color = s.color || PALETTE[si % PALETTE.length];
      const path = g.append('path').datum(s.data)
        .attr('d', line).attr('fill', 'none')
        .attr('stroke', color).attr('stroke-width', 2.5);
      const totalLen = path.node().getTotalLength();
      path.attr('stroke-dasharray', `${totalLen} ${totalLen}`)
        .attr('stroke-dashoffset', totalLen)
        .transition().duration(800).delay(si * 150)
        .attr('stroke-dashoffset', 0);
      // Dots
      g.selectAll(`.dot-${si}`).data(s.data).join('circle')
        .attr('cx', d => x(d.x)).attr('cy', d => y(d.y))
        .attr('r', 3).attr('fill', color).attr('opacity', 0)
        .transition().duration(400).delay((_, i) => si * 150 + 600 + i * 30).attr('opacity', 1);
    });

    // Legend
    if (normSeries.length > 1) {
      const leg = svg.append('g').attr('transform', `translate(${margin.left + 8},${margin.top})`);
      normSeries.forEach((s, i) => {
        leg.append('rect').attr('x', i * 100).attr('y', 0).attr('width', 10).attr('height', 10).attr('rx', 2)
          .attr('fill', s.color || PALETTE[i % PALETTE.length]);
        leg.append('text').attr('x', i * 100 + 14).attr('y', 9).attr('fill', st.labelColor).attr('font-size', `${st.labelSize}px`)
          .attr('font-family', st.fontFamily).text(s.label || `Series ${i + 1}`);
      });
    }

    if (spec.xLabel) svg.append('text').attr('x', margin.left + innerW / 2).attr('y', H - 4)
      .attr('text-anchor', 'middle').attr('fill', st.labelColor).attr('font-size', `${st.labelSize + 1}px`)
      .attr('font-family', st.fontFamily).text(spec.xLabel);

  }, [spec]);

  return <div ref={ref} className="chart-canvas" />;
}

// ─── Pie / Donut Chart ───────────────────────────────────────────────────────

function PieChart({ spec }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !spec.data?.length) return;
    const st = resolveStyle(spec?.style);

    const { W: size, H } = chartSize(el, spec, 0.75);
    const cx = size * 0.38, cy = H / 2;
    const outerR = Math.min(cx, cy) * 0.88;
    const innerR = spec.donut ? outerR * 0.55 : 0;

    const pie = d3.pie().value(d => d.value).sort(null).padAngle(0.02);
    const arc = d3.arc().innerRadius(innerR).outerRadius(outerR);
    const arcs = pie(spec.data);

    d3.select(el).selectAll('*').remove();
    const svg = d3.select(el).append('svg').attr('width', size).attr('height', H);
    const g = svg.append('g').attr('transform', `translate(${cx},${cy})`);

    g.selectAll('path').data(arcs).join('path')
      .attr('fill', (d, i) => pickColor(d.data, i))
      .attr('stroke', '#0f172a').attr('stroke-width', 1.5)
      .transition().duration(700).delay((_, i) => i * 60)
      .attrTween('d', function (d) {
        const interp = d3.interpolate({ startAngle: d.startAngle, endAngle: d.startAngle }, d);
        return t => arc(interp(t));
      });

    // Legend on the right
    const leg = svg.append('g').attr('transform', `translate(${cx * 2 + 16}, ${cy - spec.data.length * 9})`);
    spec.data.forEach((d, i) => {
      const ly = i * 20;
      leg.append('rect').attr('x', 0).attr('y', ly).attr('width', 10).attr('height', 10).attr('rx', 2)
        .attr('fill', pickColor(d, i));
      leg.append('text').attr('x', 16).attr('y', ly + 9).attr('fill', st.valueColor).attr('font-size', `${st.labelSize + 1}px`)
        .attr('font-family', st.fontFamily).text(`${d.label} (${formatValue(d.value)})`);
    });

    // Center label for donut
    if (spec.donut && spec.centerLabel) {
      g.append('text').attr('text-anchor', 'middle').attr('dy', '0.35em')
        .attr('fill', st.valueColor).attr('font-size', outerR * 0.28 + 'px').attr('font-weight', '700')
        .attr('font-family', st.fontFamily).text(spec.centerLabel);
    }

  }, [spec]);

  return <div ref={ref} className="chart-canvas" />;
}

// ─── Stacked / Grouped Bar Chart ─────────────────────────────────────────────

function StackedBarChart({ spec }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !spec.categories?.length || !spec.series?.length) return;
    const st = resolveStyle(spec?.style);

    const { categories, series } = spec;
    const grouped = spec.grouped === true;
    const { W } = chartSize(el, spec);
    const margin = { top: 24, right: 20, bottom: 36, left: 50 };
    const innerW = W - margin.left - margin.right;

    const keys = series.map(s => s.label);
    const stackData = categories.map((cat, ci) => {
      const row = { category: cat };
      series.forEach(s => { row[s.label] = s.values[ci] ?? 0; });
      return row;
    });

    let maxVal;
    if (grouped) {
      maxVal = d3.max(series, s => d3.max(s.values)) * 1.1;
    } else {
      maxVal = d3.max(stackData, d => keys.reduce((s, k) => s + (d[k] || 0), 0)) * 1.1;
    }

    const innerH = Math.min(320, categories.length * (grouped ? 50 : 40));
    const H = innerH + margin.top + margin.bottom;

    const x = d3.scaleLinear().domain([0, maxVal]).range([0, innerW]);
    const y0 = d3.scaleBand().domain(categories).range([0, innerH]).padding(0.2);

    d3.select(el).selectAll('*').remove();
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H);
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    g.append('g').attr('transform', `translate(0,${innerH})`).call(d3.axisBottom(x).ticks(5).tickFormat(v => formatValue(v)))
      .selectAll('text').attr('fill', st.labelColor).attr('font-size', `${st.labelSize}px`).attr('font-family', st.fontFamily);
    g.append('g').call(d3.axisLeft(y0))
      .selectAll('text').attr('fill', st.labelColor).attr('font-size', `${st.labelSize + 1}px`).attr('font-family', st.fontFamily);
    g.selectAll('.domain, .tick line').attr('stroke', '#334155');

    if (grouped) {
      const y1 = d3.scaleBand().domain(keys).range([0, y0.bandwidth()]).padding(0.08);
      series.forEach((s, si) => {
        const color = s.color || PALETTE[si % PALETTE.length];
        g.selectAll(`.gbar-${si}`).data(stackData).join('rect')
          .attr('y', d => y0(d.category) + y1(s.label))
          .attr('x', 0).attr('height', y1.bandwidth()).attr('rx', 2)
          .attr('fill', color).attr('width', 0)
          .transition().duration(600).delay((_, i) => i * 40 + si * 100)
          .attr('width', d => x(d[s.label] || 0));
      });
    } else {
      const stack = d3.stack().keys(keys)(stackData);
      stack.forEach((layer, li) => {
        const color = series[li]?.color || PALETTE[li % PALETTE.length];
        g.selectAll(`.sbar-${li}`).data(layer).join('rect')
          .attr('y', d => y0(d.data.category))
          .attr('height', y0.bandwidth()).attr('rx', 2)
          .attr('fill', color).attr('x', 0).attr('width', 0)
          .transition().duration(600).delay((_, i) => i * 40 + li * 80)
          .attr('x', d => x(d[0])).attr('width', d => x(d[1]) - x(d[0]));
      });
    }

    // Legend
    const leg = svg.append('g').attr('transform', `translate(${margin.left}, 4)`);
    series.forEach((s, i) => {
      const lx = i * 100;
      leg.append('rect').attr('x', lx).attr('y', 0).attr('width', 10).attr('height', 10).attr('rx', 2)
        .attr('fill', s.color || PALETTE[i % PALETTE.length]);
      leg.append('text').attr('x', lx + 14).attr('y', 9).attr('fill', st.labelColor).attr('font-size', `${st.labelSize}px`)
        .attr('font-family', st.fontFamily).text(s.label);
    });

  }, [spec]);

  return <div ref={ref} className="chart-canvas" />;
}

// ─── Radar / Spider Chart ────────────────────────────────────────────────────

function RadarChart({ spec }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !spec.axes?.length || !spec.series?.length) return;
    const st = resolveStyle(spec?.style);

    const { axes, series } = spec;
    const maxVal = spec.max || d3.max(series, s => d3.max(s.values)) || 100;
    const levels = 5;
    const { width } = el.getBoundingClientRect();
    const { W: size } = chartSize(el, spec, 1);
    const cx = size / 2, cy = size / 2;
    const radius = size * 0.36;
    const angleSlice = (2 * Math.PI) / axes.length;

    d3.select(el).selectAll('*').remove();
    const svg = d3.select(el).append('svg').attr('width', size).attr('height', size);
    const g = svg.append('g').attr('transform', `translate(${cx},${cy})`);

    // Grid rings
    for (let lv = 1; lv <= levels; lv++) {
      const r = (radius / levels) * lv;
      const pts = axes.map((_, i) => {
        const a = angleSlice * i - Math.PI / 2;
        return [r * Math.cos(a), r * Math.sin(a)];
      });
      g.append('polygon')
        .attr('points', pts.map(p => p.join(',')).join(' '))
        .attr('fill', 'none').attr('stroke', '#334155').attr('stroke-width', 0.8);
    }

    // Axis lines + labels
    axes.forEach((ax, i) => {
      const a = angleSlice * i - Math.PI / 2;
      g.append('line').attr('x1', 0).attr('y1', 0)
        .attr('x2', radius * Math.cos(a)).attr('y2', radius * Math.sin(a))
        .attr('stroke', '#334155').attr('stroke-width', 0.8);
      const lx = (radius + 16) * Math.cos(a);
      const ly = (radius + 16) * Math.sin(a);
      g.append('text').attr('x', lx).attr('y', ly + 4)
        .attr('text-anchor', Math.abs(lx) < 5 ? 'middle' : lx > 0 ? 'start' : 'end')
        .attr('fill', st.labelColor).attr('font-size', `${st.labelSize}px`)
        .attr('font-family', st.fontFamily).text(ax);
    });

    // Data polygons
    const radScale = d3.scaleLinear().domain([0, maxVal]).range([0, radius]);
    series.forEach((s, si) => {
      const color = s.color || PALETTE[si % PALETTE.length];
      const pts = axes.map((_, i) => {
        const a = angleSlice * i - Math.PI / 2;
        const r = radScale(s.values[i] ?? 0);
        return [r * Math.cos(a), r * Math.sin(a)];
      });
      g.append('polygon')
        .attr('points', pts.map(p => '0,0').join(' '))
        .attr('fill', color).attr('fill-opacity', 0.15)
        .attr('stroke', color).attr('stroke-width', 2)
        .transition().duration(700).delay(si * 120)
        .attr('points', pts.map(p => p.join(',')).join(' '));
      pts.forEach((p, pi) => {
        g.append('circle').attr('cx', 0).attr('cy', 0).attr('r', 3).attr('fill', color)
          .transition().duration(700).delay(si * 120)
          .attr('cx', p[0]).attr('cy', p[1]);
      });
    });

    // Legend
    if (series.length > 1) {
      const leg = svg.append('g').attr('transform', `translate(8, ${size - 16})`);
      series.forEach((s, i) => {
        const lx = i * 100;
        leg.append('rect').attr('x', lx).attr('y', 0).attr('width', 10).attr('height', 10).attr('rx', 2)
          .attr('fill', s.color || PALETTE[i % PALETTE.length]);
        leg.append('text').attr('x', lx + 14).attr('y', 9).attr('fill', st.labelColor).attr('font-size', `${st.labelSize}px`)
          .attr('font-family', st.fontFamily).text(s.label);
      });
    }

  }, [spec]);

  return <div ref={ref} className="chart-canvas" />;
}

// ─── Treemap ─────────────────────────────────────────────────────────────────

function TreemapChart({ spec }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !spec.data?.children?.length) return;
    const st = resolveStyle(spec?.style);

    const { W, H } = chartSize(el, spec, 0.55);

    const root = d3.hierarchy(spec.data).sum(d => d.value || 0).sort((a, b) => b.value - a.value);
    d3.treemap().size([W, H]).padding(2).round(true)(root);

    d3.select(el).selectAll('*').remove();
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H);

    const leaves = root.leaves();
    leaves.forEach((d, i) => {
      const color = d.data.color || PALETTE[i % PALETTE.length];
      const w = d.x1 - d.x0;
      const h = d.y1 - d.y0;
      svg.append('rect')
        .attr('x', d.x0).attr('y', d.y0).attr('width', w).attr('height', h)
        .attr('rx', 3).attr('fill', color).attr('opacity', 0)
        .transition().duration(500).delay(i * 30).attr('opacity', 0.82);
      if (w > 40 && h > 20) {
        svg.append('text')
          .attr('x', d.x0 + 6).attr('y', d.y0 + 15)
          .attr('fill', d3.lab(color).l > 55 ? '#1e293b' : '#f8fafc')
          .attr('font-size', Math.min(st.valueSize, w / 6) + 'px').attr('font-weight', '600')
          .attr('font-family', st.fontFamily).text(d.data.name || d.data.label || '');
        if (h > 34) {
          svg.append('text')
            .attr('x', d.x0 + 6).attr('y', d.y0 + 28)
            .attr('fill', d3.lab(color).l > 55 ? '#475569' : '#cbd5e1')
            .attr('font-size', Math.min(st.labelSize, w / 8) + 'px')
            .attr('font-family', st.fontFamily)
            .text(formatValue(d.data.value));
        }
      }
    });

  }, [spec]);

  return <div ref={ref} className="chart-canvas" />;
}

// ─── KPI Card ────────────────────────────────────────────────────────────────

function KpiChart({ spec }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const st = resolveStyle(spec?.style);

    const value = spec.value ?? 0;
    const prev = spec.previous;
    const unit = spec.unit || '';
    const trend = prev != null ? ((value - prev) / Math.abs(prev || 1)) * 100 : null;

    const containerW = el.getBoundingClientRect().width || 360;
    const W = spec.width  || Math.min(Math.max(200, containerW), 480);
    const H = spec.height || 120;

    d3.select(el).selectAll('*').remove();
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H);

    const fs = Math.round(H * 0.35);

    // Big value
    svg.append('text').attr('x', W / 2).attr('y', H * 0.50)
      .attr('text-anchor', 'middle').attr('font-size', `${fs}px`).attr('font-weight', '800')
      .attr('fill', st.valueColor).attr('font-family', st.fontFamily)
      .text(`${typeof value === 'number' ? formatValue(value) : value}${unit}`);

    // Trend
    if (trend != null) {
      const up = trend >= 0;
      const tColor = up ? '#22c55e' : '#ef4444';
      const arrow = up ? '\u25B2' : '\u25BC';
      svg.append('text').attr('x', W / 2).attr('y', H * 0.76)
        .attr('text-anchor', 'middle').attr('font-size', `${Math.round(fs * 0.38)}px`).attr('font-weight', '600')
        .attr('fill', tColor)
        .text(`${arrow} ${Math.abs(trend).toFixed(1)}%`);
    }

    // Subtitle
    if (spec.subtitle) {
      svg.append('text').attr('x', W / 2).attr('y', H * 0.94)
        .attr('text-anchor', 'middle').attr('font-size', `${Math.round(fs * 0.29)}px`)
        .attr('fill', st.dimColor).attr('font-family', st.fontFamily)
        .text(spec.subtitle);
    }

  }, [spec]);

  return <div ref={ref} className="chart-canvas" />;
}

// ─── Pictorial / Isotype Chart ───────────────────────────────────────────────

// Built-in icon SVG paths (viewBox 0 0 24 24)
const PICTORIAL_ICONS = {
  person:    'M12 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm0 8c-4 0-7 2-7 4v2h14v-2c0-2-3-4-7-4z',
  phone:     'M7 2a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H7zm5 18a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm4-4H8V5h8v11z',
  car:       'M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11m-14 0h14v6a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1H8v1a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-6zm2.5 3a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm9 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  house:     'M3 12l9-9 9 9m-2 0v7a1 1 0 0 1-1 1h-4v-5h-4v5H6a1 1 0 0 1-1-1v-7',
  coffin:    'M8 2l-3 5v10l3 5h8l3-5V7l-3-5H8zm4 5v6m-2-3h4',
  cigarette: 'M3 16h13a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1H3v4zm13 0h5v-4h-5v4zM18 8c0-2 1-3 1-5M20 8c0-2 1-3 1-5',
  bullet:    'M7 4h5l4 4v8l-4 4H7V4zm0 4h5m-5 4h5',
  bag:       'M6 7a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7zm3-2V3a3 3 0 0 1 6 0v2',
  tree:      'M12 3L5 14h4v7h6v-7h4L12 3z',
  dollar:    'M12 2v20m-4-4a4 4 0 0 0 8 0c0-2-2-3-4-3.5S8 13 8 11a4 4 0 0 1 8 0',
  heart:     'M12 21C6 17 2 13 2 8.5 2 5.4 4.4 3 7.5 3c1.7 0 3.3.8 4.5 2.1C13.2 3.8 14.8 3 16.5 3 19.6 3 22 5.4 22 8.5 22 13 18 17 12 21z',
  star:      'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 18l-6.2 3 1.2-6.8-5-4.9 6.9-1L12 2z',
  drop:      'M12 2C8 8 4 12 4 15a8 8 0 0 0 16 0c0-3-4-7-8-13z',
  bolt:      'M13 2L3 14h9l-1 8 10-12h-9l1-8z',
  skull:     'M12 2a8 8 0 0 0-8 8c0 3 1.5 5.5 4 7v3h8v-3c2.5-1.5 4-4 4-7a8 8 0 0 0-8-8zm-2 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm4 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z',
};

function PictorialChart({ spec }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !spec.data?.length) return;
    const st = resolveStyle(spec?.style);

    const iconName = spec.icon || 'person';
    const iconPath = PICTORIAL_ICONS[iconName] || PICTORIAL_ICONS.person;
    const unitValue = spec.unitValue || 1;
    const vertical = spec.vertical !== false; // default vertical stacking

    const data = spec.data;
    const maxVal = d3.max(data, d => d.value) || 1;
    const maxIcons = Math.ceil(maxVal / unitValue);
    const iconSize = spec.iconSize || 20;
    const iconGap = 2;

    const { W } = chartSize(el, spec);
    const labelW = 100;
    const legendH = spec.unitLabel ? 30 : 0;

    let H, margin;
    if (vertical) {
      // Vertical: columns side by side, icons stack upward
      margin = { top: 12, right: 16, bottom: 28 + legendH, left: 16 };
      const colH = maxIcons * (iconSize + iconGap);
      H = colH + margin.top + margin.bottom;
    } else {
      // Horizontal: rows, icons go right
      margin = { top: 12, right: 16, bottom: 12 + legendH, left: labelW };
      const rowH = iconSize + 12;
      H = data.length * rowH + margin.top + margin.bottom;
    }

    d3.select(el).selectAll('*').remove();
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H);
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);
    const innerW = W - margin.left - margin.right;

    if (vertical) {
      const colW = Math.min(iconSize * 2.5, innerW / data.length);
      const colH = maxIcons * (iconSize + iconGap);

      data.forEach((d, di) => {
        const n = Math.ceil(d.value / unitValue);
        const partial = (d.value % unitValue) / unitValue;
        const cx = di * colW + colW / 2 + (innerW - data.length * colW) / 2;
        const color = d.color || PALETTE[di % PALETTE.length];

        for (let i = 0; i < n; i++) {
          const isLast = (i === n - 1) && partial > 0 && partial < 1;
          const iy = colH - (i + 1) * (iconSize + iconGap);
          const iconG = g.append('g')
            .attr('transform', `translate(${cx - iconSize / 2},${iy})`);

          if (isLast) {
            // Partial icon: clip
            const clipId = `pic-clip-${di}-${i}`;
            svg.append('defs').append('clipPath').attr('id', clipId)
              .append('rect').attr('x', 0).attr('y', iconSize * (1 - partial))
              .attr('width', iconSize).attr('height', iconSize * partial);
            iconG.append('path').attr('d', iconPath)
              .attr('transform', `scale(${iconSize / 24})`)
              .attr('fill', color).attr('opacity', 0.4);
            iconG.append('path').attr('d', iconPath)
              .attr('transform', `scale(${iconSize / 24})`)
              .attr('fill', color).attr('clip-path', `url(#${clipId})`);
          } else {
            iconG.append('path').attr('d', iconPath)
              .attr('transform', `scale(${iconSize / 24})`)
              .attr('fill', color)
              .attr('opacity', 0)
              .transition().duration(200).delay(i * 30 + di * 60)
              .attr('opacity', 0.9);
          }
        }

        // Label below
        g.append('text')
          .attr('x', cx).attr('y', colH + 16)
          .attr('text-anchor', 'middle').attr('fill', st.labelColor)
          .attr('font-size', `${st.labelSize + 1}px`).attr('font-family', st.fontFamily).text(d.label);
      });
    } else {
      // Horizontal rows
      const rowH = iconSize + 12;
      data.forEach((d, di) => {
        const n = Math.ceil(d.value / unitValue);
        const partial = (d.value % unitValue) / unitValue;
        const color = d.color || PALETTE[di % PALETTE.length];
        const ry = di * rowH;

        // Row label
        g.append('text')
          .attr('x', -8).attr('y', ry + iconSize / 2 + 4)
          .attr('text-anchor', 'end').attr('fill', st.labelColor)
          .attr('font-size', `${st.labelSize + 1}px`).attr('font-family', st.fontFamily).text(d.label);

        for (let i = 0; i < n; i++) {
          const isLast = (i === n - 1) && partial > 0 && partial < 1;
          const ix = i * (iconSize + iconGap);
          const iconG = g.append('g')
            .attr('transform', `translate(${ix},${ry})`);

          if (isLast) {
            const clipId = `pic-clip-${di}-${i}`;
            svg.append('defs').append('clipPath').attr('id', clipId)
              .append('rect').attr('x', 0).attr('y', 0)
              .attr('width', iconSize * partial).attr('height', iconSize);
            iconG.append('path').attr('d', iconPath)
              .attr('transform', `scale(${iconSize / 24})`)
              .attr('fill', color).attr('opacity', 0.4);
            iconG.append('path').attr('d', iconPath)
              .attr('transform', `scale(${iconSize / 24})`)
              .attr('fill', color).attr('clip-path', `url(#${clipId})`);
          } else {
            iconG.append('path').attr('d', iconPath)
              .attr('transform', `scale(${iconSize / 24})`)
              .attr('fill', color)
              .attr('opacity', 0)
              .transition().duration(150).delay(i * 20 + di * 80)
              .attr('opacity', 0.9);
          }
        }

        // Value at end
        g.append('text')
          .attr('x', n * (iconSize + iconGap) + 6).attr('y', ry + iconSize / 2 + 4)
          .attr('fill', st.dimColor).attr('font-size', `${st.labelSize}px`)
          .attr('font-family', st.fontFamily).text(formatValue(d.value));
      });
    }

    // Unit legend
    if (spec.unitLabel) {
      const leg = svg.append('g').attr('transform', `translate(${margin.left}, ${H - legendH + 4})`);
      leg.append('path').attr('d', iconPath)
        .attr('transform', `scale(${12 / 24})`).attr('fill', '#64748b');
      leg.append('text').attr('x', 18).attr('y', 10)
        .attr('fill', st.dimColor).attr('font-size', `${st.labelSize}px`)
        .attr('font-family', st.fontFamily).text(spec.unitLabel);
    }

  }, [spec]);

  return <div ref={ref} className="chart-canvas" />;
}

// ─── Choropleth Map (with layers) ────────────────────────────────────────────
//
// Supports a "layers" array for stacking multiple data layers on a single map:
//   fill    — colour regions by value  { type:"fill", data:{US:100}, colorRange:[…] }
//   bubble  — circles at lat/lng       { type:"bubble", data:[{lat,lng,size,label,color}] }
//   line    — arcs between points      { type:"line", data:[{from:[lat,lng],to:[lat,lng],value,color}] }
//   heatmap — density overlay          { type:"heatmap", data:[{lat,lng,value}], colorRange:[…] }
//
// Backwards-compatible: flat "data" object (no layers) renders as a single fill layer.

// Simple equirectangular projection for lat/lng → SVG coords
function _geoProject(lat, lng, vbW, vbH) {
  const x = ((lng + 180) / 360) * vbW;
  const y = ((90 - lat) / 180) * vbH;
  return [x, y];
}

function ChoroplethChart({ spec }) {
  const ref = useRef(null);
  const [tooltip, setTooltip] = useState(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Normalise layers: support flat "data" for backwards compat
    let layers;
    if (spec.layers) {
      layers = spec.layers;
    } else if (spec.data) {
      layers = [{ type: 'fill', data: spec.data, colorRange: spec.colorRange }];
    } else {
      return;
    }

    const st = resolveStyle(spec?.style);
    const mapName = spec.map || 'world';
    const { W, H } = chartSize(el, spec, 0.55);

    d3.select(el).selectAll('*').remove();
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H);

    fetch(`/maps/${mapName}.svg`)
      .then(r => r.ok ? r.text() : null)
      .then(svgText => {
        if (!svgText) {
          svg.append('text').attr('x', W / 2).attr('y', H / 2)
            .attr('text-anchor', 'middle').attr('fill', st.labelColor).attr('font-size', `${st.labelSize + 3}px`)
            .attr('font-family', st.fontFamily).text(`Map "${mapName}" not found in /maps/`);
          return;
        }

        const parser = new DOMParser();
        const doc = parser.parseFromString(svgText, 'image/svg+xml');
        const pathEls = doc.querySelectorAll('path[id]');
        const srcSvg = doc.querySelector('svg');
        const vb = srcSvg?.getAttribute('viewBox') || `0 0 ${W} ${H}`;
        const [, , vbW, vbH] = vb.split(/\s+/).map(Number);
        const mapScale = Math.min(W / vbW, H / vbH) * 0.92;
        const tx = (W - vbW * mapScale) / 2;
        const ty = (H - vbH * mapScale) / 2;

        const root = svg.append('g').attr('transform', `translate(${tx},${ty}) scale(${mapScale})`);

        // ── Render layers in order ────────────────────────────────────────
        layers.forEach((layer, li) => {
          const lg = root.append('g').attr('class', `layer-${li}`);

          // ── Fill layer ──────────────────────────────────────────────────
          if (layer.type === 'fill') {
            const values = layer.data || {};
            const vals = Object.values(values).filter(v => typeof v === 'number');
            const extent = [d3.min(vals) ?? 0, d3.max(vals) ?? 100];
            const cr = layer.colorRange || ['#dbeafe', '#1e3a8a'];
            const color = d3.scaleLinear().domain(extent).range(cr);

            pathEls.forEach(p => {
              const id = p.getAttribute('id');
              const val = values[id];
              const pathD = lg.append('path')
                .attr('d', p.getAttribute('d'))
                .attr('fill', val != null ? color(val) : '#1e293b')
                .attr('stroke', '#334155').attr('stroke-width', 0.5 / mapScale)
                .style('cursor', val != null ? 'pointer' : 'default');
              if (val != null) {
                pathD
                  .on('mouseenter', (e) => setTooltip({ x: e.clientX, y: e.clientY, label: id, value: val }))
                  .on('mouseleave', () => setTooltip(null));
              }
            });
          }

          // ── Bubble layer ────────────────────────────────────────────────
          if (layer.type === 'bubble' && Array.isArray(layer.data)) {
            const sizeExtent = d3.extent(layer.data, d => d.size ?? 1);
            const r = d3.scaleSqrt().domain([sizeExtent[0], sizeExtent[1] || 1]).range([3 / mapScale, 18 / mapScale]);
            layer.data.forEach((d, i) => {
              const [px, py] = _geoProject(d.lat, d.lng, vbW, vbH);
              lg.append('circle')
                .attr('cx', px).attr('cy', py)
                .attr('r', 0)
                .attr('fill', d.color || PALETTE[i % PALETTE.length])
                .attr('fill-opacity', 0.75)
                .attr('stroke', '#fff').attr('stroke-width', 0.8 / mapScale)
                .style('cursor', 'pointer')
                .on('mouseenter', (e) => setTooltip({ x: e.clientX, y: e.clientY, label: d.label || '', value: d.size ?? '' }))
                .on('mouseleave', () => setTooltip(null))
                .transition().duration(500).delay(i * 40)
                .attr('r', r(d.size ?? 1));
              if (d.label) {
                lg.append('text')
                  .attr('x', px).attr('y', py - r(d.size ?? 1) - 3 / mapScale)
                  .attr('text-anchor', 'middle')
                  .attr('fill', st.valueColor).attr('font-size', (9 / mapScale) + 'px')
                  .attr('font-family', st.fontFamily).text(d.label);
              }
            });
          }

          // ── Line / arc layer ────────────────────────────────────────────
          if (layer.type === 'line' && Array.isArray(layer.data)) {
            layer.data.forEach((d, i) => {
              const [x1, y1] = _geoProject(d.from[0], d.from[1], vbW, vbH);
              const [x2, y2] = _geoProject(d.to[0], d.to[1], vbW, vbH);
              const mx = (x1 + x2) / 2;
              const my = Math.min(y1, y2) - Math.abs(x2 - x1) * 0.15; // arc upward
              const thickness = Math.max(0.8, Math.min(6, (d.value || 1) * 0.15)) / mapScale;
              lg.append('path')
                .attr('d', `M${x1},${y1} Q${mx},${my} ${x2},${y2}`)
                .attr('stroke', d.color || PALETTE[i % PALETTE.length])
                .attr('stroke-width', thickness)
                .attr('fill', 'none').attr('stroke-opacity', 0).attr('stroke-linecap', 'round')
                .transition().duration(700).delay(i * 60)
                .attr('stroke-opacity', 0.7);
            });
          }

          // ── Heatmap density layer ───────────────────────────────────────
          if (layer.type === 'heatmap' && Array.isArray(layer.data)) {
            const cr = layer.colorRange || ['rgba(0,0,255,0)', 'rgba(255,0,0,0.6)'];
            const maxVal = d3.max(layer.data, d => d.value) || 1;
            const radius = (layer.radius || 20) / mapScale;
            layer.data.forEach(d => {
              const [px, py] = _geoProject(d.lat, d.lng, vbW, vbH);
              const intensity = (d.value || 0) / maxVal;
              const defs = svg.select('defs').empty() ? svg.append('defs') : svg.select('defs');
              const gradId = `hg-${li}-${px.toFixed(0)}-${py.toFixed(0)}`;
              const grad = defs.append('radialGradient').attr('id', gradId);
              grad.append('stop').attr('offset', '0%').attr('stop-color', cr[1] || '#ff0000').attr('stop-opacity', intensity);
              grad.append('stop').attr('offset', '100%').attr('stop-color', cr[0] || '#0000ff').attr('stop-opacity', 0);
              lg.append('circle')
                .attr('cx', px).attr('cy', py).attr('r', radius)
                .attr('fill', `url(#${gradId})`).attr('pointer-events', 'none');
            });
          }
        });

        // Re-draw base map borders on top if there are overlay layers
        if (layers.length > 1 || layers[0]?.type !== 'fill') {
          const hasFill = layers.some(l => l.type === 'fill');
          if (!hasFill) {
            const borderG = root.append('g');
            pathEls.forEach(p => {
              borderG.append('path')
                .attr('d', p.getAttribute('d'))
                .attr('fill', '#1e293b').attr('fill-opacity', 0.3)
                .attr('stroke', '#334155').attr('stroke-width', 0.5 / mapScale);
            });
          }
        }
      });

  }, [spec]);

  return (
    <div ref={ref} className="chart-canvas" style={{ position: 'relative' }}>
      {tooltip && (
        <div style={{
          position: 'fixed', left: tooltip.x + 10, top: tooltip.y - 30,
          background: '#1e293b', color: '#e2e8f0', padding: '4px 10px',
          borderRadius: 4, fontSize: 12, pointerEvents: 'none', zIndex: 999,
          border: '1px solid #334155',
        }}>
          <strong>{tooltip.label}</strong>: {formatValue(tooltip.value)}
        </div>
      )}
    </div>
  );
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
        <pre>{`"type": "bar"         — animated bar chart
"type": "racingbar"   — racing bar with play/pause
"type": "voronoi"     — animated Voronoi tessellation
"type": "heatmap"     — colour-coded matrix
"type": "gauge"       — radial KPI dial
"type": "funnel"      — conversion funnel
"type": "bubble"      — scatter with bubble sizes
"type": "sankey"      — flow / Sankey diagram
"type": "choropleth"  — coloured region map
"type": "line"        — multi-series line chart
"type": "pie"         — pie chart ("donut" also works)
"type": "stackedbar"  — grouped or stacked bars
"type": "radar"       — spider / radar polygon
"type": "treemap"     — nested rectangles
"type": "kpi"         — big number with trend
"type": "pictorial"   — isotype bar with stacked icons
"type": "post"        — social post: question, answer, chart, source`}</pre>
      </div>
    );
  }

  if (spec.type === 'post') {
    return (
      <div className="chart-preview-wrap post-preview-wrap">
        <PostCard spec={spec} />
      </div>
    );
  }

  const st = resolveStyle(spec?.style);

  return (
    <div className="chart-preview-wrap">
      {spec.title && (
        <div className="chart-title" style={{
          fontSize: st.titleSize,
          color: st.titleColor,
          fontWeight: st.titleWeight,
          fontFamily: st.fontFamily !== 'inherit' ? st.fontFamily : undefined,
        }}>{spec.title}</div>
      )}

      {spec.type === 'bar'        && <BarChart       spec={spec} />}
      {spec.type === 'racingbar'  && <RacingBar      spec={spec} />}
      {spec.type === 'voronoi'    && <VoronoiChart   spec={spec} />}
      {spec.type === 'heatmap'    && <HeatmapChart   spec={spec} />}
      {spec.type === 'gauge'      && <GaugeChart     spec={spec} />}
      {spec.type === 'funnel'     && <FunnelChart    spec={spec} />}
      {spec.type === 'bubble'     && <BubbleChart    spec={spec} />}
      {spec.type === 'sankey'     && <SankeyChart    spec={spec} />}
      {spec.type === 'choropleth' && <ChoroplethChart spec={spec} />}
      {spec.type === 'line'       && <LineChart      spec={spec} />}
      {(spec.type === 'pie' || spec.type === 'donut') && <PieChart spec={{ ...spec, donut: spec.type === 'donut' || spec.donut }} />}
      {spec.type === 'stackedbar' && <StackedBarChart spec={spec} />}
      {spec.type === 'radar'      && <RadarChart     spec={spec} />}
      {spec.type === 'treemap'    && <TreemapChart   spec={spec} />}
      {spec.type === 'kpi'        && <KpiChart       spec={spec} />}
      {spec.type === 'pictorial'  && <PictorialChart spec={spec} />}

      {/* ── Interactive simulation types ──────────────────────────────── */}
      {spec.type === 'queuing'        && <QueueingChart   spec={spec} />}
      {spec.type === 'montecarlo-pi'  && <MonteCarloChart spec={spec} />}
      {spec.type === 'burnrate'       && <BurnRateChart   spec={spec} />}
      {spec.type === 'sir'            && <SIRChart        spec={spec} />}

      {!['post','bar','racingbar','voronoi','heatmap','gauge','funnel','bubble','sankey','choropleth','line','pie','donut','stackedbar','radar','treemap','kpi','pictorial','queuing','montecarlo-pi','burnrate','sir'].includes(spec.type) && (
        <div className="chart-error">
          Unknown type: <code>{spec.type}</code>.
        </div>
      )}
    </div>
  );
}
