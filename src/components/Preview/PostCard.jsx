/**
 * PostCard — one question, one answer, one chart, with its source.
 *
 * A `.chart` file with "type": "post" renders as a fixed-size social card drawn
 * entirely in SVG, so the existing SVG / PNG / PDF export works and text stays sharp.
 *
 * {
 *   "type": "post",
 *   "chart": "bar" | "line" | "kpi" | "tiles",
 *   // tiles: a grid of headline numbers. Each row may carry its own "unit", a "note"
 *   // (as-of date and source, drawn small) and a "share" (0-1, drawn as a meter).
 *   "kicker": "Public works",
 *   "title": "Which regions received the most flood-control money since 2018?",
 *   "answer": "Central Luzon received ₱98.0B, almost twice NCR.",
 *   "data": [{ "label": "Region III", "value": 98005511253 }],
 *   "unit": "PHP",                       // PHP, %, Mbps, … (used for value labels)
 *   "highlight": ["Region III"],         // labels drawn in the accent colour (default: first bar / last point)
 *   "source": "DPWH, via Sumbong sa Pangulo",
 *   "note": "Contract cost, funding years 2018–2025.",
 *   "sql": "SELECT …",                    // kept with the post; not drawn
 *   "format": "square" | "portrait" | "landscape",
 *   "theme": "paper" | "ink",
 *   "credit": "Ateneo BUILD · Ateneo de Manila University"
 * }
 */

import { useEffect, useMemo, useState } from 'react';
import * as d3 from 'd3';

export const POST_BAR_MAX_ROWS = 12;

export const POST_FORMATS = {
  square:    { w: 1080, h: 1080, label: 'Square 1080 × 1080' },
  portrait:  { w: 1080, h: 1350, label: 'Portrait 1080 × 1350' },
  landscape: { w: 1200, h: 675,  label: 'Landscape 1200 × 675' },
  video:     { w: 1920, h: 1080, label: 'Video 1920 × 1080' },
};

export const POST_THEMES = {
  paper: { bg: '#f5f7fa', ink: '#0e1a2b', muted: '#4a5566', faint: '#8590a0', rule: '#d3dae3', bar: '#b5bfcc', accent: '#1f5aa6', grid: '#e3e8ee', mapLow: '#dce7f4', mapNone: '#d3dae3' },
  ink:   { bg: '#0f1722', ink: '#f1f4f8', muted: '#a7b2c1', faint: '#738096', rule: '#263346', bar: '#3a475a', accent: '#3d8fd6', grid: '#1b2635', mapLow: '#1d3550', mapNone: '#222d3c' },
};

export const SERIF = "'Source Serif 4', 'Source Serif Pro', Georgia, serif";
export const SANS  = "'Public Sans', 'Helvetica Neue', Arial, sans-serif";
const MONO  = "'IBM Plex Mono', ui-monospace, monospace";

/** Heading and body type a style may pick. All are self-hosted or system fonts, so exports match the screen. */
export const STYLE_FONTS = {
  serif: { label: 'Serif headings (Source Serif 4)', head: SERIF },
  sans:  { label: 'Sans headings (Public Sans)',     head: SANS },
  georgia: { label: 'Classic serif (Georgia)',       head: "Georgia, 'Times New Roman', serif" },
};

/**
 * Built-in styles. A style is a theme (colours) plus a heading font and a credit line.
 * Posts and stories keep the chosen style inline (spec.style), so a file renders the same anywhere.
 */
export const STYLE_PRESETS = [
  { id: 'paper', name: 'Light', theme: 'paper' },
  { id: 'ink', name: 'Dark', theme: 'ink' },
  { id: 'civic', name: 'Civic blue', theme: 'paper', style: { bg: '#ffffff', ink: '#0e1a2b', muted: '#4a5566', accent: '#1f5aa6', head: 'sans' } },
  { id: 'newsprint', name: 'Newsprint', theme: 'paper', style: { bg: '#fbfaf7', ink: '#111111', muted: '#4d4d4d', accent: '#c8102e', head: 'georgia' } },
  { id: 'build', name: 'BUILD', theme: 'paper', style: { bg: '#f5f7fa', ink: '#0b1f3a', muted: '#4b5568', accent: '#0b4ea2', head: 'sans', credit: 'Ateneo BUILD · Ateneo de Manila University' } },
  { id: 'broadcast', name: 'Broadcast', theme: 'ink', style: { bg: '#0f1722', ink: '#f1f4f8', muted: '#a7b2c1', accent: '#3d8fd6', head: 'sans' } },
  { id: 'night', name: 'Night map', theme: 'ink', style: { bg: '#0d1b2a', ink: '#eef2f6', muted: '#a9b4c2', accent: '#5ec2b7', head: 'sans' } },
];

const mix = (a, b, k) => d3.interpolateRgb(a, b)(k);
const hexish = (c) => /^#[0-9a-f]{6}$/i.test(String(c || ''));

