/**
 * SimCharts — interactive educational simulations for Render Studio
 *
 * These are chart spec types (rendered via .chart files) that provide
 * live, interactive simulations for classroom and self-study use.
 *
 * Types:
 *   queuing       — M/M/c queue (restaurant / bank / call centre)
 *   montecarlo-pi — Monte Carlo estimation of π
 *   burnrate      — Startup cash burn & runway projection
 *   sir           — SIR epidemic compartment model
 */

import { useRef, useEffect, useState, useCallback } from 'react';
import * as d3 from 'd3';

// ── Shared UI ─────────────────────────────────────────────────────────────────

function SimBtn({ children, onClick, title }) {
  return (
    <button
      type="button"
      className="sim-btn"
      onMouseDown={(e) => { e.preventDefault(); onClick(); }}
      title={title}
    >
      {children}
    </button>
  );
}

function SimSlider({ label, value, min, max, step = 1, onChange, fmt }) {
  const display = fmt ? fmt(value) : value;
  const handleChange = (e) => {
    const raw = e.target.value;
    onChange(step % 1 !== 0 ? parseFloat(raw) : parseInt(raw, 10));
  };
  return (
    <label className="sim-slider-wrap">
      <span className="sim-slider-label">{label}</span>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={handleChange}
        className="sim-slider"
      />
      <span className="sim-slider-val">{display}</span>
    </label>
  );
}

function SimKV({ label, value, highlight }) {
  return (
    <div className="sim-kv">
      <div className="sim-kv-val" style={highlight ? { color: highlight } : undefined}>
        {value}
      </div>
      <div className="sim-kv-label">{label}</div>
    </div>
  );
}

// ── M/M/c Queuing Simulation ──────────────────────────────────────────────────

function expRandom(mean) {
  // Exponential random variable: E[X] = mean
  return -Math.log(1 - Math.random()) * mean;
}

const Q_W = 700, Q_H = 260;
const ARRIVAL_X   = 44;
const QUEUE_X_END = 385;
const QUEUE_Y     = 130;
const SERVER_CX   = 510;
const ENTITY_R    = 8;
const Q_SPACING   = 20;
const MAX_QUEUE   = 16;

function serverYPositions(c) {
  // Space c servers evenly, max spacing 50px
  const spacing = c > 1 ? Math.min(50, 160 / (c - 1)) : 0;
  const totalH  = (c - 1) * spacing;
  const startY  = Q_H / 2 - totalH / 2;
  return Array.from({ length: c }, (_, i) => startY + i * spacing);
}

