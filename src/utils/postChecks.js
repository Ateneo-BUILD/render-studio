/**
 * Accuracy checks for post cards.
 *
 * Three layers, each answering "is what I'm about to publish correct?":
 *   1. checkSpec(spec)            the post's own content: numbers, labels, answer sentence, source
 *   2. checkRendered(svg, spec)   the SVG that was actually drawn: every value label, bar length
 *                                 and point position is read back from the DOM and compared
 *   3. recheckAgainstSource(spec) re-runs the saved SQL on PH Data Commons and compares row by row
 *
 * Each check returns { level: 'pass' | 'warn' | 'fail', text }.
 */

import { formatPostValue, POST_BAR_MAX_ROWS, resolveTheme, mapColorScale, racePeriods, raceRows, RACE_TOP } from '../components/Preview/PostCard.jsx';
import { pdcQuery } from './pdc.js';
import { presidentBands } from './presidents.js';

const pass = (text) => ({ level: 'pass', text });
const warn = (text) => ({ level: 'warn', text });
const fail = (text) => ({ level: 'fail', text });

const SUFFIX = { K: 1e3, M: 1e6, B: 1e9, T: 1e12 };

/** Numbers written in a sentence: "₱98.0B", "1,364", "66%", "4.1 trillion". */
export function numbersIn(text = '') {
  const out = [];
  const re = /(₱|PHP\s?)?(-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(?![\d,]|st\b|nd\b|rd\b|th\b)\s?(K|M|B|T|thousand|million|billion|trillion)?\b\s?(%|percent\b)?/gi;
  // dates and clock times ("Dec 24", "Jan 2, 2026", "12/15", "06:00", "2025-12-29") are not data claims
  const clean = String(text).replace(/\u2212/g, '-')  // d3 writes negatives with a true minus sign
    .replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2}\b(,\s*\d{4})?/g, ' ')
    .replace(/\b\d{4}-\d{2}(-\d{2})?\b/g, ' ')
    .replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}\b/g, ' ');
  for (const m of clean.matchAll(re)) {
    let v = parseFloat(m[2].replace(/,/g, ''));
    if (Number.isNaN(v)) continue;
    const suf = (m[3] || '').toLowerCase();
    const mult = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, b: 1e9, billion: 1e9, t: 1e12, trillion: 1e12 }[suf] || 1;
    const raw = m[0].trim();
    // a bare year or a congress number is not a claim about the data
    if (!m[1] && !m[3] && !m[4] && /^(19|20)\d{2}$/.test(m[2])) continue;
    out.push({ raw, value: v * mult, pct: !!m[4], decimals: (m[2].split('.')[1] || '').length, scale: mult });
  }
  return out;
}

function closeEnough(claim, actual) {
  // a claim written with d decimals at a given scale is right if it rounds the actual value
  const unit = claim.scale * Math.pow(10, -claim.decimals);
  return Math.abs(claim.value - actual) <= unit / 2 + 1e-9 * Math.abs(actual);
}

/**
 * Numbers in a sentence that no chart value supports (directly, or as a ratio
 * or % change between two values). Small bare integers ("3 regions") are skipped.
 */
export function unsupportedNumbers(text, data = []) {
  const claims = numbersIn(text).filter(c => !(c.scale === 1 && !c.pct && Number.isInteger(c.value) && c.value < 10));
  const vals = data.map(d => +d.value).filter(Number.isFinite);
  const derived = [];
  for (const a of vals) for (const b of vals) if (a !== b && b) {
    derived.push(a / b);
    derived.push(((a - b) / Math.abs(b)) * 100);
  }
  const unmatched = claims.filter(c => {
    const pool = c.pct ? [...vals, ...derived] : vals;
    return !pool.some(v => closeEnough(c, v) || closeEnough(c, Math.abs(v)));
  }).filter(c => !(c.scale === 1 && derived.some(v => closeEnough(c, v))));
  return { claims, unmatched };
}

// ── 1. Content ───────────────────────────────────────────────────────────────