/** The colours and fonts a post draws with: base theme, then the inline style on top. */
export function resolveTheme(spec = {}) {
  const base = POST_THEMES[spec.theme] || POST_THEMES.paper;
  const st = spec.style || {};
  const t = { ...base };
  for (const k of ['bg', 'ink', 'muted', 'accent']) if (hexish(st[k])) t[k] = st[k];
  if (hexish(st.bg) || hexish(st.ink)) {
    // derive the quiet colours from the new background and ink
    t.faint = hexish(st.faint) ? st.faint : mix(t.bg, t.ink, 0.45);
    if (!hexish(st.muted)) t.muted = mix(t.bg, t.ink, 0.68);
    t.rule = mix(t.bg, t.ink, 0.16);
    t.grid = mix(t.bg, t.ink, 0.08);
    t.bar = mix(t.bg, t.ink, 0.28);
    t.mapNone = mix(t.bg, t.ink, 0.13);
  }
  if (hexish(st.accent) || hexish(st.bg)) t.mapLow = mix(t.bg, t.accent, 0.12);
  t.serif = (STYLE_FONTS[st.head] || STYLE_FONTS.sans).head;
  t.sans = SANS;
  t.mono = MONO;
  t.credit = st.credit || '';
  return t;
}

/** Turn a project brand kit into a post style. */
export function styleFromBrand(brand = {}) {
  const dark = (() => { try { return d3.hsl(brand.background || '#fff').l < 0.4; } catch { return false; } })();
  return {
    bg: brand.background, ink: brand.text, accent: brand.primary,
    head: /georgia|serif/i.test(brand.font || '') && !/sans/i.test(brand.font || '') ? 'georgia' : 'sans',
    _theme: dark ? 'ink' : 'paper',
  };
}

// ── Number formatting ────────────────────────────────────────────────────────

export function formatPostValue(v, unit = '', { axis = false } = {}) {
  if (v == null || Number.isNaN(+v)) return '';
  const n = +v;
  const abs = Math.abs(n);
  const short = (x) => {
    if (abs >= 1e12) return `${(x / 1e12).toFixed(abs >= 1e13 ? 1 : 2)}T`;
    if (abs >= 1e9)  return `${(x / 1e9).toFixed(1)}B`;
    if (abs >= 1e6)  return `${(x / 1e6).toFixed(1)}M`;
    if (abs >= 1e4)  return d3.format(',.0f')(x);
    if (Number.isInteger(x)) return d3.format(',')(x);
    return d3.format(',.1f')(x);
  };
  const tidy = (x) => !axis ? short(x) : short(x).replace(/\.0+([A-Z])$/, '$1').replace(/(\.\d*?[1-9])0+([A-Z])$/, '$1$2');
  const u = String(unit || '').trim();
  if (/^(php|₱|peso|pesos)$/i.test(u)) return `₱${tidy(n)}`;
  if (u === '%') return `${tidy(n)}%`;
  if (/^year$/i.test(u)) return String(Math.round(n));
  if (!u || /^(count|organisations|projects|bills|lgus|people|tests|findings|candidates|votes)$/i.test(u)) return tidy(n);
  return `${tidy(n)} ${u}`;
}

// ── Text measurement + wrapping (canvas metrics with the real web fonts) ────

let measureCtx = null;
function textWidth(text, font) {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  measureCtx.font = font;
  return measureCtx.measureText(text).width;
}

function hashStr(str) { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return h; }

export function wrap(text, font, maxW, maxLines = 4) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (textWidth(next, font) <= maxW || !line) line = next;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last && textWidth(`${last}…`, font) > maxW) last = last.replace(/\s*\S+$/, '');
    kept[maxLines - 1] = `${last}…`;
    return kept;
  }
  return lines;
}

export function useFontsReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    Promise.all([
      document.fonts.load(`600 52px ${SERIF}`),
      document.fonts.load(`400 28px ${SANS}`),
      document.fonts.load(`700 28px ${SANS}`),
      document.fonts.load(`400 20px ${MONO}`),
    ]).catch(() => {}).finally(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, []);
  return ready;
}

// ── Chart bodies ─────────────────────────────────────────────────────────────

// ── Animation (video export only) ───────────────────────────────────────────
// spec._progress runs 0 → 1 while a scene animates in. Numbers appear only once
// their mark has reached its true size, so no frame ever shows a wrong value.
const ease = (k) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);
const stagger = (p, i, n, spread = 0.45) => (p == null ? 1 : ease((p - (n > 1 ? (i / (n - 1)) * spread : 0)) / (1 - spread)));

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Axis labels: ISO dates read as "Dec 18", ISO months as "Dec 2025". The data keeps the ISO value. */
export function shortLabel(v) {
  const s = String(v);
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return `${MONTHS[+m[2] - 1]} ${+m[3]}`;
  m = /^(\d{4})-(\d{2})$/.exec(s);
  if (m) return `${MONTHS[+m[2] - 1]} ${m[1]}`;
  m = /^(\d{2})\/(\d{2}) (\d{2}):(\d{2})$/.exec(s);
  if (m) return `${MONTHS[+m[1] - 1]} ${+m[2]}, ${+m[3]}:${m[4]}`;
  return s;
}