export function QueueingChart({ spec }) {
  const canvasRef  = useRef(null);
  const simRef     = useRef(null);
  const rafRef     = useRef(null);
  const lastTRef   = useRef(null);
  const runningRef = useRef(true);
  const paramsRef  = useRef(null);

  const [params, setParams] = useState({
    servers:     Math.max(1, Math.min(8, spec?.servers ?? 3)),
    arrivalRate: spec?.arrivalRate ?? 10,
    serviceRate: spec?.serviceRate ?? 5,
    speed:       10,
  });
  const [running, setRunning] = useState(true);
  const [metrics, setMetrics] = useState({ lq: 0, wq: '0.00', served: 0, clock: '0.0' });

  // Keep refs in sync
  useEffect(() => { paramsRef.current = params; }, [params]);
  useEffect(() => { runningRef.current = running; }, [running]);

  const buildSim = useCallback((p) => {
    const ys = serverYPositions(p.servers);
    return {
      clock:       0,
      nextArrival: expRandom(1 / p.arrivalRate),
      queue:       [],
      servers:     ys.map(y => ({ busy: false, entity: null, finishTime: 0, y })),
      entities:    [],
      nextId:      0,
      stats:       { served: 0, totalWait: 0 },
      tick:        0,
    };
  }, []);

  useEffect(() => {
    simRef.current = buildSim(params);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    // ── Draw one frame ─────────────────────────────────────────────────────
    function draw() {
      const sim = simRef.current;
      const p   = paramsRef.current;
      if (!sim || !p) return;

      ctx.clearRect(0, 0, Q_W, Q_H);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, Q_W, Q_H);

      // Zone separator lines
      ctx.strokeStyle = '#1e3a5f';
      ctx.lineWidth   = 1;
      ctx.setLineDash([4, 4]);
      [[95, 28, 95, Q_H - 8], [430, 28, 430, Q_H - 8], [590, 28, 590, Q_H - 8]].forEach(([x1,y1,x2,y2]) => {
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      });
      ctx.setLineDash([]);

      // Zone labels
      ctx.font      = '10px monospace';
      ctx.fillStyle = '#475569';
      ctx.textAlign = 'center';
      ctx.fillText('ARRIVALS', 47, 18);
      ctx.fillText('QUEUE',    262, 18);
      ctx.fillText('SERVERS',  510, 18);
      ctx.fillText('EXIT',     640, 18);

      // Queue count badge
      if (sim.queue.length > 0) {
        ctx.fillStyle = '#3b82f6';
        ctx.font      = '11px monospace';
        ctx.fillText(`${sim.queue.length} waiting`, 262, Q_H - 10);
      }

      // Server boxes
      const bw = 54, bh = 32;
      sim.servers.forEach((srv, i) => {
        const bx = SERVER_CX - bw / 2;
        const by = srv.y - bh / 2;
        ctx.fillStyle   = srv.busy ? '#064e3b' : '#1e293b';
        ctx.strokeStyle = srv.busy ? '#10b981' : '#334155';
        ctx.lineWidth   = srv.busy ? 2 : 1;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = srv.busy ? '#10b981' : '#475569';
        ctx.font      = '9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`S${i + 1}`, SERVER_CX, srv.y + 3.5);
      });

      // Entities
      sim.entities.forEach(e => {
        ctx.globalAlpha = e.alpha ?? 1;
        ctx.beginPath();
        ctx.arc(e.x, e.y, ENTITY_R, 0, Math.PI * 2);
        ctx.fillStyle = e.state === 'serving' ? '#10b981' : '#3b82f6';
        ctx.fill();
        ctx.globalAlpha = 1;
      });

      // Blinking arrival indicator
      if (Math.sin(Date.now() / 280) > 0) {
        ctx.beginPath();
        ctx.arc(ARRIVAL_X, QUEUE_Y, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#64748b';
        ctx.fill();
      }
    }

    // ── Advance simulation by dtMs real milliseconds ───────────────────────
    function advance(dtMs) {
      const p   = paramsRef.current;
      const sim = simRef.current;
      if (!sim || !p) return;

      const dtSim = (dtMs / 1000) * p.speed;
      sim.clock += dtSim;
      sim.tick  += dtSim;

      // Reconcile server count if slider changed
      const ys = serverYPositions(p.servers);
      while (sim.servers.length < p.servers) {
        sim.servers.push({ busy: false, entity: null, finishTime: 0, y: ys[sim.servers.length] });
      }
      while (sim.servers.length > p.servers) {
        const removed = sim.servers.pop();
        if (removed.busy && removed.entity) {
          removed.entity.state = 'queuing';
          sim.queue.unshift(removed.entity);
        }
      }
      sim.servers.forEach((srv, i) => { srv.y = ys[i]; });

      // Arrivals (capped so queue stays manageable)
      while (sim.nextArrival <= sim.clock && sim.queue.length < MAX_QUEUE) {
        const entity = {
          id:          sim.nextId++,
          state:       'arriving',
          x:           ARRIVAL_X,
          y:           QUEUE_Y + (Math.random() - 0.5) * 50,
          tx:          QUEUE_X_END - sim.queue.length * Q_SPACING,
          ty:          QUEUE_Y,
          alpha:       1,
          arrivalTime: sim.nextArrival,
          serviceStart: null,
        };
        sim.entities.push(entity);
        sim.queue.push(entity);
        sim.nextArrival += expRandom(1 / p.arrivalRate);
      }
      // Advance next arrival past current clock if queue is full
      if (sim.nextArrival <= sim.clock) {
        sim.nextArrival = sim.clock + expRandom(1 / p.arrivalRate);
      }

      // Complete finished services
      for (const srv of sim.servers) {
        if (srv.busy && srv.finishTime <= sim.clock) {
          const e = srv.entity;
          e.state = 'leaving';
          e.tx    = Q_W + 30;
          e.ty    = srv.y;
          srv.busy   = false;
          srv.entity = null;
          sim.stats.served++;
          if (e.serviceStart !== null) {
            sim.stats.totalWait += Math.max(0, e.serviceStart - e.arrivalTime);
          }
        }
      }

      // Assign queue to free servers
      for (const srv of sim.servers) {
        if (!srv.busy && sim.queue.length > 0) {
          const e = sim.queue.shift();
          e.state       = 'serving';
          e.serviceStart = sim.clock;
          const svcTime  = expRandom(1 / p.serviceRate);
          srv.busy       = true;
          srv.entity     = e;
          srv.finishTime = sim.clock + svcTime;
          e.tx = SERVER_CX;
          e.ty = srv.y;
        }
      }

      // Update queue visual targets (front of queue is closest to servers)
      sim.queue.forEach((e, i) => {
        e.state = 'queuing';
        e.tx    = QUEUE_X_END - i * Q_SPACING;
        e.ty    = QUEUE_Y;
      });

      // Periodic metrics update (every 1 sim-minute)
      if (sim.tick >= 1) {
        sim.tick = 0;
        const wq = sim.stats.served > 0
          ? (sim.stats.totalWait / sim.stats.served).toFixed(2)
          : '0.00';
        setMetrics({
          lq:    sim.queue.length,
          wq,
          served: sim.stats.served,
          clock:  sim.clock.toFixed(1),
        });
      }
    }

    // ── RAF loop ───────────────────────────────────────────────────────────
    function loop(ts) {
      const dt = lastTRef.current ? Math.min(ts - lastTRef.current, 100) : 16;
      lastTRef.current = ts;

      if (runningRef.current) advance(dt);

      // Smooth entity positions
      const sim = simRef.current;
      if (sim) {
        sim.entities.forEach(e => {
          e.x += (e.tx - e.x) * 0.14;
          e.y += (e.ty - e.y) * 0.14;
          if (e.state === 'leaving') e.alpha = Math.max(0, (e.alpha ?? 1) - 0.022);
        });
        sim.entities = sim.entities.filter(e =>
          !(e.state === 'leaving' && (e.x > Q_W + 15 || e.alpha <= 0))
        );
      }

      draw();
      rafRef.current = requestAnimationFrame(loop);
    }

    rafRef.current = requestAnimationFrame(loop);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // mount once — params changes go through refs

  const reset = () => {
    simRef.current  = buildSim(paramsRef.current);
    lastTRef.current = null;
    setMetrics({ lq: 0, wq: '0.00', served: 0, clock: '0.0' });
  };

  const p   = params;
  const rho = p.arrivalRate / (p.servers * p.serviceRate);
  const stable = rho < 1;

  return (
    <div className="sim-wrap">
      <canvas ref={canvasRef} width={Q_W} height={Q_H} className="sim-canvas" />

      <div className="sim-controls">
        <SimBtn onClick={() => setRunning(r => !r)} title={running ? 'Pause' : 'Resume'}>
          {running ? '⏸ Pause' : '▶ Play'}
        </SimBtn>
        <SimBtn onClick={reset} title="Reset">↺ Reset</SimBtn>
        <span className="sim-sep" />
        <SimSlider label="λ arrivals/min" value={p.arrivalRate} min={1} max={30}
          onChange={v => setParams(x => ({ ...x, arrivalRate: v }))} />
        <SimSlider label="μ service/min"  value={p.serviceRate} min={1} max={20}
          onChange={v => setParams(x => ({ ...x, serviceRate: v }))} />
        <SimSlider label="c servers"      value={p.servers}     min={1} max={6}
          onChange={v => setParams(x => ({ ...x, servers: v }))} />
        <SimSlider label="speed" value={p.speed} min={1} max={60} fmt={v => `${v}×`}
          onChange={v => setParams(x => ({ ...x, speed: v }))} />
      </div>

      <div className="sim-metrics">
        <SimKV label="Utilisation ρ = λ/(cμ)"
          value={`${(Math.min(rho, 0.999) * 100).toFixed(0)}%`}
          highlight={stable ? '#10b981' : '#ef4444'} />
        <SimKV label={stable ? 'Queue stable' : '⚠ Queue unstable'}
          value={`ρ = ${rho.toFixed(2)}`}
          highlight={stable ? '#10b981' : '#ef4444'} />
        <SimKV label="Queue length Lq"    value={metrics.lq} />
        <SimKV label="Avg wait Wq (min)"  value={metrics.wq} />
        <SimKV label="Served"             value={metrics.served} />
        <SimKV label="Sim clock (min)"    value={metrics.clock} />
      </div>

      <div className="sim-theory-note">
        M/M/{p.servers} queue · Little's Law: L = λW ·{' '}
        {stable
          ? `theoretical Wq ≈ ${theoreticalWq(p.arrivalRate, p.serviceRate, p.servers).toFixed(2)} min`
          : 'queue will grow without bound'}
      </div>
    </div>
  );
}

// Erlang C probability (M/M/c)
function erlangC(c, rho) {
  if (rho >= 1) return 1;
  let sum = 0;
  let fact = 1;
  for (let k = 0; k < c; k++) {
    if (k > 0) fact *= k;
    sum += Math.pow(c * rho, k) / fact;
  }
  fact *= c;
  const term = Math.pow(c * rho, c) / (fact * (1 - rho));
  return term / (sum + term);
}

function theoreticalWq(lambda, mu, c) {
  const rho = lambda / (c * mu);
  if (rho >= 1) return Infinity;
  const C = erlangC(c, rho);
  return C / (c * mu * (1 - rho)) + 0; // Wq = Cq/lambda, Cq = C*rho/(1-rho)
  // Actually: Wq = C(c,rho)/(c*mu*(1-rho)) then / lambda... let me fix
}

// Corrected theoretical Wq
function _theoreticalWq(lambda, mu, c) {
  const rho = lambda / (c * mu);
  if (rho >= 1) return Infinity;
  const C  = erlangC(c, rho);
  const Lq = C * rho / (1 - rho);
  return Lq / lambda;
}

// Override with corrected version
QueueingChart.displayName = 'QueueingChart';
const _origRender = QueueingChart;
// (theoreticalWq is used in JSX above — patching inline)
function theoreticalWq(lambda, mu, c) { return _theoreticalWq(lambda, mu, c); }


// ── Monte Carlo π ─────────────────────────────────────────────────────────────

const MC_SIZE = 300;
const MC_R    = 138;
const MC_CX   = MC_SIZE / 2;
const MC_CY   = MC_SIZE / 2;
const MC_MAX  = 6000;

export function MonteCarloChart({ spec }) {
  const svgRef     = useRef(null);
  const stateRef   = useRef({ inside: 0, total: 0 });
  const rafRef     = useRef(null);
  const runningRef = useRef(false);
  const speedRef   = useRef(spec?.speed ?? 20);

  const [running, setRunning] = useState(false);
  const [speed,   setSpeed]   = useState(spec?.speed ?? 20);
  const [stats,   setStats]   = useState({ inside: 0, total: 0, pi: '—' });

  useEffect(() => { speedRef.current   = speed;   }, [speed]);
  useEffect(() => { runningRef.current = running; }, [running]);

  // One-time SVG scaffold
  useEffect(() => {
    const svg = d3.select(svgRef.current)
      .attr('width', MC_SIZE).attr('height', MC_SIZE);

    svg.append('rect').attr('width', MC_SIZE).attr('height', MC_SIZE).attr('fill', '#0f172a');
    // Square boundary
    svg.append('rect')
      .attr('x', MC_CX - MC_R).attr('y', MC_CY - MC_R)
      .attr('width', MC_R * 2).attr('height', MC_R * 2)
      .attr('fill', 'none').attr('stroke', '#1e3a5f').attr('stroke-width', 1);
    // Circle
    svg.append('circle')
      .attr('cx', MC_CX).attr('cy', MC_CY).attr('r', MC_R)
      .attr('fill', 'none').attr('stroke', '#334155').attr('stroke-width', 1.5);
    // Points group
    svg.append('g').attr('class', 'mc-pts');

    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, []);

  const addBatch = useCallback(() => {
    const count = speedRef.current;
    const s     = stateRef.current;
    const g     = d3.select(svgRef.current).select('.mc-pts');

    for (let i = 0; i < count; i++) {
      const rx = Math.random() * 2 - 1;
      const ry = Math.random() * 2 - 1;
      const inside = rx * rx + ry * ry <= 1;
      if (inside) s.inside++;
      s.total++;
      g.append('circle')
        .attr('cx', MC_CX + rx * MC_R)
        .attr('cy', MC_CY + ry * MC_R)
        .attr('r', 1.8)
        .attr('fill', inside ? '#60a5fa' : '#f87171')
        .attr('opacity', 0.65);
    }

    // Cap dots at MC_MAX to keep performance
    const pts = g.selectAll('circle');
    if (pts.size() > MC_MAX) {
      pts.filter((d, i) => i < pts.size() - MC_MAX).remove();
    }

    const pi = s.total > 0 ? (4 * s.inside / s.total).toFixed(6) : '—';
    setStats({ inside: s.inside, total: s.total, pi });
  }, []);

  const animate = useCallback(() => {
    if (!runningRef.current) return;
    addBatch();
    rafRef.current = requestAnimationFrame(animate);
  }, [addBatch]);

  useEffect(() => {
    if (running) {
      rafRef.current = requestAnimationFrame(animate);
    } else {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    }
  }, [running, animate]);

  const reset = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    stateRef.current = { inside: 0, total: 0 };
    d3.select(svgRef.current).select('.mc-pts').selectAll('*').remove();
    setStats({ inside: 0, total: 0, pi: '—' });
    setRunning(false);
    runningRef.current = false;
  };

  const piFloat = parseFloat(stats.pi);
  const error   = !isNaN(piFloat) && stats.total > 0
    ? Math.abs((piFloat - Math.PI) / Math.PI * 100).toFixed(3)
    : null;

  return (
    <div className="sim-wrap sim-mc-wrap">
      <div className="sim-mc-layout">
        <svg ref={svgRef} className="sim-canvas" style={{ borderRadius: 6 }} />
        <div className="sim-mc-info">
          <div className="sim-mc-pi">{stats.pi}</div>
          <div className="sim-mc-pilabel">π estimate</div>
          <div className="sim-mc-formula">= 4 × inside / total</div>
          <div className="sim-mc-counts">
            <div><span style={{ color: '#60a5fa' }}>●</span> inside:  {stats.inside.toLocaleString()}</div>
            <div><span style={{ color: '#f87171' }}>●</span> outside: {(stats.total - stats.inside).toLocaleString()}</div>
            <div style={{ color: 'var(--color-dim)', marginTop: 4 }}>total: {stats.total.toLocaleString()}</div>
            {error !== null && (
              <div style={{ marginTop: 6, color: '#94a3b8' }}>error: {error}%</div>
            )}
          </div>
          <div className="sim-mc-truepi">
            π ≈ {Math.PI.toFixed(8)}<br />
            <span style={{ color: 'var(--color-dim)' }}>(true value)</span>
          </div>
        </div>
      </div>

      <div className="sim-controls">
        <SimBtn onClick={() => setRunning(r => !r)}>
          {running ? '⏸ Pause' : '▶ Start'}
        </SimBtn>
        <SimBtn onClick={reset}>↺ Reset</SimBtn>
        <span className="sim-sep" />
        <SimSlider label="points/frame" value={speed} min={1} max={200}
          onChange={v => { setSpeed(v); speedRef.current = v; }} />
      </div>
    </div>
  );
}

// ── Burn Rate / Runway ────────────────────────────────────────────────────────

const BR_W = 620, BR_H = 300;
const BR_M = { top: 36, right: 24, bottom: 54, left: 72 };

function fmtMoney(n) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n}`;
}

function computeRunway(p) {
  const rows = [];
  let cash = p.startCash;
  let rev  = p.monthlyRevenue;
  let runwayMonth = null;

  for (let i = 0; i <= 48; i++) {
    cash += rev - p.monthlyBurn;
    if (cash <= 0 && runwayMonth === null) { runwayMonth = i; }
    rows.push({ month: i, cash: Math.max(0, cash), revenue: rev, burn: p.monthlyBurn });
    rev *= (1 + p.revenueGrowth);
    if (runwayMonth !== null && i > runwayMonth + 4) break;
  }
  return { rows, runwayMonth };
}

export function BurnRateChart({ spec }) {
  const svgRef = useRef(null);

  const [params, setParams] = useState({
    startCash:      spec?.startingCash    ?? 1_000_000,
    monthlyBurn:    spec?.monthlyBurn     ?? 85_000,
    monthlyRevenue: spec?.monthlyRevenue  ?? 20_000,
    revenueGrowth:  spec?.revenueGrowth   ?? 0.08,
  });

  useEffect(() => {
    const { rows, runwayMonth } = computeRunway(params);
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();
    svg.attr('width', BR_W).attr('height', BR_H);

    const iW = BR_W - BR_M.left - BR_M.right;
    const iH = BR_H - BR_M.top  - BR_M.bottom;
    const g  = svg.append('g').attr('transform', `translate(${BR_M.left},${BR_M.top})`);

    g.append('rect').attr('width', iW).attr('height', iH).attr('fill', '#0f172a');

    const xScale = d3.scaleLinear().domain([0, rows.length - 1]).range([0, iW]);
    const maxY   = Math.max(...rows.map(d => d.cash), params.startCash);
    const yScale = d3.scaleLinear().domain([0, maxY * 1.08]).range([iH, 0]);

    // Danger zone shade (last 3 months of runway)
    if (runwayMonth) {
      const x0 = xScale(Math.max(0, runwayMonth - 3));
      g.append('rect')
        .attr('x', x0).attr('y', 0)
        .attr('width', iW - x0).attr('height', iH)
        .attr('fill', '#ef444410');
    }

    // Cash area fill
    const areaFn = d3.area()
      .x(d => xScale(d.month)).y0(iH).y1(d => yScale(d.cash))
      .curve(d3.curveMonotoneX);
    g.append('path').datum(rows).attr('d', areaFn).attr('fill', '#34d39918');

    // Cash balance line
    const cashLine = d3.line()
      .x(d => xScale(d.month)).y(d => yScale(d.cash)).curve(d3.curveMonotoneX);
    g.append('path').datum(rows).attr('d', cashLine)
      .attr('fill', 'none').attr('stroke', '#34d399').attr('stroke-width', 2.5);

    // Revenue line (dashed)
    const revLine = d3.line()
      .x(d => xScale(d.month)).y(d => yScale(d.revenue)).curve(d3.curveMonotoneX);
    g.append('path').datum(rows).attr('d', revLine)
      .attr('fill', 'none').attr('stroke', '#60a5fa')
      .attr('stroke-width', 1.5).attr('stroke-dasharray', '5,3');

    // Burn rate (horizontal dashed)
    g.append('line')
      .attr('x1', 0).attr('x2', iW)
      .attr('y1', yScale(params.monthlyBurn)).attr('y2', yScale(params.monthlyBurn))
      .attr('stroke', '#f87171').attr('stroke-width', 1.5).attr('stroke-dasharray', '4,3');

    // Burn label
    g.append('text').attr('x', 4).attr('y', yScale(params.monthlyBurn) - 4)
      .attr('fill', '#f87171').attr('font-size', '9px').attr('font-family', 'monospace')
      .text(`burn ${fmtMoney(params.monthlyBurn)}/mo`);

    // Runway marker
    if (runwayMonth !== null && runwayMonth < rows.length) {
      const rx = xScale(runwayMonth);
      g.append('line').attr('x1', rx).attr('x2', rx).attr('y1', 0).attr('y2', iH)
        .attr('stroke', '#ef4444').attr('stroke-width', 1.5);
      g.append('text').attr('x', rx - 4).attr('y', 13)
        .attr('text-anchor', 'end').attr('font-size', '10px')
        .attr('fill', '#ef4444').attr('font-family', 'monospace')
        .text(`runway M${runwayMonth}`);
    } else {
      g.append('text').attr('x', iW - 4).attr('y', 13).attr('text-anchor', 'end')
        .attr('font-size', '10px').attr('fill', '#34d399').attr('font-family', 'monospace')
        .text('cash flow positive ✓');
    }

    // Axes
    const xG = g.append('g').attr('transform', `translate(0,${iH})`)
      .call(d3.axisBottom(xScale).ticks(Math.min(rows.length, 12)).tickFormat(d => `M${d}`));
    xG.selectAll('text').attr('fill', '#64748b').attr('font-size', '9px');
    xG.selectAll('line,path').attr('stroke', '#334155');

    const yG = g.append('g').call(d3.axisLeft(yScale).ticks(5).tickFormat(d => fmtMoney(d)));
    yG.selectAll('text').attr('fill', '#64748b').attr('font-size', '9px');
    yG.selectAll('line,path').attr('stroke', '#334155');

    // Legend
    const legend = [
      { label: 'Cash balance',   color: '#34d399', dash: null  },
      { label: 'Monthly revenue',color: '#60a5fa', dash: '5,3' },
      { label: 'Monthly burn',   color: '#f87171', dash: '4,3' },
    ];
    legend.forEach(({ label, color, dash }, i) => {
      const lx = BR_M.left + i * 170;
      svg.append('line').attr('x1', lx).attr('x2', lx + 22)
        .attr('y1', BR_H - 10).attr('y2', BR_H - 10)
        .attr('stroke', color).attr('stroke-width', 2)
        .attr('stroke-dasharray', dash ?? null);
      svg.append('text').attr('x', lx + 26).attr('y', BR_H - 6)
        .attr('fill', '#64748b').attr('font-size', '10px').text(label);
    });
  }, [params]);

  const { runwayMonth } = computeRunway(params);
  const netBurn = params.monthlyBurn - params.monthlyRevenue;

  return (
    <div className="sim-wrap">
      <svg ref={svgRef} className="sim-canvas" />

      <div className="sim-controls sim-burn-controls">
        <SimSlider label="Starting cash"    value={params.startCash}
          min={100_000} max={10_000_000} step={50_000} fmt={fmtMoney}
          onChange={v => setParams(p => ({ ...p, startCash: v }))} />
        <SimSlider label="Monthly burn"     value={params.monthlyBurn}
          min={10_000} max={500_000} step={5_000} fmt={fmtMoney}
          onChange={v => setParams(p => ({ ...p, monthlyBurn: v }))} />
        <SimSlider label="Monthly revenue"  value={params.monthlyRevenue}
          min={0} max={500_000} step={5_000} fmt={fmtMoney}
          onChange={v => setParams(p => ({ ...p, monthlyRevenue: v }))} />
        <SimSlider label="Revenue growth"   value={params.revenueGrowth}
          min={0} max={0.3} step={0.01} fmt={v => `${(v * 100).toFixed(0)}%/mo`}
          onChange={v => setParams(p => ({ ...p, revenueGrowth: v }))} />
      </div>

      <div className="sim-metrics">
        <SimKV label="Runway"
          value={runwayMonth !== null ? `Month ${runwayMonth}` : 'Cash positive'}
          highlight={runwayMonth !== null
            ? (runwayMonth < 6 ? '#ef4444' : runwayMonth < 12 ? '#f59e0b' : '#10b981')
            : '#10b981'} />
        <SimKV label="Net burn/mo" value={fmtMoney(netBurn)}
          highlight={netBurn > 0 ? '#f87171' : '#10b981'} />
        <SimKV label="Starting cash" value={fmtMoney(params.startCash)} />
      </div>
    </div>
  );
}

// ── SIR Epidemic Model ────────────────────────────────────────────────────────

const SIR_W = 620, SIR_H = 280;
const SIR_M = { top: 36, right: 24, bottom: 54, left: 60 };

function simulateSIR(p) {
  const N = p.population;
  let S = N - p.infected0, I = p.infected0, R = 0;
  const data = [{ day: 0, S, I, R }];

  for (let d = 1; d <= 500; d++) {
    const newI = p.beta * S * I / N;
    const newR = p.gamma * I;
    S = Math.max(0, S - newI);
    I = Math.max(0, I + newI - newR);
    R = Math.min(N, R + newR);
    data.push({ day: d, S, I, R });
    if (I < 0.5) break;
  }
  return data;
}

export function SIRChart({ spec }) {
  const svgRef = useRef(null);

  const [params, setParams] = useState({
    population: spec?.population ?? 10_000,
    infected0:  spec?.infected0  ?? 10,
    beta:       spec?.beta       ?? 0.3,
    gamma:      spec?.gamma      ?? 0.1,
  });

  useEffect(() => {
    const data = simulateSIR(params);
    const svg  = d3.select(svgRef.current);
    svg.selectAll('*').remove();
    svg.attr('width', SIR_W).attr('height', SIR_H);

    const iW = SIR_W - SIR_M.left - SIR_M.right;
    const iH = SIR_H - SIR_M.top  - SIR_M.bottom;
    const g  = svg.append('g').attr('transform', `translate(${SIR_M.left},${SIR_M.top})`);

    g.append('rect').attr('width', iW).attr('height', iH).attr('fill', '#0f172a');

    const xScale = d3.scaleLinear().domain([0, data.length - 1]).range([0, iW]);
    const yScale = d3.scaleLinear().domain([0, params.population]).range([iH, 0]);

    const series = [
      { key: 'S', color: '#60a5fa', label: 'Susceptible' },
      { key: 'I', color: '#f87171', label: 'Infected'    },
      { key: 'R', color: '#34d399', label: 'Recovered'   },
    ];

    series.forEach(({ key, color }) => {
      const line = d3.line()
        .x(d => xScale(d.day)).y(d => yScale(d[key]))
        .curve(d3.curveBasis);
      g.append('path').datum(data).attr('d', line)
        .attr('fill', 'none').attr('stroke', color).attr('stroke-width', 2.5);
    });

    // R₀ annotation
    const R0      = (params.beta / params.gamma).toFixed(2);
    const epidemic = parseFloat(R0) >= 1;
    g.append('text').attr('x', 8).attr('y', 14)
      .attr('fill', epidemic ? '#f87171' : '#34d399')
      .attr('font-size', '11px').attr('font-family', 'monospace')
      .text(`R₀ = β/γ = ${R0}  ${epidemic ? '▲ epidemic' : '✓ contained'}`);

    // Peak infected marker
    const peak = data.reduce((a, b) => a.I > b.I ? a : b);
    g.append('line')
      .attr('x1', xScale(peak.day)).attr('x2', xScale(peak.day))
      .attr('y1', 0).attr('y2', iH)
      .attr('stroke', '#f8717138').attr('stroke-dasharray', '3,3');
    g.append('text')
      .attr('x', xScale(peak.day) + 3).attr('y', yScale(peak.I) - 5)
      .attr('fill', '#f87171').attr('font-size', '9px').attr('font-family', 'monospace')
      .text(`peak ${((peak.I / params.population) * 100).toFixed(1)}%`);

    // Axes
    const xG = g.append('g').attr('transform', `translate(0,${iH})`)
      .call(d3.axisBottom(xScale).ticks(8).tickFormat(d => `Day ${d}`));
    xG.selectAll('text').attr('fill', '#64748b').attr('font-size', '9px');
    xG.selectAll('line,path').attr('stroke', '#334155');

    const yG = g.append('g').call(d3.axisLeft(yScale).ticks(5).tickFormat(d3.format('.2s')));
    yG.selectAll('text').attr('fill', '#64748b').attr('font-size', '9px');
    yG.selectAll('line,path').attr('stroke', '#334155');

    // Legend
    series.forEach(({ label, color }, i) => {
      const lx = SIR_M.left + i * 155;
      svg.append('line').attr('x1', lx).attr('x2', lx + 20)
        .attr('y1', SIR_H - 10).attr('y2', SIR_H - 10)
        .attr('stroke', color).attr('stroke-width', 2);
      svg.append('text').attr('x', lx + 24).attr('y', SIR_H - 6)
        .attr('fill', '#64748b').attr('font-size', '10px').text(label);
    });
  }, [params]);

  const R0       = (params.beta / params.gamma).toFixed(2);
  const herd     = Math.max(0, 1 - 1 / parseFloat(R0));
  const epidemic = parseFloat(R0) >= 1;

  return (
    <div className="sim-wrap">
      <svg ref={svgRef} className="sim-canvas" />

      <div className="sim-controls">
        <SimSlider label="Population N"     value={params.population}
          min={1_000} max={100_000} step={1_000} fmt={v => v.toLocaleString()}
          onChange={v => setParams(p => ({ ...p, population: v }))} />
        <SimSlider label="Initial infected" value={params.infected0}
          min={1} max={500}
          onChange={v => setParams(p => ({ ...p, infected0: v }))} />
        <SimSlider label="β transmission"   value={params.beta}
          min={0.01} max={1} step={0.01} fmt={v => v.toFixed(2)}
          onChange={v => setParams(p => ({ ...p, beta: v }))} />
        <SimSlider label="γ recovery rate"  value={params.gamma}
          min={0.01} max={0.5} step={0.01} fmt={v => v.toFixed(2)}
          onChange={v => setParams(p => ({ ...p, gamma: v }))} />
      </div>

      <div className="sim-metrics">
        <SimKV label="R₀ = β / γ" value={R0}
          highlight={epidemic ? '#f87171' : '#34d399'} />
        <SimKV label="Herd immunity threshold"
          value={`${(herd * 100).toFixed(0)}% vaccinated`}
          highlight={epidemic ? '#f59e0b' : '#34d399'} />
      </div>
    </div>
  );
}
