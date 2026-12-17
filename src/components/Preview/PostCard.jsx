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
 *   "credit": "PH Data Commons · BUILD, Ateneo de Manila"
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
  paper: { bg: '#f4f1ea', ink: '#16181d', muted: '#585b61', faint: '#8b8d91', rule: '#d6d0c3', bar: '#bdb6a8', accent: '#b5381c', grid: '#e3ded2' },
  ink:   { bg: '#121417', ink: '#f2efe8', muted: '#b3b0a8', faint: '#7d7b76', rule: '#33363c', bar: '#4b4f57', accent: '#f0b43c', grid: '#24272c' },
};

const SERIF = "'Source Serif 4', 'Source Serif Pro', Georgia, serif";
const SANS  = "'Public Sans', 'Helvetica Neue', Arial, sans-serif";
const MONO  = "'IBM Plex Mono', ui-monospace, monospace";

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

function wrap(text, font, maxW, maxLines = 4) {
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

function useFontsReady() {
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
                fontFamily={SANS} fontSize={24} fontWeight={on ? 700 : 400} fill={on ? t.ink : t.muted}>{ln}</text>
            ))}
            <rect data-bar={d.label} data-value={d.value} x={labelW} y={cy - barH / 2} width={Math.max(2, sx(d.value))} height={barH} fill={on ? t.accent : t.bar} />
            <text data-vlabel={d.label} data-value={d.value} x={labelW + sx(d.value) + 12} y={cy + 8} fontFamily={SANS} fontSize={24} fontWeight={700}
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
          <text x={-16} y={sy(v) + 7} textAnchor="end" fontFamily={SANS} fontSize={20} fill={t.faint}>{formatPostValue(v, spec.unit, { axis: true })}</text>
        </g>
      ))}
      {data.map((d, i) => (i % every === 0 || i === data.length - 1) && (
        <text key={i} x={sx(String(d.label))} y={ih + 36} textAnchor="middle" fontFamily={SANS} fontSize={21} fill={t.muted}>{d.label}</text>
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
                fontFamily={SANS} fontSize={24} fontWeight={700} fill={t.ink}>{formatPostValue(d.value, spec.unit)}</text>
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
      <text data-vlabel={d?.label || 'value'} data-value={d?.value} x={0} y={h * 0.5 + size * 0.32} fontFamily={SERIF} fontSize={size} fontWeight={600} fill={t.accent}
        style={{ fontVariantNumeric: 'lining-nums' }}>{big}</text>
      {d?.label && (
        <text x={0} y={h * 0.5 + size * 0.32 + 56} fontFamily={SANS} fontSize={28} fill={t.muted}>{d.label}</text>
      )}
    </g>
  );
}

// ── Card ─────────────────────────────────────────────────────────────────────

export default function PostCard({ spec }) {
  const fontsReady = useFontsReady();
  const fmt = POST_FORMATS[spec.format] || POST_FORMATS.square;
  const t = POST_THEMES[spec.theme] || POST_THEMES.paper;
  const W = fmt.w, H = fmt.h;
  const P = W >= 1200 ? 64 : 72;
  const wide = spec.format === 'landscape';

  const layout = useMemo(() => {
    if (!fontsReady) return null;
    const titleSize = wide ? 44 : 54;
    const titleFont = `600 ${titleSize}px ${SERIF}`;
    const answerFont = `400 ${wide ? 24 : 28}px ${SANS}`;
    const textW = wide ? W * 0.42 - P : W - P * 2;
    const title = wrap(spec.title || 'Ask a question', titleFont, textW, wide ? 5 : 3);
    const answer = wrap(spec.answer || '', answerFont, textW, wide ? 5 : 3);
    const footFont = `400 19px ${SANS}`;
    const source = wrap(spec.source ? `Source: ${spec.source}` : 'Source: add the dataset credit', footFont, W - P * 2 - 260, 2);
    const note = spec.note ? wrap(spec.note, footFont, W - P * 2 - 260, 2) : [];
    return { titleSize, title, answer, source, note, textW };
  }, [fontsReady, spec.title, spec.answer, spec.source, spec.note, W, P, wide]);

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

  const Body = spec.chart === 'line' ? LineBody : spec.chart === 'kpi' ? KpiBody : BarBody;
  const credit = spec.credit || 'PH Data Commons · BUILD, Ateneo de Manila';

  return (
    <svg className="rs-post" viewBox={`0 0 ${W} ${H}`} width="100%" data-export-width={W} data-export-height={H}
      xmlns="http://www.w3.org/2000/svg" style={{ display: 'block', maxWidth: '100%', height: 'auto' }}>
      <rect width={W} height={H} fill={t.bg} />
      <rect x={0} y={0} width={W} height={10} fill={t.accent} />

      {/* Kicker */}
      <text x={P} y={kickerY + 18} fontFamily={SANS} fontSize={21} fontWeight={700} letterSpacing="2.4" fill={t.accent}>
        {(spec.kicker || 'PH Data Commons').toUpperCase()}
      </text>

      {/* Question */}
      {title.map((ln, i) => (
        <text key={i} x={P} y={titleY + i * lh + titleSize * 0.35} fontFamily={SERIF} fontSize={titleSize} fontWeight={600}
          fill={t.ink} letterSpacing="-0.6">{ln}</text>
      ))}

      {/* Answer */}
      {answer.map((ln, i) => (
        <text key={i} x={P} y={answerY + i * 38 + (wide ? 18 : 30)} fontFamily={SANS} fontSize={wide ? 24 : 28} fill={t.muted}>{ln}</text>
      ))}

      {/* Chart */}
      {chartH > 80 && <Body spec={spec} t={t} x={chartX} y={chartTop} w={chartW} h={chartH} />}

      {/* Footer */}
      <line x1={P} x2={W - P} y1={footTop - 8} y2={footTop - 8} stroke={t.rule} strokeWidth={1.5} />
      {[...source, ...note].map((ln, i) => (
        <text key={i} x={P} y={footTop + 22 + i * 26} fontFamily={SANS} fontSize={19} fill={i < source.length ? t.muted : t.faint}>{ln}</text>
      ))}
      <text x={W - P} y={footTop + 22} textAnchor="end" fontFamily={SANS} fontSize={19} fontWeight={700} fill={t.ink}>
        {credit.split('·')[0].trim()}
      </text>
      {credit.includes('·') && (
        <text x={W - P} y={footTop + 48} textAnchor="end" fontFamily={SANS} fontSize={17} fill={t.faint}>
          {credit.split('·').slice(1).join('·').trim()}
        </text>
      )}
    </svg>
  );
}
