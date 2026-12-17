/**
 * PostCard — one question, one answer, one chart, with its source.
 *
 * A `.chart` file with "type": "post" renders as a fixed-size social card drawn
 * entirely in SVG, so the existing SVG / PNG / PDF export works and text stays sharp.
 *
 * {
 *   "type": "post",
 *   "chart": "bar" | "line" | "kpi",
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
};

export const POST_THEMES = {
  paper: { bg: '#f4f1ea', ink: '#16181d', muted: '#585b61', faint: '#8b8d91', rule: '#d6d0c3', bar: '#bdb6a8', accent: '#b5381c', grid: '#e3ded2', mapLow: '#efe3cf', mapNone: '#dcd6ca' },
  ink:   { bg: '#121417', ink: '#f2efe8', muted: '#b3b0a8', faint: '#7d7b76', rule: '#33363c', bar: '#4b4f57', accent: '#f0b43c', grid: '#24272c', mapLow: '#3a3326', mapNone: '#2a2d33' },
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
  { id: 'paper', name: 'Paper', theme: 'paper' },
  { id: 'ink', name: 'Ink', theme: 'ink' },
  { id: 'civic', name: 'Civic blue', theme: 'paper', style: { bg: '#ffffff', ink: '#0e1a2b', muted: '#4a5566', accent: '#1f5aa6', head: 'sans' } },
  { id: 'newsprint', name: 'Newsprint', theme: 'paper', style: { bg: '#fbfaf7', ink: '#111111', muted: '#4d4d4d', accent: '#c8102e', head: 'georgia' } },
  { id: 'build', name: 'BUILD', theme: 'paper', style: { bg: '#f6f4ef', ink: '#0b1f3a', muted: '#4b5568', accent: '#0b4ea2', head: 'serif', credit: 'Ateneo BUILD · Ateneo de Manila University' } },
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
  t.serif = (STYLE_FONTS[st.head] || STYLE_FONTS.serif).head;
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
        const lines = wrap(String(d.label), fontLabel, labelW - 14, 2);
        return (
          <g key={i}>
            {lines.map((ln, k) => (
              <text key={k} x={labelW - 12} y={cy + 8 + (k - (lines.length - 1) / 2) * 26} textAnchor="end"
                fontFamily={t.sans} fontSize={24} fontWeight={on ? 700 : 400} fill={on ? t.ink : t.muted}>{ln}</text>
            ))}
            <rect data-bar={d.label} data-value={d.value} x={labelW} y={cy - barH / 2} width={Math.max(2, sx(d.value))} height={barH} fill={on ? t.accent : t.bar} />
            <text data-vlabel={d.label} data-value={d.value} x={labelW + sx(d.value) + 12} y={cy + 8} fontFamily={t.sans} fontSize={24} fontWeight={700}
              fill={on ? t.ink : t.muted} style={{ fontVariantNumeric: 'tabular-nums' }}>{formatPostValue(d.value, spec.unit)}</text>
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
  const every = Math.ceil(data.length / 8);
  return (
    <g transform={`translate(${x + left},${y + 12})`}>
      {ticks.map(v => (
        <g key={v}>
          <line x1={0} x2={iw} y1={sy(v)} y2={sy(v)} stroke={t.grid} strokeWidth={1.5} />
          <text x={-16} y={sy(v) + 7} textAnchor="end" fontFamily={t.sans} fontSize={20} fill={t.faint}>{formatPostValue(v, spec.unit, { axis: true })}</text>
        </g>
      ))}
      {data.map((d, i) => (i % every === 0 || i === data.length - 1) && (
        <text key={i} x={sx(String(d.label))} y={ih + 36} textAnchor="middle" fontFamily={t.sans} fontSize={21} fill={t.muted}>{d.label}</text>
      ))}
      <path d={line(data)} fill="none" stroke={t.accent} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
      {data.map((d, i) => {
        const on = hl.has(String(d.label));
        const px = sx(String(d.label)), py = sy(+d.value);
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

function KpiBody({ spec, t, x, y, w, h }) {
  const d = (spec.data || [])[0] || { value: spec.value, label: spec.valueLabel };
  const big = formatPostValue(d?.value, spec.unit);
  const size = Math.min(220, h * 0.55, (w / Math.max(3, big.length)) * 1.7);
  return (
    <g transform={`translate(${x},${y})`}>
      <text data-vlabel={d?.label || 'value'} data-value={d?.value} x={0} y={h * 0.5 + size * 0.32} fontFamily={t.serif} fontSize={size} fontWeight={600} fill={t.accent}
        style={{ fontVariantNumeric: 'lining-nums' }}>{big}</text>
      {d?.label && (
        <text x={0} y={h * 0.5 + size * 0.32 + 56} fontFamily={t.sans} fontSize={28} fill={t.muted}>{d.label}</text>
      )}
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
  const mapH = h, mapW = mapH * geo.width / geo.height;
  const sc = mapH / geo.height;
  const sideX = mapW + 28, sideW = w - sideX;
  const ncrCodes = data.some(d => /^PH138\d{4}$/.test(d.code) || /^PH138\d\d$/.test(d.code));
  const insetW = Math.min(sideW, 230), insetSc = insetW / geo.ncr.width, insetH = geo.ncr.height * insetSc;
  const bins = color.range().map(c => color.invertExtent(c));
  const top = [...data].sort((a, b) => b.value - a.value).slice(0, 3);
  return (
    <g transform={`translate(${x},${y})`}>
      <g transform={`scale(${sc})`}>
        {geo.provinces.map(p => {
          const d = look(p.code);
          const fill = d ? color(+d.value) : t.mapNone;
          return <path key={p.code} d={p.d} fill={fill} stroke={t.bg} strokeWidth={1.2 / sc * 0.8}
            data-shape={p.code} data-code={d?.code ?? ''} data-value={d ? d.value : ''} />;
        })}
      </g>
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
        {ncrCodes && h - (bins.length * 34 + 180) > insetH * 0.6 && (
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
  const P = W >= 1200 ? 64 : 72;
  const wide = spec.format === 'landscape';

  const layout = useMemo(() => {
    if (!fontsReady) return null;
    const titleSize = wide ? 44 : 54;
    const titleFont = `600 ${titleSize}px ${t.serif}`;
    const answerFont = `400 ${wide ? 24 : 28}px ${t.sans}`;
    const textW = wide ? W * 0.42 - P : W - P * 2;
    const title = wrap(spec.title || 'Ask a question', titleFont, textW, wide ? 5 : 3);
    const answer = wrap(spec.answer || '', answerFont, textW, wide ? 5 : 3);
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
  const chartTop = wide ? P + 40 : answerY + (answer.length - 1) * 38 + 56;
  const chartX = wide ? W * 0.42 + 24 : P;
  const chartW = wide ? W - chartX - P : W - P * 2;
  const chartH = footTop - 40 - chartTop;

  const Body = spec.chart === 'line' ? LineBody : spec.chart === 'kpi' ? KpiBody : spec.chart === 'map' ? MapBody : BarBody;
  const credit = spec.credit || t.credit || 'Ateneo BUILD · Ateneo de Manila University';

  return (
    <svg className="rs-post" viewBox={`0 0 ${W} ${H}`} width="100%" data-export-width={W} data-export-height={H}
      xmlns="http://www.w3.org/2000/svg" style={{ display: 'block', maxWidth: '100%', height: 'auto' }}>
      <rect width={W} height={H} fill={t.bg} />
      <rect x={0} y={0} width={W} height={10} fill={t.accent} />

      {/* Kicker */}
      <text x={P} y={kickerY + 18} fontFamily={t.sans} fontSize={21} fontWeight={700} letterSpacing="2.4" fill={t.accent}>
        {(spec.kicker || 'PH Data Commons').toUpperCase()}
      </text>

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