function BarBody({ spec, t, x, y, w, h }) {
  const data = (spec.data || []).filter(d => d && d.value != null).slice(0, POST_BAR_MAX_ROWS);
  if (!data.length) return null;
  const rows = spec.keepOrder ? data : [...data].sort((a, b) => b.value - a.value);
  const hl = new Set(spec.highlight?.length ? spec.highlight : [rows[0].label]);
  const fontLabel = `400 24px ${SANS}`;
  const labelW = Math.min(w * 0.38, Math.max(...rows.map(d => textWidth(String(d.label), fontLabel))) + 16);
  const valueW = Math.max(...rows.map(d => textWidth(formatPostValue(d.value, spec.unit), `700 24px ${SANS}`))) + 16;
  const band = h / rows.length;
  const barH = Math.min(46, band * 0.62);
  const max = d3.max(rows, d => d.value) || 1;
  const sx = d3.scaleLinear().domain([0, max]).range([0, w - labelW - valueW - 16]);
  return (
    <g transform={`translate(${x},${y})`}>
      {rows.map((d, i) => {
        const cy = i * band + band / 2;
        const on = hl.has(d.label);
        const k = stagger(spec._progress, i, rows.length);
        const lines = wrap(String(d.label), fontLabel, labelW - 14, 2);
        return (
          <g key={i}>
            {lines.map((ln, k) => (
              <text key={k} x={labelW - 12} y={cy + 8 + (k - (lines.length - 1) / 2) * 26} textAnchor="end"
                fontFamily={t.sans} fontSize={24} fontWeight={on ? 700 : 400} fill={on ? t.ink : t.muted}>{ln}</text>
            ))}
            <rect data-bar={d.label} data-value={d.value} x={labelW} y={cy - barH / 2} width={Math.max(2, sx(d.value) * k)} height={barH} fill={on ? t.accent : t.bar} />
            {k >= 1 && <text data-vlabel={d.label} data-value={d.value} x={labelW + sx(d.value) + 12} y={cy + 8} fontFamily={t.sans} fontSize={24} fontWeight={700}
              fill={on ? t.ink : t.muted} style={{ fontVariantNumeric: 'tabular-nums' }}>{formatPostValue(d.value, spec.unit)}</text>}
          </g>
        );
      })}
      <line x1={labelW} x2={labelW} y1={0} y2={h} stroke={t.ink} strokeWidth={1.5} />
    </g>
  );
}

function LineBody({ spec, t, x, y, w, h }) {
  const data = (spec.data || []).filter(d => d && d.value != null);
  if (data.length < 2) return <BarBody spec={spec} t={t} x={x} y={y} w={w} h={h} />;
  const left = 92, bottom = 44, right = 40;
  const iw = w - left - right, ih = h - bottom - 12;
  const vals = data.map(d => +d.value);
  const lo = d3.min(vals), hi = d3.max(vals);
  const pad = (hi - lo) * 0.15 || Math.abs(hi) * 0.1 || 1;
  const zeroBased = lo >= 0 && lo / hi < 0.35;
  const sy = d3.scaleLinear().domain([zeroBased ? 0 : lo - pad, hi + pad]).nice(4).range([ih, 0]);
  const sx = d3.scalePoint().domain(data.map(d => String(d.label))).range([0, iw]);
  const line = d3.line().x(d => sx(String(d.label))).y(d => sy(+d.value));
  const ticks = sy.ticks(4);
  const hl = new Set(spec.highlight?.length ? spec.highlight : [String(data[data.length - 1].label), String(data[0].label)]);
  // as many x labels as fit the width, never overlapping
  const labW = Math.max(...data.map(d => String(shortLabel(d.label)).length)) * 11.5 + 28;
  const maxN = Math.max(2, Math.min(8, Math.floor(iw / labW)));
  const every = Math.max(1, Math.ceil((data.length - 1) / (maxN - 1)));
  const lastGap = (data.length - 1) % every;
  const showX = (i) => i % every === 0 || (i === data.length - 1 && lastGap * (iw / (data.length - 1)) >= labW);
  const p = spec._progress == null ? 1 : ease(spec._progress / 0.85);
  const clipId = `lc${Math.abs(hashStr(JSON.stringify(data.slice(0, 3))))}`;
  const showUpTo = iw * p + 0.5;
  return (
    <g transform={`translate(${x + left},${y + 12})`}>
      {p < 1 && <clipPath id={clipId}><rect x={-20} y={-60} width={showUpTo + 20} height={ih + 80} /></clipPath>}
      {ticks.map(v => (
        <g key={v}>
          <line x1={0} x2={iw} y1={sy(v)} y2={sy(v)} stroke={t.grid} strokeWidth={1.5} />
          <text x={-16} y={sy(v) + 7} textAnchor="end" fontFamily={t.sans} fontSize={20} fill={t.faint}>{formatPostValue(v, spec.unit, { axis: true })}</text>
        </g>
      ))}
      {data.map((d, i) => showX(i) && (
        <text key={i} x={sx(String(d.label))} y={ih + 36} textAnchor="middle" fontFamily={t.sans} fontSize={21} fill={t.muted}>{shortLabel(d.label)}</text>
      ))}
      <path d={line(data)} fill="none" stroke={t.accent} strokeWidth={data.length > 40 ? 3.5 : 5} strokeLinejoin="round" strokeLinecap="round" clipPath={p < 1 ? `url(#${clipId})` : undefined} />
      {data.map((d, i) => {
        const on = hl.has(String(d.label));
        const px = sx(String(d.label)), py = sy(+d.value);
        if (px > showUpTo) return null;
        if (data.length > 40 && !on) return null;
        return (
          <g key={i}>
            <circle data-pt={d.label} data-value={d.value} cx={px} cy={py} r={on ? 9 : 5} fill={on ? t.accent : t.bg} stroke={t.accent} strokeWidth={3} />
            {on && (
              <text data-vlabel={d.label} data-value={d.value} x={px} y={py - 20} textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}
                fontFamily={t.sans} fontSize={24} fontWeight={700} fill={t.ink}>{formatPostValue(d.value, spec.unit)}</text>
            )}
          </g>
        );
      })}
    </g>
  );
}

