/**
 * FlowPreview.jsx — Animated flowchart renderer
 *
 * Renders a `.flow` JSON spec as an animated SVG.
 * Nodes stagger-fade in; edges draw sequentially via stroke-dashoffset.
 *
 * Spec format:
 * {
 *   "title": "...",          // optional
 *   "direction": "LR"|"TD", // default "LR"
 *   "nodes": [
 *     { "id": "a", "label": "Start", "shape": "oval", "color": "#4ade80" }
 *   ],
 *   "edges": [
 *     { "from": "a", "to": "b", "label": "" }
 *   ]
 * }
 */
import { useMemo, useState, useCallback } from 'react';

// ── Layout constants ───────────────────────────────────────────────────────────

const H_GAP   = 110;  // gap between columns (LR) or rows (TD)
const V_GAP   = 55;   // gap between nodes within a column/row
const PADDING = 60;

const SHAPE_DIMS = {
  oval:     { w: 110, h: 40  },
  diamond:  { w: 110, h: 58  },
  roundrect:{ w: 130, h: 44  },
  rect:     { w: 130, h: 44  },
};

function shapeName(s) {
  if (!s) return 'rect';
  const v = s.toLowerCase();
  if (v === 'oval' || v === 'ellipse' || v === 'circle') return 'oval';
  if (v === 'diamond' || v === 'decision' || v === 'rhombus') return 'diamond';
  if (v === 'roundrect' || v === 'process' || v === 'step') return 'roundrect';
  return 'rect';
}

function dimOf(node) {
  return SHAPE_DIMS[shapeName(node.shape)] ?? SHAPE_DIMS.rect;
}

// ── Graph layout ───────────────────────────────────────────────────────────────

function assignLevels(nodes, edges) {
  const ids = new Set(nodes.map(n => n.id));
  const inDeg = {};
  const adj   = {};
  for (const n of nodes) { inDeg[n.id] = 0; adj[n.id] = []; }
  for (const e of edges) {
    if (ids.has(e.from) && ids.has(e.to) && e.from !== e.to) {
      adj[e.from].push(e.to);
      inDeg[e.to]++;
    }
  }

  const lvl   = {};
  const queue = nodes.filter(n => inDeg[n.id] === 0).map(n => n.id);
  for (const id of queue) lvl[id] = 0;

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    for (const nxt of adj[cur]) {
      const newLvl = (lvl[cur] ?? 0) + 1;
      if (!(nxt in lvl) || lvl[nxt] < newLvl) {
        lvl[nxt] = newLvl;
        queue.push(nxt);
      }
    }
  }
  for (const n of nodes) if (!(n.id in lvl)) lvl[n.id] = 0;
  return lvl;
}

function computeLayout(nodes, edges, direction) {
  const levelMap = assignLevels(nodes, edges);
  const byLevel  = {};
  for (const n of nodes) {
    const l = levelMap[n.id] ?? 0;
    (byLevel[l] = byLevel[l] ?? []).push(n);
  }

  const levels   = Object.keys(byLevel).map(Number).sort((a, b) => a - b);
  const positions = {};

  if (direction === 'TD') {
    const maxCount = Math.max(...levels.map(l => byLevel[l].length));
    for (const l of levels) {
      const nodes_l = byLevel[l];
      const y = PADDING + l * (44 + 80);
      const slotW = maxCount * (130 + H_GAP) - H_GAP;
      const rowW  = nodes_l.length * (130 + H_GAP) - H_GAP;
      const startX = PADDING + (slotW - rowW) / 2;
      nodes_l.forEach((n, i) => {
        const d = dimOf(n);
        positions[n.id] = {
          x: startX + i * (130 + H_GAP) + (130 - d.w) / 2,
          y: y + (44 - d.h) / 2,
        };
      });
    }
  } else {
    // LR
    const maxCount = Math.max(...levels.map(l => byLevel[l].length));
    for (const l of levels) {
      const nodes_l = byLevel[l];
      const x = PADDING + l * (130 + H_GAP);
      const slotH = maxCount * (44 + V_GAP) - V_GAP;
      const colH  = nodes_l.length * (44 + V_GAP) - V_GAP;
      const startY = PADDING + (slotH - colH) / 2;
      nodes_l.forEach((n, i) => {
        const d = dimOf(n);
        positions[n.id] = {
          x: x + (130 - d.w) / 2,
          y: startY + i * (44 + V_GAP) + (44 - d.h) / 2,
        };
      });
    }
  }

  return positions;
}

// ── Edge path ──────────────────────────────────────────────────────────────────

