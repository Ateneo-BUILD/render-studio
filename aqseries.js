/**
 * Air-sensor series for Render Studio posts and stories, from Breathe Metro Manila
 * (Clarity sensors). Clarity data is display only: these summaries feed drawn
 * charts and are never offered as a raw download.
 */

// Metro Manila cities (PSGC) with their centre points. A sensor counts for the
// nearest city centre within MAX_KM; others are left out of the city view.
const NCR_CITIES = [["PH1381300", "Quezon City", 14.6788, 121.0616], ["PH1380600", "City of Manila", 14.5973, 120.9839], ["PH1380100", "City of Caloocan", 14.7502, 121.043], ["PH1381500", "City of Taguig", 14.5143, 121.0609], ["PH1381200", "City of Pasig", 14.5835, 121.0808], ["PH1381600", "City of Valenzuela", 14.7153, 120.9722], ["PH1381000", "City of Para\u00f1aque", 14.4851, 121.0172], ["PH1380300", "City of Makati", 14.5553, 121.021], ["PH1380200", "City of Las Pi\u00f1as", 14.4375, 120.999], ["PH1380800", "City of Muntinlupa", 14.3991, 121.0325], ["PH1380700", "City of Marikina", 14.6483, 121.1088], ["PH1381100", "Pasay City", 14.5334, 121.0049], ["PH1380500", "City of Mandaluyong", 14.5864, 121.0395], ["PH1380400", "City of Malabon", 14.6737, 120.9599], ["PH1380900", "City of Navotas", 14.6743, 120.9364], ["PH1381400", "City of San Juan", 14.6031, 121.0362], ["PH1381701", "Pateros", 14.5434, 121.0688]];
const MAX_KM = 7;

function km(a, b, c, d) {
  const r = Math.PI / 180, x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r;
  return Math.sqrt(x * x + y * y) * 6371;
}

const round1 = (v) => Math.round(v * 10) / 10;
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

/**
 * nearby: [{ ds_id, sensor_name, lat, lon }] from /aqi/nearest
 * hist:   { ds_id: [{ hour, pm25 }] } from /aqi/history-range-all
 * Returns hourly Metro Manila averages (Manila time), daily averages, and city averages.
 */
export function aqSeries(nearby = [], hist = {}) {
  const city = new Map();
  for (const s of nearby) {
    if (s.lat == null || s.lon == null) continue;
    let best = null;
    for (const [code, name, lat, lon] of NCR_CITIES) {
      const d = km(s.lat, s.lon, lat, lon);
      if (d <= MAX_KM && (!best || d < best.d)) best = { code, name, d };
    }
    if (best) city.set(s.ds_id, best);
  }
  const byHour = new Map(), byCity = new Map();
  let first = null, last = null, used = 0;
  for (const [ds, rows] of Object.entries(hist)) {
    if (!city.has(ds) || !Array.isArray(rows)) continue;
    used++;
    for (const r of rows) {
      if (r.pm25 == null || !Number.isFinite(+r.pm25)) continue;
      const local = new Date(new Date(r.hour).getTime() + 8 * 3600_000).toISOString().slice(0, 13); // Manila hour
      if (!byHour.has(local)) byHour.set(local, []);
      byHour.get(local).push(+r.pm25);
      const c = city.get(ds);
      if (!byCity.has(c.code)) byCity.set(c.code, { name: c.name, vals: [] });
      byCity.get(c.code).vals.push(+r.pm25);
      if (!first || r.hour < first) first = r.hour;
      if (!last || r.hour > last) last = r.hour;
    }
  }
  const hours = [...byHour].sort(([a], [b]) => a.localeCompare(b)).filter(([, v]) => v.length >= 3);
  const days = new Map();
  for (const [h, v] of hours) { const d = h.slice(0, 10); if (!days.has(d)) days.set(d, []); days.get(d).push(...v); }
  const label = (h) => `${h.slice(5, 10).replace('-', '/')} ${h.slice(11, 13)}:00`;
  return {
    source: 'Clarity sensors via Breathe Metro Manila (display only)',
    sensors: used,
    from: first, to: last,
    hourly: hours.map(([h, v]) => ({ label: label(h), value: round1(mean(v)), n: v.length })),
    daily: [...days].map(([d, v]) => ({ label: d, value: round1(mean(v)) })),
    cities: [...byCity].map(([code, c]) => ({ label: c.name, value: round1(mean(c.vals)), code })).sort((a, b) => b.value - a.value),
  };
}