// ── Bar chart race (one ranking per period, animated between periods) ───────

export const RACE_TOP = 10;
/** Periods in order, and the rows of one period. Data rows carry { label, value, period }. */
export function racePeriods(spec) {
  return [...new Set((spec.data || []).map(d => String(d.period)))].sort();
}
export function raceRows(spec, period) {
  return (spec.data || []).filter(d => String(d.period) === String(period) && d.value != null)
    .sort((a, b) => b.value - a.value);
}
const raceShort = (l) => String(l).replace(/^Department of (the )?/i, '').replace(/^Budgetary Support to Government Corporations/, 'Support to GOCCs');

const RACE_COLORS = ['#3d8fd6', '#e0a030', '#3fae8f', '#d9576b', '#8f79d6', '#6aac4f', '#d97a3c', '#3fb3c9', '#c9b13f', '#b8669f', '#7f93a8', '#5cc0b0', '#a3845c', '#5f7fd0'];

function RaceBody({ spec, t, x, y, w, h }) {
  const periods = racePeriods(spec);
  if (!periods.length) return null;
  const r = spec._race || {};
  const from = String(r.from ?? spec.frame ?? periods[periods.length - 1]);
  const to = String(r.to ?? from);
  const k = r.t == null ? 0 : Math.min(1, Math.max(0, r.t));
  const holding = from === to || k === 0;
  const A = raceRows(spec, from), B = raceRows(spec, to);
  const valA = new Map(A.map(d => [d.label, +d.value])), valB = new Map(B.map(d => [d.label, +d.value]));
  // one fixed colour per name across the whole race, so a bar can be followed as it moves
  const allLabels = [...new Set((spec.data || []).map(d => String(d.label)))].sort();
  const colourOf = new Map(allLabels.map((l, i) => [l, RACE_COLORS[i % RACE_COLORS.length]]));
  const N = RACE_TOP;
  // values move in a straight line and reach the next year at 80% of the move; the order is the
  // real rank of the values at each moment, eased over a short window so a pass is one smooth swap
  const TAU = 0.2;
  const pool = [...new Set([...A.slice(0, N + 3), ...B.slice(0, N + 3)].map(d => d.label))];
  const valuesAt = (kk) => {
    const v = Math.min(1, Math.max(0, kk) / (1 - TAU));
    return pool.map(l => { const va = valA.get(l) ?? 0, vb = valB.has(l) ? valB.get(l) : va; return va + (vb - va) * v; });
  };
  const rankOf = (vals) => {
    const order = pool.map((l, i) => i).sort((a, b) => vals[b] - vals[a] || (pool[a] < pool[b] ? -1 : 1));
    const r = new Array(pool.length); order.forEach((idx, rank) => { r[idx] = rank; }); return r;
  };
  const nowVals = holding ? pool.map(l => valA.get(l) ?? 0) : valuesAt(k);
  let pos;
  if (holding) pos = rankOf(nowVals);
  else {
    const S = 16; pos = new Array(pool.length).fill(0);
    for (let q = 0; q < S; q++) { const rr = rankOf(valuesAt(k - TAU + (TAU * q) / (S - 1))); rr.forEach((v, i2) => { pos[i2] += v / S; }); }
  }
  const items = pool.map((l, i2) => ({ label: l, value: nowVals[i2], exact: holding ? valA.get(l) : null, pos: pos[i2] }))
    .filter(d => (holding ? d.pos < N && d.exact != null : d.pos < N + 0.5));
  const top = Math.max(...items.map(d => d.value), 1);
  const panelW = spec.periodNotes ? Math.min(300, w * 0.28) : 0;
  const chartW = w - panelW - (panelW ? 28 : 0);
  const band = h / N, barH = Math.min(40, band * 0.7);
  const labelW = Math.min(chartW * 0.36, 300);
  const valueW = 120;
  const max = top;
  const sx = (v) => (v / max) * (chartW - labelW - valueW);
  const hl = new Set(spec.highlight || []);
  const leader = items.reduce((a, b) => (b.value > (a?.value ?? -1) ? b : a), null)?.label;
  const showP = holding ? from : (k < 0.5 ? from : to);
  const yearFade = holding ? 1 : Math.abs(k - 0.5) * 2;
  const note = spec.periodNotes?.[showP] || null;
  const samePerson = (spec.periodNotes?.[from]?.name || '') === (spec.periodNotes?.[to]?.name || '');
  const panelOpacity = holding || samePerson ? 1 : yearFade;
  const fontLabel = `400 22px ${SANS}`;
  return (
    <g transform={`translate(${x},${y})`}>
      <text x={chartW - 8} y={h - 16} textAnchor="end" fontFamily={t.serif} fontSize={Math.min(150, h * 0.3)} fontWeight={600} fill={t.grid} opacity={0.35 + 0.65 * yearFade}
        data-race-period={showP}>{spec.periodPrefix || ''}{showP}</text>
      {items.sort((a, b) => b.pos - a.pos).map(d => {
        const cy = d.pos * band + band / 2;
        const on = hl.has(d.label) || d.label === leader;
        const lines = wrap(raceShort(d.label), fontLabel, labelW - 14, 2);
        const fade = Math.max(0, Math.min(1, (N - 0.5 - d.pos) * 2 + 1));
        return (
          <g key={d.label} opacity={fade}>
            {lines.map((ln, i) => (
              <text key={i} x={labelW - 12} y={cy + 7 + (i - (lines.length - 1) / 2) * 24} textAnchor="end" fontFamily={t.sans} fontSize={22}
                fontWeight={on ? 700 : 400} fill={on ? t.ink : t.muted}>{ln}</text>
            ))}
            <rect x={labelW} y={cy - barH / 2} width={Math.max(2, sx(d.value))} height={barH} fill={colourOf.get(d.label)}
              {...(holding ? { 'data-bar': d.label, 'data-value': d.exact, 'data-period': from } : {})} />
            {(holding ? d.exact != null : true) && (
              <text {...(holding ? { 'data-vlabel': d.label, 'data-value': d.exact, 'data-period': from } : {})} x={labelW + sx(d.value) + 10} y={cy + 8} fontFamily={t.sans} fontSize={22} fontWeight={700}
                fill={on ? t.ink : t.muted} style={{ fontVariantNumeric: 'tabular-nums' }}>{formatPostValue(holding ? d.exact : d.value, spec.unit)}</text>
            )}
          </g>
        );
      })}
      <line x1={labelW} x2={labelW} y1={0} y2={h} stroke={t.ink} strokeWidth={1.5} />
      {panelW > 0 && note && (
        <g transform={`translate(${w - panelW},0)`} opacity={panelOpacity}>
          {note.portrait && (
            <>
              <clipPath id={`pc-${showP}`}><rect width={panelW} height={panelW * 1.2} rx={4} /></clipPath>
              <image href={note.portrait} width={panelW} height={panelW * 1.2} preserveAspectRatio="xMidYMin slice" clipPath={`url(#pc-${showP})`} />
            </>
          )}
          {(() => {
            const top = note.portrait ? panelW * 1.2 + 34 : 30;
            const nameL = wrap(note.name || '', `600 26px ${t.serif}`, panelW, 2);
            return (
              <>
                <text x={0} y={top} fontFamily={t.sans} fontSize={15} fontWeight={700} letterSpacing="1.6" fill={t.accent}>{(note.role || 'PRESIDENT').toUpperCase()}</text>
                {nameL.map((ln, i) => <text key={i} x={0} y={top + 32 + i * 30} fontFamily={t.serif} fontSize={26} fontWeight={600} fill={t.ink}>{ln}</text>)}
                {note.note && <text x={0} y={top + 32 + nameL.length * 30 + 4} fontFamily={t.sans} fontSize={17} fill={t.muted}>{note.note}</text>}
                {note.term && <text x={0} y={top + 32 + nameL.length * 30 + 28} fontFamily={t.sans} fontSize={17} fill={t.faint}>{note.term}</text>}
                {note.credit && wrap(note.credit, `400 14px ${t.sans}`, panelW, 4).map((ln, i) => <text key={`c${i}`} x={0} y={top + 32 + nameL.length * 30 + 56 + i * 18} fontFamily={t.sans} fontSize={14} fill={t.faint}>{ln}</text>)}
              </>
            );
          })()}
        </g>
      )}
    </g>
  );
}