function edgePath(srcId, tgtId, positions, nodes, direction) {
  const srcNode = nodes.find(n => n.id === srcId);
  const tgtNode = nodes.find(n => n.id === tgtId);
  if (!srcNode || !tgtNode) return '';

  const sp   = positions[srcId];
  const tp   = positions[tgtId];
  const sdim = dimOf(srcNode);
  const tdim = dimOf(tgtNode);

  const levelMap = assignLevels(nodes, []);  // just for reference
  const isBack = (sp?.x ?? 0) >= (tp?.x ?? 0) && direction === 'LR';

  if (direction === 'LR') {
    const sx = sp.x + sdim.w;
    const sy = sp.y + sdim.h / 2;
    const tx = tp.x;
    const ty = tp.y + tdim.h / 2;

    if (isBack) {
      const detourY = Math.max(sp.y + sdim.h, tp.y + tdim.h) + 30;
      return `M ${sx} ${sy} L ${sx + 15} ${sy} L ${sx + 15} ${detourY} L ${tx - 15} ${detourY} L ${tx - 15} ${ty} L ${tx} ${ty}`;
    }

    const mx = (sx + tx) / 2;
    return `M ${sx} ${sy} C ${mx} ${sy} ${mx} ${ty} ${tx} ${ty}`;
  } else {
    const sx = sp.x + sdim.w / 2;
    const sy = sp.y + sdim.h;
    const tx = tp.x + tdim.w / 2;
    const ty = tp.y;

    const isUp = sy >= ty;
    if (isUp) {
      const detourX = Math.max(sp.x + sdim.w, tp.x + tdim.w) + 30;
      return `M ${sx} ${sy} L ${sx} ${sy + 15} L ${detourX} ${sy + 15} L ${detourX} ${ty - 15} L ${tx} ${ty - 15} L ${tx} ${ty}`;
    }

    const my = (sy + ty) / 2;
    return `M ${sx} ${sy} C ${sx} ${my} ${tx} ${my} ${tx} ${ty}`;
  }
}

// ── Node SVG shape ─────────────────────────────────────────────────────────────

const DARK_TEXT  = '#fff';
const LIGHT_TEXT = '#1e293b';
const DEFAULT_COLORS = ['#3b82f6','#8b5cf6','#06b6d4','#10b981','#f59e0b','#ef4444','#ec4899'];

