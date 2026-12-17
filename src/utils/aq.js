/**
 * Air sensors (Clarity via Breathe Metro Manila) as post specs.
 * Display only: posts carry the drawn summary, never the raw readings.
 */
import { draftAnswer } from './pdc.js';

export async function aqSeries(days = 3) {
  const r = await fetch(`/api/aqi/series?days=${days}`, { credentials: 'include' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}

const fmtDay = (iso) => new Date(iso).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' });

export const AQ_VIEWS = [
  { id: 'hourly', label: 'Hour by hour, Metro Manila average', chart: 'line' },
  { id: 'daily', label: 'Day by day, Metro Manila average', chart: 'line' },
  { id: 'cities', label: 'By city (sensors near each city centre)', chart: 'bar' },
];

export function aqPostSpec(series, view) {
  const v = AQ_VIEWS.find(x => x.id === view) || AQ_VIEWS[0];
  const data = series[v.id] || [];
  const unit = 'µg/m³';
  const span = series.from ? `${fmtDay(series.from)} to ${fmtDay(series.to)}` : '';
  const title = v.id === 'cities' ? 'Where was the air dirtiest this week?' : 'How clean was Metro Manila’s air, hour by hour?';
  return {
    type: 'post',
    chart: v.chart,
    format: 'square',
    theme: 'paper',
    kicker: 'Air quality',
    title,
    answer: draftAnswer(data.map(({ label, value }) => ({ label, value })), v.chart, unit),
    unit,
    data: data.map(({ label, value, code }) => ({ label, value, ...(code ? { code } : {}) })),
    keepOrder: v.chart !== 'bar' || undefined,
    highlight: [],
    source: series.source,
    note: `Fine particles (PM2.5), average of ${series.sensors} sensors, ${span}. Measured, not modelled.`,
    displayOnly: true,
    queriedAt: new Date().toISOString().slice(0, 10),
  };
}