function KpiBody({ spec, t, x, y, w, h }) {
  const d = (spec.data || [])[0] || { value: spec.value, label: spec.valueLabel };
  const big = formatPostValue(d?.value, spec.unit);
  const size = Math.min(220, h * 0.55, (w / Math.max(3, big.length)) * 1.7);
  return (
    <g transform={`translate(${x},${y})`} opacity={spec._progress == null ? 1 : ease(spec._progress / 0.6)}>
      <text data-vlabel={d?.label || 'value'} data-value={d?.value} x={0} y={h * 0.5 + size * 0.32} fontFamily={t.serif} fontSize={size} fontWeight={600} fill={t.accent}
        style={{ fontVariantNumeric: 'lining-nums' }}>{big}</text>
      {d?.label && (
        <text x={0} y={h * 0.5 + size * 0.32 + 56} fontFamily={t.sans} fontSize={28} fill={t.muted}>{d.label}</text>
      )}
    </g>
  );
}


// ── Tiles (headline numbers, each with its own unit, note and optional meter) ─

export const POST_TILES_MAX = 6;

function TilesBody({ spec, t, x, y, w, h }) {
  const rows = (spec.data || []).filter(d => d && d.value != null).slice(0, POST_TILES_MAX);
  const n = rows.length;
  if (!n) return null;
  const cols = spec.tileCols || (n <= 3 ? n : n === 4 ? 2 : w >= 1150 ? 3 : 2);
  const nr = Math.ceil(n / cols);
  const gap = 18;
  const tw = (w - gap * (cols - 1)) / cols, th = (h - gap * (nr - 1)) / nr;
  const pad = Math.min(28, tw * 0.08);
  const hl = new Set(spec.highlight || []);
  const dark = d3.hsl(t.bg).l < 0.5;
  return (
    <g transform={`translate(${x},${y})`}>
      {rows.map((d, i) => {
        const cx = (i % cols) * (tw + gap), cy = Math.floor(i / cols) * (th + gap);
        const on = hl.has(String(d.label));
        const unit = d.unit ?? spec.unit;
        const big = formatPostValue(d.value, unit, { axis: true });
        const vSize = Math.max(30, Math.min(th * 0.3, 84, ((tw - pad * 2) / Math.max(4, big.length)) * 1.75));
        const capSize = Math.max(17, Math.min(23, th * 0.085));
        const noteSize = Math.max(14, capSize - 5);
        const meter = d.share != null && Number.isFinite(+d.share);
        const vy = pad + vSize * 0.82;
        const capTop = vy + (meter ? 30 : 18);
        const room = th - capTop - pad - (d.note ? noteSize * 2.5 : 0);
        const cap = wrap(d.label, `400 ${capSize}px ${t.sans}`, tw - pad * 2, Math.max(1, Math.floor(room / (capSize * 1.3))));
        const note = d.note ? wrap(d.note, `400 ${noteSize}px ${t.sans}`, tw - pad * 2, 2) : [];
        const fill = on ? (dark ? t.accent : t.ink) : mix(t.bg, t.ink, dark ? 0.08 : 0.05);
        const fg = on ? (dark ? t.ink : t.bg) : t.ink;
        const sub = on ? mix(fill, fg, 0.85) : t.muted, faint = on ? mix(fill, fg, 0.66) : t.faint;
        const p = stagger(spec._progress, i, n);
        return (
          <g key={i} transform={`translate(${cx},${cy})`} opacity={p} data-tile={d.label}>
            <rect width={tw} height={th} rx={14} fill={fill} />
            <text data-vlabel={d.label} data-value={d.value} data-unit={unit ?? ''} data-axis="1" x={pad} y={vy} fontFamily={t.serif} fontSize={vSize} fontWeight={600}
              fill={on ? fg : t.accent} style={{ fontVariantNumeric: 'lining-nums' }}>{big}</text>
            {meter && (
              <g transform={`translate(${pad},${vy + 12})`}>
                <rect width={tw - pad * 2} height={8} rx={4} fill={on ? mix(fill, fg, 0.3) : t.rule} />
                <rect data-share={d.label} data-value={+d.share} width={Math.max(0, Math.min(1, +d.share)) * (tw - pad * 2)} height={8} rx={4} fill={on ? fg : t.accent} />
              </g>
            )}
            {cap.map((ln, k) => (
              <text key={k} x={pad} y={capTop + capSize + k * capSize * 1.3} fontFamily={t.sans} fontSize={capSize} fill={sub}>{ln}</text>
            ))}
            {note.map((ln, k) => (
              <text key={'n' + k} x={pad} y={th - pad - (note.length - 1 - k) * noteSize * 1.3} fontFamily={t.sans} fontSize={noteSize} fill={faint}>{ln}</text>
            ))}
          </g>
        );
      })}
    </g>
  );
}