function NodeShape({ node, pos, color, textCol }) {
  const d  = dimOf(node);
  const cx = pos.x + d.w / 2;
  const cy = pos.y + d.h / 2;
  const s  = shapeName(node.shape);

  const fill   = color;
  const stroke = 'none';

  const label = (
    <text
      x={cx} y={cy}
      textAnchor="middle" dominantBaseline="central"
      fill={textCol}
      fontSize="11.5"
      fontWeight="600"
      fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
      style={{ pointerEvents: 'none', userSelect: 'none' }}
    >
      {node.label}
    </text>
  );

  if (s === 'oval') {
    return (
      <g>
        <ellipse cx={cx} cy={cy} rx={d.w / 2} ry={d.h / 2} fill={fill} stroke={stroke} />
        {label}
      </g>
    );
  }
  if (s === 'diamond') {
    const pts = `${cx},${pos.y} ${pos.x + d.w},${cy} ${cx},${pos.y + d.h} ${pos.x},${cy}`;
    return (
      <g>
        <polygon points={pts} fill={fill} stroke={stroke} />
        {label}
      </g>
    );
  }
  if (s === 'roundrect') {
    return (
      <g>
        <rect x={pos.x} y={pos.y} width={d.w} height={d.h} rx={10} fill={fill} stroke={stroke} />
        {label}
      </g>
    );
  }
  return (
    <g>
      <rect x={pos.x} y={pos.y} width={d.w} height={d.h} rx={4} fill={fill} stroke={stroke} />
      {label}
    </g>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

function parseSpec(raw) {
  try { return JSON.parse(raw); } catch { return null; }
}

export default function FlowPreview({ content }) {
  const [animKey, setAnimKey] = useState(0);

  const spec = useMemo(() => parseSpec(content), [content]);

  const layout = useMemo(() => {
    if (!spec?.nodes?.length) return null;
    const nodes  = spec.nodes;
    const edges  = spec.edges ?? [];
    const dir    = spec.direction === 'TD' ? 'TD' : 'LR';
    const positions = computeLayout(nodes, edges, dir);

    // Canvas size
    let maxX = 0, maxY = 0;
    for (const n of nodes) {
      const p = positions[n.id];
      const d = dimOf(n);
      if (p) {
        maxX = Math.max(maxX, p.x + d.w + PADDING);
        maxY = Math.max(maxY, p.y + d.h + PADDING);
      }
    }

    return { nodes, edges, positions, dir, w: maxX, h: maxY };
  }, [spec]);

  const replay = useCallback(() => setAnimKey(k => k + 1), []);

  // ── CSS animations injected into the SVG ──────────────────────────────────

  const CSS = `
    @keyframes flowNodeIn {
      0%   { opacity: 0; transform: scale(0.6); }
      100% { opacity: 1; transform: scale(1);   }
    }
    @keyframes flowEdgeIn {
      to { stroke-dashoffset: 0; }
    }
    .flow-node {
      animation: flowNodeIn 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) both;
      transform-box: fill-box;
      transform-origin: center;
    }
    .flow-edge {
      stroke-dasharray: 800;
      stroke-dashoffset: 800;
      animation: flowEdgeIn 0.4s ease-in-out both;
    }
    .flow-label {
      animation: flowNodeIn 0.3s ease-out both;
    }
  `;

  if (!content?.trim()) {
    return (
      <div style={{ padding: 20, textAlign: 'center', color: 'var(--color-dim)', fontSize: 12 }}>
        Enter a flow spec in the editor
      </div>
    );
  }

  if (!spec || !spec.nodes) {
    return (
      <div style={{ padding: 20, color: '#ef4444', fontSize: 12, fontFamily: 'monospace' }}>
        Invalid JSON — check the editor for syntax errors.
      </div>
    );
  }

  if (!layout) {
    return (
      <div style={{ padding: 20, color: 'var(--color-dim)', fontSize: 12 }}>
        Add nodes to see the diagram.
      </div>
    );
  }

  const { nodes, edges, positions, dir, w, h } = layout;
  const lvlMap = assignLevels(nodes, edges);

  // Topological node order for stagger
  const nodeOrder = [...nodes].sort((a, b) => (lvlMap[a.id] ?? 0) - (lvlMap[b.id] ?? 0));

  // Edge stagger starts after its source node appears
  const nodeDelay = {};
  nodeOrder.forEach((n, i) => { nodeDelay[n.id] = i * 0.18; });

  const edgeDelay = (e) => (nodeDelay[e.from] ?? 0) + 0.28;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Toolbar */}
      <div style={{
        padding: '6px 12px',
        borderBottom: '1px solid var(--color-border)',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        fontSize: 11,
        color: 'var(--color-dim)',
        flexShrink: 0,
      }}>
        <span style={{ fontWeight: 600, color: 'var(--color-fg)' }}>
          {spec.title || 'Flow Diagram'}
        </span>
        <span>·</span>
        <span>{nodes.length} nodes · {edges.length} edges · {dir}</span>
        <span style={{ flex: 1 }} />
        <button
          onClick={replay}
          title="Replay animation"
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: 4,
            padding: '2px 8px',
            fontSize: 11,
            cursor: 'pointer',
            color: 'var(--color-fg)',
          }}
        >
          ▶ Replay
        </button>
      </div>

      {/* SVG canvas */}
      <div style={{ flex: 1, overflow: 'auto', display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-start' }}>
        <svg
          key={animKey}
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          style={{ display: 'block', minWidth: w, minHeight: h }}
          xmlns="http://www.w3.org/2000/svg"
        >
          <style>{CSS}</style>

          {/* Arrowhead marker */}
          <defs>
            <marker
              id="arrowhead"
              markerWidth="8"
              markerHeight="6"
              refX="7"
              refY="3"
              orient="auto"
            >
              <polygon points="0 0, 8 3, 0 6" fill="var(--color-dim, #64748b)" />
            </marker>
          </defs>

          {/* Edges (drawn below nodes) */}
          {edges.map((e, i) => {
            const d = edgePath(e.from, e.to, positions, nodes, dir);
            if (!d) return null;
            const delay = edgeDelay(e);
            const srcNode = nodes.find(n => n.id === e.from);
            const tgtNode = nodes.find(n => n.id === e.to);
            if (!srcNode || !tgtNode) return null;

            // Label midpoint — rough approximation at 50% of the path
            const sp = positions[e.from];
            const tp = positions[e.to];
            const sd = dimOf(srcNode);
            const td = dimOf(tgtNode);
            const lx = dir === 'LR'
              ? (sp.x + sd.w + tp.x) / 2
              : (sp.x + sd.w / 2 + tp.x + td.w / 2) / 2;
            const ly = dir === 'LR'
              ? (sp.y + sd.h / 2 + tp.y + td.h / 2) / 2 - 6
              : (sp.y + sd.h + tp.y) / 2;

            return (
              <g key={`edge-${i}`}>
                <path
                  className="flow-edge"
                  d={d}
                  fill="none"
                  stroke="var(--color-dim, #64748b)"
                  strokeWidth="1.5"
                  markerEnd="url(#arrowhead)"
                  style={{ animationDelay: `${delay}s` }}
                />
                {e.label && (
                  <text
                    className="flow-label"
                    x={lx} y={ly}
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--color-dim, #94a3b8)"
                    fontFamily="ui-sans-serif, system-ui, sans-serif"
                    style={{ animationDelay: `${delay + 0.25}s` }}
                  >
                    {e.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {nodeOrder.map((node, i) => {
            const pos   = positions[node.id];
            if (!pos) return null;
            const color = node.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length];
            const delay = nodeDelay[node.id] ?? 0;

            return (
              <g
                key={node.id}
                className="flow-node"
                style={{ animationDelay: `${delay}s` }}
              >
                <NodeShape node={node} pos={pos} color={color} textCol={DARK_TEXT} />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