export function checkSpec(spec) {
  const checks = [];
  const data = spec.data || [];
  const bad = data.filter(d => d.value == null || !Number.isFinite(+d.value));
  if (!data.length) checks.push(fail('The post has no data rows.'));
  else if (bad.length) checks.push(fail(`${bad.length} row(s) have no number: ${bad.map(d => d.label || '(blank)').join(', ')}.`));
  else checks.push(pass(`${data.length} data rows, all numeric.`));

  if (spec.chart === 'race') {
    const periods = racePeriods(spec);
    const noPeriod = data.filter(d => d.period == null || d.period === '');
    if (noPeriod.length) checks.push(fail(`${noPeriod.length} row(s) have no period, so the race can't place them.`));
    const thin = periods.filter(p => raceRows(spec, p).length < RACE_TOP);
    if (thin.length) checks.push(warn(`Fewer than ${RACE_TOP} rows in: ${thin.join(', ')}.`));
    else checks.push(pass(`${periods.length} periods (${periods[0]}–${periods[periods.length - 1]}), each with at least ${RACE_TOP} rows.`));
    const keys = data.map(d => `${d.period}|${d.label}`);
    const dk = keys.filter((x, i) => keys.indexOf(x) !== i);
    if (dk.length) checks.push(fail(`Same label twice in one period: ${[...new Set(dk)].slice(0, 3).join(', ')}.`));
    if (data.some(d => +d.value < 0)) checks.push(fail('Bars start at zero and cannot show negative values.'));
    const missingNotes = spec.periodNotes ? periods.filter(p => !spec.periodNotes[p]) : [];
    if (missingNotes.length) checks.push(warn(`No side note for: ${missingNotes.join(', ')}.`));
  }

  const labels = spec.chart === 'race' ? [] : data.map(d => String(d.label));
  const dupes = labels.filter((l, i) => labels.indexOf(l) !== i);
  if (dupes.length) checks.push(warn(`Repeated labels: ${[...new Set(dupes)].join(', ')}. Readers can't tell those bars apart.`));
  if (labels.some(l => !l.trim())) checks.push(warn('Some rows have a blank label.'));

  if ((spec.chart || 'bar') === 'bar') {
    if (data.length > POST_BAR_MAX_ROWS) checks.push(warn(`Only the top ${POST_BAR_MAX_ROWS} of ${data.length} rows are drawn. Say so in the note or question.`));
    if (data.some(d => +d.value < 0)) checks.push(fail('Bars start at zero and cannot show negative values. Use a line instead.'));
  }
  if (spec.chart === 'line') {
    const xs = data.map(d => String(d.label));
    const sorted = [...xs].sort();
    if (xs.join('|') !== sorted.join('|')) checks.push(warn('Line points are not in time order.'));
  }
  if (spec.bands === 'presidents') {
    const ys = data.map(d => +d.label);
    const yearly = spec.chart === 'line' && ys.every((v, i) => Number.isInteger(v) && (i === 0 || v === ys[i - 1] + 1));
    if (!yearly) checks.push(fail('Administration bands need a line chart over consecutive whole years.'));
    else {
      checks.push(pass(`Administration bands come from official term dates (${presidentBands(ys[0], ys[ys.length - 1]).length} Presidents); handover years are split at 30 June.`));
      if (!spec.shocks && !/lag|shock|crisis|pandemic|not cause/i.test(`${spec.note || ''} ${spec.answer || ''}`))
        checks.push(warn('A chart by President can read as cause and effect. Turn on shock markers or say in the note that policies act with a lag and outside events matter.'));
    }
  }
  if (spec.chart === 'kpi' && data.length > 1) checks.push(warn(`One big number shows only the first row (${data[0].label}); ${data.length - 1} more rows are hidden.`));

  // value labels survive rounding
  const rough = data.filter(d => {
    const shown = numbersIn(formatPostValue(d.value, spec.unit))[0];
    return shown && !closeEnough(shown, +d.value);
  });
  if (rough.length) checks.push(warn(`Rounding changes ${rough.length} value label(s) beyond normal rounding.`));

  // a zero next to non-zero values is often missing data written as 0
  const zeros = data.filter(d => +d.value === 0);
  if (zeros.length && zeros.length < data.length) checks.push(warn(`${zeros.length} row(s) are exactly 0: ${zeros.slice(0, 4).map(d => d.label).join(', ')}${zeros.length > 4 ? '…' : ''}. Confirm 0 is real and not missing data before posting.`));

  const hl = spec.highlight || [];
  const missingHl = hl.filter(h => !labels.includes(h));
  if (missingHl.length) checks.push(warn(`Highlight names a label that isn't in the data: ${missingHl.join(', ')}.`));

  // every number in the answer sentence must come from the data (or be a ratio / % change of it)
  const { claims, unmatched: reallyUnmatched } = unsupportedNumbers(spec.answer, data);
  if (!claims.length) checks.push(pass('The answer quotes no numbers, so nothing to cross-check.'));
  else if (reallyUnmatched.length) checks.push(fail(`The answer says ${reallyUnmatched.map(c => `“${c.raw}”`).join(', ')}, which doesn't match any value in the chart data.`));
  else checks.push(pass(`All ${claims.length} number(s) in the answer match the chart data.`));

  // coverage: how complete the drawn figure is
  if (spec.coverage?.missing) checks.push(warn(`This indicator has a completeness measure (${spec.coverage.variable}) that PH Data Commons could not return. State the coverage in the note before posting.`));
  else if (spec.coverage) {
    if (spec.coverage.low) checks.push(warn(`${spec.coverage.low} place(s) fall below ${spec.coverage.threshold}% coverage (lowest ${spec.coverage.min}%). Treat their values with care.`));
    else checks.push(pass(`Coverage is at least ${spec.coverage.threshold}% everywhere (median ${spec.coverage.median}%).`));
  }
  if (spec.displayOnly) checks.push(pass('Live sensor data: shown as drawn summaries only, never as raw rows.'));

  if (!String(spec.source || '').trim()) checks.push(fail('No source line. Every post needs one.'));
  else checks.push(pass('Source line present.'));
  if (spec.sql) checks.push(pass('The query is saved with the post, so it can be re-checked.'));
  else if (!spec.displayOnly) checks.push(warn('No query is saved with this post, so its numbers cannot be re-checked against the source.'));
  return checks;
}