// ── PH map (PSGC-keyed provinces, NCR cities inset) ─────────────────────────

let phMapPromise = null;
export function loadPhMap() {
  phMapPromise ??= fetch('/geo/ph-psgc.json').then(r => r.json());
  return phMapPromise;
}
function usePhMap() {
  const [m, setM] = useState(null);
  useEffect(() => { let a = true; loadPhMap().then(d => a && setM(d)).catch(() => {}); return () => { a = false; }; }, []);
  return m;
}

/** Which data row colours a shape: exact code, NCR province-level alias, or the region prefix. */
// Provinces whose PSGC code changed: Negros Island Region (2024) and Sulu's move to Region IX.
// Data may use either code, so each map shape also answers to its old one.
export const PSGC_ALIASES = { PH18045: 'PH06045', PH18046: 'PH07046', PH18061: 'PH07061', PH09066: 'PH19066' };

export function mapLookup(data) {
  const byCode = new Map();
  for (const d of data) if (d.code) byCode.set(String(d.code), d);
  return (shapeCode) => {
    if (byCode.has(shapeCode)) return byCode.get(shapeCode);
    const old = PSGC_ALIASES[shapeCode];
    if (old && byCode.has(old)) return byCode.get(old);
    if (shapeCode.length === 9 && byCode.has(shapeCode.slice(0, 7))) return byCode.get(shapeCode.slice(0, 7));
    const region = shapeCode.slice(0, 4);
    if (byCode.has(region)) return byCode.get(region);
    return null;
  };
}

export function mapColorScale(data, t) {
  const vals = data.map(d => +d.value).filter(Number.isFinite);
  const lo = d3.min(vals) ?? 0, hi = d3.max(vals) ?? 1;
  const ramp = d3.interpolateRgb(t.mapLow, t.accent);
  const q = d3.scaleQuantize().domain([lo, hi === lo ? lo + 1 : hi]).range([0.08, 0.3, 0.52, 0.76, 1].map(ramp));
  return q;
}

