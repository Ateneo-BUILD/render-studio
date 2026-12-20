/**
 * Ateneo BUILD Database client helpers: calls the server bridge (/api/pdc/*) and turns a
 * query result into a post spec or a .datasource file.
 */

import { formatPostValue } from '../components/Preview/PostCard.jsx';

async function call(method, url, body) {
  const r = await fetch(url, {
    method,
    credentials: 'include',
    headers: { 'X-Requested-With': 'XMLHttpRequest', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
  if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
  return data;
}

export const pdcCatalog = () => call('GET', '/api/pdc/catalog');
export const pdcQuery   = (sql) => call('POST', '/api/pdc/query', { sql });
export const pdcAsk     = (question) => call('POST', '/api/pdc/ask', { question });
export const pdcPrivateCatalog = () => call('GET', '/api/pdc/private/catalog');
export const pdcPrivateQuery   = (sql) => call('POST', '/api/pdc/private/query', { sql });

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const looksLikeTime = (v) => /^(\d{4})([-\s]?(Q[1-4]|\d{2}))?(-\d{2})?$/.test(String(v));

/** Pick label / value columns and a chart form for a result. */
export function guessShape(result, hint = {}) {
  const { columns = [], rows = [] } = result;
  const numericCols = columns.filter((_, i) => rows.length && rows.every(r => r[i] == null || isNum(r[i])));
  const textCols = columns.filter(c => !numericCols.includes(c));
  const cc = codeColumn(result);
  const textish = textCols.filter(c => c !== cc);
  let label = hint.label && columns.includes(hint.label) ? hint.label : (textish[0] || textCols[0] || columns[0]);
  // a year column is numeric but is still the x axis
  if (!textCols.length && columns.length > 1 && /year|period|congress/i.test(columns[0])) label = columns[0];
  let value = hint.value && columns.includes(hint.value) ? hint.value : numericCols.find(c => c !== label) || columns[1];
  const li = columns.indexOf(label);
  const timeLike = rows.length >= 3 && rows.every(r => looksLikeTime(r[li]));
  let chart = hint.chart && hint.chart !== 'table' ? hint.chart : timeLike ? 'line' : rows.length === 1 ? 'kpi' : 'bar';
  if (chart === 'line' && !timeLike && !hint.chart) chart = 'bar';
  return { label, value, chart };
}

/** The column holding PSGC place codes (e.g. PH13801, PH0102801), if any. */
export function codeColumn(result) {
  const { columns = [], rows = [] } = result;
  return columns.find((c, i) => rows.length && rows.every(r => r[i] == null || /^PH\d{2,10}$/.test(String(r[i])))) || null;
}

export function rowsToData(result, label, value, limit = 12) {
  const li = result.columns.indexOf(label);
  const vi = result.columns.indexOf(value);
  const cc = codeColumn(result);
  const ci = cc ? result.columns.indexOf(cc) : -1;
  // optional per-row extras used by tiles: unit, note (as-of date and source), share (0-1 meter)
  const extra = ['unit', 'note', 'share'].map(k => [k, result.columns.indexOf(k)]).filter(([k, i]) => i >= 0 && result.columns[i] !== label && result.columns[i] !== value);
  return result.rows.slice(0, limit).map(r => ({
    label: r[li] == null ? '' : String(r[li]),
    value: r[vi] == null ? null : +r[vi],
    ...(ci >= 0 && r[ci] ? { code: String(r[ci]) } : {}),
    ...Object.fromEntries(extra.filter(([, i]) => r[i] != null && r[i] !== '').map(([k, i]) => [k, k === 'share' ? +r[i] : String(r[i])])),
  })).filter(d => d.value != null && !Number.isNaN(d.value));
}

/** A plain first-draft answer sentence. The writer edits it. */
export function draftAnswer(data, chart, unit) {
  if (!data.length) return '';
  const f = (v) => formatPostValue(v, unit);
  if (chart === 'tiles') return '';
  if (chart === 'kpi') return `${data[0].label ? `${data[0].label}: ` : ''}${f(data[0].value)}.`;
  if (chart === 'line') {
    const a = data[0], b = data[data.length - 1];
    const pct = a.value ? Math.round(((b.value - a.value) / Math.abs(a.value)) * 100) : null;
    const dir = b.value > a.value ? 'rose' : b.value < a.value ? 'fell' : 'held';
    return `From ${a.label} to ${b.label}, it ${dir} from ${f(a.value)} to ${f(b.value)}${pct != null && dir !== 'held' ? ` (${pct > 0 ? '+' : ''}${pct}%)` : ''}.`;
  }
  const [top, second] = [...data].sort((x, y) => y.value - x.value);
  if (!second) return `${top.label}: ${f(top.value)}.`;
  const ratio = second.value ? top.value / second.value : null;
  const tail = ratio && ratio >= 1.5 ? `, ${ratio >= 1.9 && ratio < 2.1 ? 'about twice' : `${ratio.toFixed(1)} times`} ${second.label}` : `, ahead of ${second.label} (${f(second.value)})`;
  return `${top.label} leads with ${f(top.value)}${tail}.`;
}

export function creditLine(sources = []) {
  return sources.map(s => s.credit || s.publisher).filter(Boolean).join('; ');
}

export function buildPostSpec({ question, result, shape, unit = '', kicker = '', caveat = '' }) {
  const data = rowsToData(result, shape.label, shape.value, shape.chart === 'map' ? 2000 : 12);
  return {
    type: 'post',
    chart: shape.chart,
    format: 'square',
    theme: 'paper',
    kicker: kicker || 'Ateneo BUILD Database',
    title: question,
    answer: draftAnswer(data, shape.chart, unit),
    unit,
    data,
    highlight: [],
    keepOrder: shape.chart !== 'bar' || undefined,
    source: result.cite?.short || creditLine(result.sources),
    ...(result.cite ? { cite: result.cite } : {}),
    note: caveat || '',
    sql: result.sql,
    columns: { label: shape.label, value: shape.value },
    sources: (result.sources || []).map(s => ({ id: s.id, title: s.title, url: s.url, licence: s.licence, page: s.page })),
    queriedAt: new Date().toISOString().slice(0, 10),
    ...(result.internal ? { internal: true } : {}),
  };
}

export function buildDatasource(name, result) {
  return {
    version: 1,
    name,
    sourceType: 'pdc',
    sourceRef: result.sql,
    columns: result.columns,
    rows: result.rows,
    sources: result.sources || [],
    ...(result.cite ? { cite: result.cite } : {}),
    updatedAt: new Date().toISOString(),
  };
}

export function slugify(s, max = 48) {
  return String(s || 'post').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, max).replace(/-$/, '') || 'post';
}

// ── Coverage (how complete a figure is) ─────────────────────────────────────
// Some indicators have a companion that says how much of the underlying records
// were usable. When a post draws one, the card states that coverage in its note,
// and the accuracy panel warns about places below the threshold.
export const COVERAGE = {
  local_winners_women_share: {
    variable: 'local_winners_sex_known',
    threshold: 80,
    text: (med, min) => `Sex is recorded for a median ${med}% of winners per place (lowest ${min}%).`,
  },
};

const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Adds spec.coverage and a coverage sentence to the note, when the drawn indicator has a coverage companion. */
export async function withCoverage(spec) {
  const sql = String(spec.sql || '');
  const v = /variable\s*=\s*'([a-z0-9_]+)'/i.exec(sql)?.[1];
  const cov = v && COVERAGE[v];
  if (!cov) return spec;
  const period = /period\s*=\s*'([0-9A-Za-z-]+)'/i.exec(sql)?.[1];
  const codes = (spec.data || []).map(d => d.code).filter(c => /^PH\d+$/.test(String(c || '')));
  try {
    const where = [`variable = '${cov.variable}'`, period ? `period = '${period}'` : null, codes.length ? `place IN (${codes.map(c => `'${c}'`).join(',')})` : null].filter(Boolean).join(' AND ');
    const r = await pdcQuery(`SELECT place, value FROM v_obs WHERE ${where} LIMIT 5000`);
    const vals = r.rows.map(x => +x[1]).filter(Number.isFinite);
    if (!vals.length) return { ...spec, coverage: { variable: cov.variable, missing: true, threshold: cov.threshold } };
    const pct = vals.map(x => (x <= 1 ? x * 100 : x));
    const med = Math.round(median(pct)), min = Math.round(Math.min(...pct));
    const low = pct.filter(x => x < cov.threshold).length;
    const sentence = cov.text(med, min);
    const note = spec.note && !spec.note.includes(sentence) ? `${spec.note} ${sentence}` : (spec.note || sentence);
    return { ...spec, note, coverage: { variable: cov.variable, median: med, min, low, threshold: cov.threshold, sql: `SELECT place, value FROM v_obs WHERE ${where}` } };
  } catch {
    return { ...spec, coverage: { variable: cov.variable, missing: true, threshold: cov.threshold } };
  }
}