// ── 2. What was actually drawn ──────────────────────────────────────────────

export function checkRendered(svg, spec) {
  if (!svg) return [warn('The post has not been drawn yet.')];
  if (spec.chart === 'race') {
    // check the period on screen as a plain ranked bar chart of that period's top rows
    const period = svg.querySelector('[data-race-period]')?.getAttribute('data-race-period');
    const rows = raceRows(spec, period).slice(0, RACE_TOP);
    const out = checkRendered(svg, { ...spec, chart: 'bar', data: rows, keepOrder: false, _racePeriod: period });
    const drawnOrder = [...svg.querySelectorAll('[data-bar]')].sort((a, b) => +a.getAttribute('y') - +b.getAttribute('y')).map(el => el.dataset.bar);
    const want = rows.map(d => d.label);
    if (drawnOrder.length && drawnOrder.join('|') !== want.join('|')) out.push(fail(`${period}: bars are not in rank order.`));
    else if (drawnOrder.length) out.push(pass(`${period}: ${drawnOrder.length} bars in rank order.`));
    return out;
  }
  const checks = [];
  const W = +svg.dataset.exportWidth;

  // value labels read back from the SVG
  const labels = [...svg.querySelectorAll('[data-vlabel]')];
  const wrongText = labels.filter(el => el.textContent !== formatPostValue(+el.dataset.value, spec.unit));
  const dataVals = new Map((spec.data || []).map(d => [String(d.label), +d.value]));
  const wrongValue = labels.filter(el => dataVals.has(el.dataset.vlabel) && dataVals.get(el.dataset.vlabel) !== +el.dataset.value);
  if (wrongText.length || wrongValue.length) checks.push(fail(`${wrongText.length + wrongValue.length} drawn value label(s) differ from the data.`));
  else if (labels.length) checks.push(pass(`${labels.length} drawn value label(s) read back and match the data.`));

  // bars: length must be proportional to value from a zero baseline
  const bars = [...svg.querySelectorAll('[data-bar]')].map(el => ({ label: el.dataset.bar, v: +el.dataset.value, w: +el.getAttribute('width') }));
  if (bars.length) {
    const ref = bars.reduce((a, b) => (b.v > a.v ? b : a));
    const k = ref.w / ref.v;
    const off = bars.filter(b => b.w > 2.5 && Math.abs(b.w - b.v * k) > 0.75);
    if (off.length) checks.push(fail(`Bar length is off for: ${off.map(b => b.label).join(', ')}.`));
    else checks.push(pass(`${bars.length} bars start at zero and are drawn to scale.`));
    const expectRows = Math.min((spec.data || []).filter(d => d.value != null).length, POST_BAR_MAX_ROWS);
    if (bars.length !== expectRows) checks.push(fail(`Drew ${bars.length} bars for ${expectRows} rows.`));
  }

  // line: every point's height must sit on one linear scale
  const pts = [...svg.querySelectorAll('[data-pt]')].map(el => ({ label: el.dataset.pt, v: +el.dataset.value, y: +el.getAttribute('cy') }));
  if (pts.length >= 2) {
    const a = pts.reduce((m, p) => (p.v < m.v ? p : m)), b = pts.reduce((m, p) => (p.v > m.v ? p : m));
    const k = a.v === b.v ? 0 : (b.y - a.y) / (b.v - a.v);
    const off = pts.filter(p => Math.abs(a.y + (p.v - a.v) * k - p.y) > 0.75);
    if (off.length) checks.push(fail(`Line points off scale: ${off.map(p => p.label).join(', ')}.`));
    else checks.push(pass(`${pts.length} line points sit exactly on the value scale.`));
  }

  // administration bands: each drawn band must match the term dates, in order, with no gaps
  const drawnBands = [...svg.querySelectorAll('[data-band]')].map(el => ({ id: el.dataset.band, from: +el.dataset.from, to: +el.dataset.to }));
  if (spec.bands === 'presidents' && drawnBands.length) {
    const ys = (spec.data || []).map(d => +d.label);
    const want = presidentBands(ys[0], ys[ys.length - 1]);
    const bad = want.filter((b, i) => !drawnBands[i] || drawnBands[i].id !== b.id || Math.abs(drawnBands[i].from - b.from) > 0.002 || Math.abs(drawnBands[i].to - b.to) > 0.002);
    const gaps = drawnBands.slice(1).filter((b, i) => Math.abs(b.from - drawnBands[i].to) > 0.002);
    if (bad.length || gaps.length || drawnBands.length !== want.length) checks.push(fail(`Administration bands don't match the term dates: ${bad.map(b => b.label).join(', ') || 'gap between terms'}.`));
    else checks.push(pass(`${drawnBands.length} administration bands drawn on the exact term dates, no gaps.`));
  }

  // map: every coloured shape must carry its row's colour; every row should land on a shape
  const shapes = [...svg.querySelectorAll('[data-shape]')];
  if (spec.chart === 'map') {
    const t = resolveTheme(spec);
    const rows = (spec.data || []).filter(d => d.code && d.value != null);
    const color = mapColorScale(rows, t);
    const byCode = new Map(rows.map(d => [String(d.code), +d.value]));
    const filled = shapes.filter(el => el.dataset.code);
    const wrongFill = filled.filter(el => {
      const v = byCode.get(el.dataset.code);
      return v == null || +el.dataset.value !== v || el.getAttribute('fill') !== color(v);
    });
    if (!shapes.length) checks.push(warn('The map is still loading.'));
    else if (wrongFill.length) checks.push(fail(`${wrongFill.length} map area(s) are coloured differently from their value.`));
    else checks.push(pass(`${filled.length} map areas coloured from their own row, on one 5-step scale.`));
    const onMap = new Set(filled.map(el => el.dataset.code));
    const off = rows.filter(d => !onMap.has(String(d.code)));
    const cities = off.filter(d => /\(independent city\)/i.test(d.label));
    const other = off.filter(d => !cities.includes(d));
    if (shapes.length && other.length) checks.push(warn(`${other.length} row(s) have no area on this map: ${other.slice(0, 5).map(d => d.label).join(', ')}${other.length > 5 ? '…' : ''}.`));
    if (shapes.length && cities.length) checks.push(warn(`${cities.length} independent cities are not drawn. Their area sits inside a province, so the province shows only its own value.`));
    const noCode = (spec.data || []).filter(d => !d.code).length;
    if (noCode) checks.push(fail(`${noCode} row(s) have no PSGC place code, so they can't be placed on the map.`));
  }

  // nothing cut off or running past the card
  let cut = 0, outside = 0;
  const sr = svg.getBoundingClientRect();
  const k = sr.width ? W / sr.width : 1;
  for (const t of svg.querySelectorAll('text')) {
    if (t.textContent.endsWith('…')) cut++;
    const r = t.getBoundingClientRect();
    if (r.width && ((r.left - sr.left) * k < -1 || (r.right - sr.left) * k > W + 1)) outside++;
  }
  if (cut) checks.push(warn(`${cut} line(s) of text were shortened with “…”. Shorten the question, answer or source.`));
  if (outside) checks.push(fail(`${outside} text item(s) run past the edge of the card.`));
  if (!cut && !outside) checks.push(pass('All text fits on the card, nothing truncated.'));
  return checks;
}