function MapBody({ spec, t, x, y, w, h }) {
  const geo = usePhMap();
  if (!geo) return null;
  const data = (spec.data || []).filter(d => d && d.value != null && d.code);
  const look = mapLookup(data);
  const color = mapColorScale(data, t);
  // Metro Manila only: draw the 17 cities large instead of the whole country
  const ncrOnly = spec.mapFocus === 'ncr' || (spec.mapFocus !== 'ph' && data.length > 0 && data.every(d => /^PH138/.test(String(d.code))));
  // video: areas fill in from lowest to highest value
  const order = new Map([...data].sort((a, b) => a.value - b.value).map((d, i) => [d, i]));
  const reveal = (d) => (d ? stagger(spec._progress, order.get(d) ?? 0, data.length, 0.6) : (spec._progress == null ? 1 : ease(spec._progress / 0.3)));
  const mapH = h, mapW = ncrOnly ? Math.min(w * 0.6, mapH * geo.ncr.width / geo.ncr.height) : mapH * geo.width / geo.height;
  const sc = mapH / geo.height;
  const ncrSc = Math.min(mapW / geo.ncr.width, mapH / geo.ncr.height);
  const sideX = mapW + 28, sideW = w - sideX;
  const ncrCodes = data.some(d => /^PH138\d{4}$/.test(d.code) || /^PH138\d\d$/.test(d.code));
  const insetW = Math.min(sideW, 230), insetSc = insetW / geo.ncr.width, insetH = geo.ncr.height * insetSc;
  const bins = color.range().map(c => color.invertExtent(c));
  const top = [...data].sort((a, b) => b.value - a.value).slice(0, 3);
  return (
    <g transform={`translate(${x},${y})`}>
      {ncrOnly ? (
        <g transform={`translate(${(mapW - geo.ncr.width * ncrSc) / 2},0) scale(${ncrSc})`}>
          {geo.ncr.cities.map(c => {
            const d = look(c.code);
            return <path key={c.code} d={c.d} fill={d ? color(+d.value) : t.mapNone} fillOpacity={reveal(d)} stroke={t.bg} strokeWidth={2 / ncrSc}
              data-shape={c.code} data-code={d?.code ?? ''} data-value={d ? d.value : ''} />;
          })}
        </g>
      ) : (
      <g transform={`scale(${sc})`}>
        {geo.provinces.map(p => {
          const d = look(p.code);
          const fill = d ? color(+d.value) : t.mapNone;
          return <path key={p.code} d={p.d} fill={fill} fillOpacity={reveal(d)} stroke={t.bg} strokeWidth={1.2 / sc * 0.8}
            data-shape={p.code} data-code={d?.code ?? ''} data-value={d ? d.value : ''} />;
        })}
      </g>
      )}
      {/* legend */}
      <g transform={`translate(${sideX},0)`}>
        {bins.map(([a, b], i) => (
          <g key={i} transform={`translate(0,${i * 34})`}>
            <rect width={30} height={22} fill={color.range()[i]} />
            <text x={42} y={17} fontFamily={t.sans} fontSize={20} fill={t.muted}>
              {formatPostValue(a, spec.unit, { axis: true })} – {formatPostValue(b, spec.unit, { axis: true })}
            </text>
          </g>
        ))}
        <g transform={`translate(0,${bins.length * 34 + 6})`}>
          <rect width={30} height={22} fill={t.mapNone} />
          <text x={42} y={17} fontFamily={t.sans} fontSize={20} fill={t.faint}>No data</text>
        </g>
        {top.length > 0 && (
          <g transform={`translate(0,${bins.length * 34 + 66})`}>
            <text fontFamily={t.sans} fontSize={18} fontWeight={700} letterSpacing="1.5" fill={t.faint}>HIGHEST</text>
            {top.map((d, i) => (
              <text key={i} y={32 + i * 30} fontFamily={t.sans} fontSize={22} fill={t.ink}>
                <tspan fontWeight={700}>{formatPostValue(d.value, spec.unit)}</tspan>
                <tspan fill={t.muted}>{`  ${String(d.label).replace(/\s*\((NCR|independent city)\)/, '')}`}</tspan>
              </text>
            ))}
          </g>
        )}
        {ncrCodes && !ncrOnly && h - (bins.length * 34 + 180) > insetH * 0.6 && (
          <g transform={`translate(0,${h - insetH})`}>
            <text y={-10} fontFamily={t.sans} fontSize={18} fontWeight={700} letterSpacing="1.5" fill={t.faint}>METRO MANILA</text>
            <g transform={`scale(${insetSc})`}>
              {geo.ncr.cities.map(c => {
                const d = look(c.code);
                return <path key={c.code} d={c.d} fill={d ? color(+d.value) : t.mapNone} stroke={t.bg} strokeWidth={1.5 / insetSc}
                  data-shape={c.code} data-code={d?.code ?? ''} data-value={d ? d.value : ''} />;
              })}
            </g>
          </g>
        )}
      </g>
    </g>
  );
}

// ── Card ─────────────────────────────────────────────────────────────────────

