/**
 * Philippine Presidents since 1986, with exact dates of office.
 * One table for every chart that tags periods by administration (budget race, economic
 * indicators). Dates: Official Gazette, "Presidents of the Philippines" (inaugurations at noon,
 * 30 June under the 1987 Constitution, Art. VII Sec. 4; Arroyo sworn in 20 Jan 2001).
 *
 * Year rule (used for term summaries): a calendar year counts toward a President only when
 * they held office for all or nearly all of it (more than 300 days). Handover years (1992,
 * 1998, 2010, 2016, 2022) are split between two Presidents and are shown, but left out of
 * term averages. 2001 counts for Arroyo (345 days).
 */
export const PRESIDENTS = [
  { id: 'aquino-c', name: 'Corazon C. Aquino', short: 'C. Aquino', start: '1986-02-25', end: '1992-06-30' },
  { id: 'ramos', name: 'Fidel V. Ramos', short: 'Ramos', start: '1992-06-30', end: '1998-06-30' },
  { id: 'estrada', name: 'Joseph Ejercito Estrada', short: 'Estrada', start: '1998-06-30', end: '2001-01-20' },
  { id: 'arroyo', name: 'Gloria Macapagal Arroyo', short: 'Arroyo', start: '2001-01-20', end: '2010-06-30' },
  { id: 'aquino-b', name: 'Benigno S. Aquino III', short: 'Aquino III', start: '2010-06-30', end: '2016-06-30' },
  { id: 'duterte', name: 'Rodrigo Roa Duterte', short: 'Duterte', start: '2016-06-30', end: '2022-06-30' },
  { id: 'marcos-jr', name: 'Ferdinand R. Marcos Jr.', short: 'Marcos Jr.', start: '2022-06-30', end: null },
];

const DAY = 86400000;
const toDate = (s) => (s ? new Date(`${s}T00:00:00Z`) : new Date());

/** Fractional year of a date: 2016-06-30 -> 2016.49 */
export function yearFrac(s) {
  const d = toDate(s);
  const y = d.getUTCFullYear();
  const a = Date.UTC(y, 0, 1), b = Date.UTC(y + 1, 0, 1);
  return y + (d.getTime() - a) / (b - a);
}

/** Days a President held office in calendar year y. */
export function daysInYear(p, y) {
  const a = Math.max(toDate(p.start).getTime(), Date.UTC(y, 0, 1));
  const b = Math.min(toDate(p.end).getTime(), Date.UTC(y + 1, 0, 1));
  return Math.max(0, Math.round((b - a) / DAY));
}

/** Who held office in year y: { main, full, shares: [{ id, days }] }. full = counts toward term averages. */
export function presidentOfYear(y) {
  const shares = PRESIDENTS.map(p => ({ id: p.id, days: daysInYear(p, +y) })).filter(s => s.days > 0)
    .sort((a, b) => b.days - a.days);
  if (!shares.length) return null;
  const main = PRESIDENTS.find(p => p.id === shares[0].id);
  return { main, full: shares[0].days > 300, shares };
}

/** Bands for a chart over years [y0, y1]: [{ id, label, from, to }] in fractional years, clipped. */
export function presidentBands(y0, y1) {
  const lo = +y0, hi = +y1 + 1;
  return PRESIDENTS.map(p => ({ id: p.id, label: p.short, from: Math.max(lo, yearFrac(p.start)), to: Math.min(hi, p.end ? yearFrac(p.end) : hi) }))
    .filter(b => b.to > b.from);
}

/**
 * Events that moved the economy whatever the administration. Shown as markers so a chart by
 * President does not read as simple cause and effect.
 */
export const SHOCKS = [
  { year: 1990, label: 'Luzon earthquake, Gulf oil shock' },
  { year: 1991, label: 'Pinatubo eruption, power crisis' },
  { year: 1997, label: 'Asian financial crisis' },
  { year: 2008, label: 'Global financial crisis' },
  { year: 2013, label: 'Typhoon Yolanda' },
  { year: 2020, label: 'COVID-19 lockdowns' },
  { year: 2022, label: 'Global food and oil price spike' },
];