// ── 3. Against the source ───────────────────────────────────────────────────

export async function recheckAgainstSource(spec) {
  if (!spec.sql) return [warn('No saved query to re-run.')];
  const result = await pdcQuery(spec.sql);
  const cols = result.columns;
  const li = cols.indexOf(spec.columns?.label ?? cols[0]);
  const vi = cols.indexOf(spec.columns?.value ?? cols.find((c, i) => i !== li && typeof result.rows[0]?.[i] === 'number'));
  if (li < 0 || vi < 0) return [warn('Could not tell which columns the post used. Re-make the post from the Data library.')];
  const pi = spec.columns?.period ? cols.indexOf(spec.columns.period) : -1;
  const key = (label, period) => (pi >= 0 ? `${period}|${label}` : String(label));
  const fresh = new Map(result.rows.map(r => [key(r[li], r[pi]), r[vi] == null ? null : +r[vi]]));
  const changed = [], missing = [];
  for (const d of spec.data || []) {
    const kk = key(d.label, d.period);
    if (!fresh.has(kk)) { missing.push(pi >= 0 ? `${d.label} (${d.period})` : d.label); continue; }
    const v = fresh.get(kk);
    const tol = 1e-9 * Math.max(1, Math.abs(v));
    if (v == null || Math.abs(v - +d.value) > tol) changed.push(`${d.label}${pi >= 0 ? ` (${d.period})` : ''}: post ${formatPostValue(d.value, spec.unit)}, source ${formatPostValue(v, spec.unit)}`);
  }
  const checks = [];
  if (!changed.length && !missing.length) checks.push(pass(`Re-ran the query: all ${(spec.data || []).length} numbers match PH Data Commons today.`));
  if (changed.length) checks.push(fail(`Differs from the source now: ${changed.join('; ')}.`));
  if (missing.length) checks.push(fail(`Not in today's query result: ${missing.join(', ')}.`));
  const order = result.rows.slice(0, (spec.data || []).length).map(r => String(r[li]));
  if ((spec.chart || 'bar') === 'bar' && !spec.keepOrder && !(spec.columns && spec.columns.period)) {
    const extra = order.filter(l => !(spec.data || []).some(d => String(d.label) === l));
    if (extra.length) checks.push(warn(`The source now also ranks ${extra.join(', ')} in the top ${order.length}.`));
  }
  return checks;
}

export function summarize(checks) {
  const n = { pass: 0, warn: 0, fail: 0 };
  for (const c of checks) n[c.level]++;
  return n;
}