export default function PostCard({ spec }) {
  const fontsReady = useFontsReady();
  const fmt = POST_FORMATS[spec.format] || POST_FORMATS.square;
  const t = resolveTheme(spec);
  const W = fmt.w, H = fmt.h;
  const P = W >= 1900 ? 88 : W >= 1200 ? 64 : 72;
  const wide = (spec.format === 'landscape' || spec.format === 'video') && spec.chart !== 'race' && spec.chart !== 'tiles';

  const layout = useMemo(() => {
    if (!fontsReady) return null;
    const titleSize = wide ? 44 : 54;
    const titleFont = `600 ${titleSize}px ${t.serif}`;
    const answerFont = `400 ${wide ? 24 : 28}px ${t.sans}`;
    const textW = wide ? W * 0.42 - P : W - P * 2;
    const title = wrap(spec.title || 'Ask a question', titleFont, textW, wide ? 5 : 3);
    const answer = wrap(spec.answer || '', answerFont, textW, wide ? 5 : spec.chart === 'race' ? 2 : 3);
    const footFont = `400 19px ${t.sans}`;
    const source = wrap(spec.source ? `Source: ${spec.source}` : 'Source: add the dataset credit', footFont, W - P * 2 - 260, 2);
    const note = spec.note ? wrap(spec.note, footFont, W - P * 2 - 260, 2) : [];
    return { titleSize, title, answer, source, note, textW };
  }, [fontsReady, spec.title, spec.answer, spec.source, spec.note, W, P, wide, t.serif]);

  if (!layout) return <div className="post-card-loading" style={{ aspectRatio: `${W} / ${H}` }} />;

  const { titleSize, title, answer, source, note } = layout;
  const lh = Math.round(titleSize * 1.14);
  const kickerY = P + 6;
  const titleY = kickerY + 58;
  const answerY = titleY + (title.length - 1) * lh + (answer.length ? 58 : 0);
  const footLines = source.length + note.length;
  const footTop = H - P - 24 - footLines * 26;
  const chartTop = wide ? P + 40 : answer.length ? answerY + (answer.length - 1) * 38 + 56 : titleY + (title.length - 1) * lh + titleSize * 0.35 + 44;
  const chartX = wide ? W * 0.42 + 24 : P;
  const chartW = wide ? W - chartX - P : W - P * 2;
  const chartH = footTop - 40 - chartTop;

  const Body = spec.chart === 'race' ? RaceBody : spec.chart === 'line' ? LineBody : spec.chart === 'kpi' ? KpiBody : spec.chart === 'tiles' ? TilesBody : spec.chart === 'map' ? MapBody : BarBody;
  const credit = spec.credit || t.credit || 'Ateneo BUILD · Ateneo de Manila University';

  return (
    <svg className="rs-post" viewBox={`0 0 ${W} ${H}`} width="100%" data-export-width={W} data-export-height={H} data-cite={spec.cite?.text || undefined}
      xmlns="http://www.w3.org/2000/svg" style={{ display: 'block', maxWidth: '100%', height: 'auto' }}>
      <rect width={W} height={H} fill={t.bg} />
      <rect x={0} y={0} width={W} height={10} fill={t.accent} />

      {/* Kicker */}
      <text x={P} y={kickerY + 18} fontFamily={t.sans} fontSize={21} fontWeight={700} letterSpacing="2.4" fill={t.accent}>
        {(spec.kicker || 'Ateneo BUILD Database').toUpperCase()}
      </text>

      {spec.internal && (
        <g>
          <rect x={W - P - 290} y={kickerY - 8} width={290} height={36} rx={4} fill={t.ink} />
          <text x={W - P - 145} y={kickerY + 17} textAnchor="middle" fontFamily={t.sans} fontSize={18} fontWeight={700} letterSpacing="2" fill={t.bg}>INTERNAL · ATENEO ONLY</text>
        </g>
      )}

      {/* Question */}
      {title.map((ln, i) => (
        <text key={i} x={P} y={titleY + i * lh + titleSize * 0.35} fontFamily={t.serif} fontSize={titleSize} fontWeight={600}
          fill={t.ink} letterSpacing="-0.6">{ln}</text>
      ))}

      {/* Answer */}
      {answer.map((ln, i) => (
        <text key={i} x={P} y={answerY + i * 38 + (wide ? 18 : 30)} fontFamily={t.sans} fontSize={wide ? 24 : 28} fill={t.muted}>{ln}</text>
      ))}

      {/* Chart */}
      {chartH > 80 && <Body spec={spec} t={t} x={chartX} y={chartTop} w={chartW} h={chartH} />}

      {/* Footer */}
      <line x1={P} x2={W - P} y1={footTop - 8} y2={footTop - 8} stroke={t.rule} strokeWidth={1.5} />
      {[...source, ...note].map((ln, i) => (
        <text key={i} x={P} y={footTop + 22 + i * 26} fontFamily={t.sans} fontSize={19} fill={i < source.length ? t.muted : t.faint}>{ln}</text>
      ))}
      <text x={W - P} y={footTop + 22} textAnchor="end" fontFamily={t.sans} fontSize={19} fontWeight={700} fill={t.ink}>
        {credit.split('·')[0].trim()}
      </text>
      {credit.includes('·') && (
        <text x={W - P} y={footTop + 48} textAnchor="end" fontFamily={t.sans} fontSize={17} fill={t.faint}>
          {credit.split('·').slice(1).join('·').trim()}
        </text>
      )}
    </svg>
  );
}
