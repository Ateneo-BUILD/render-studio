/**
 * Starter questions for PH Data Commons. Each one is a tested SELECT that the
 * pdc-query service accepts (unqualified pdc tables, no quotes around names).
 * chart: how the answer is drawn by default (bar = ranking, line = over time, kpi = one number).
 */
// Held: 2025 women-share values are being corrected at the source layer (sex unknown for 25% of winners).
const HELD = new Set([]); // women-share starters released after layer pg-4465b675 (17 Dec 2026)

const ALL_STARTERS = [
  {
    id: 'flood-by-region',
    topic: 'Public works',
    question: 'Which regions received the most flood-control money since 2018?',
    chart: 'bar', label: 'region', value: 'contract_cost_php', unit: 'PHP',
    sql: `SELECT region_as_listed AS region, SUM(contract_cost_php) AS contract_cost_php, COUNT(*) AS projects
FROM flood_project
WHERE region_as_listed IS NOT NULL
GROUP BY region_as_listed
ORDER BY contract_cost_php DESC
LIMIT 10`,
  },
  {
    id: 'gaa-growth',
    topic: 'Budget',
    question: 'How much has the national budget grown since 2020?',
    chart: 'line', label: 'fiscal_year', value: 'total_php', unit: 'PHP',
    sql: `SELECT fiscal_year, SUM(amount) AS total_php
FROM budget
WHERE budget_type = 'GAA'
GROUP BY fiscal_year
ORDER BY fiscal_year
LIMIT 20`,
  },
  {
    id: 'fast-broadband',
    topic: 'Connectivity',
    question: 'Which cities and towns have the fastest fixed broadband?',
    chart: 'bar', label: 'place', value: 'mbps', unit: 'Mbps',
    sql: `SELECT o.place_name AS place, ROUND(o.value, 1) AS mbps, t.value AS tests
FROM v_obs o
JOIN v_obs t ON t.place = o.place AND t.period = o.period AND t.variable = 'fixed_tests'
WHERE o.variable = 'fixed_download_mbps' AND o.period = '2026-Q3' AND o.place_type = 'city' AND t.value >= 500
ORDER BY mbps DESC
LIMIT 10`,
  },
  {
    id: 'bills-per-congress',
    topic: 'Congress',
    question: 'How many bills does each Congress file?',
    chart: 'bar', label: 'congress', value: 'bills', unit: 'bills', keepOrder: true,
    sql: `SELECT 'Congress ' || congress AS congress, COUNT(*) AS bills
FROM bill
WHERE congress >= 13
GROUP BY congress
ORDER BY congress
LIMIT 20`,
  },
  {
    id: 'audit-opinions',
    topic: 'Audits',
    question: 'What audit opinions did COA give LGUs in 2025?',
    chart: 'bar', label: 'opinion', value: 'lgus', unit: 'LGUs',
    sql: `SELECT opinion, COUNT(*) AS lgus
FROM lgu_audit_opinion
WHERE year = 2025
GROUP BY opinion
ORDER BY lgus DESC
LIMIT 10`,
  },
  {
    id: 'women-local-seats',
    topic: 'Elections',
    question: 'In which provinces did women win the most local seats in 2025?',
    chart: 'bar', label: 'province', value: 'women_share_pct', unit: '%',
    sql: `SELECT place_name AS province, ROUND(value, 1) AS women_share_pct, place AS code
FROM v_obs
WHERE variable = 'local_winners_women_share' AND period = '2025' AND place_type = 'province' AND place_name NOT LIKE '%(%'
ORDER BY women_share_pct DESC
LIMIT 10`,
  },
  {
    id: 'women-local-seats-map',
    topic: 'Elections',
    question: 'Where did women win local seats in 2025? Share of mayor, vice mayor and councilor seats',
    chart: 'map', label: 'place', value: 'women_share_pct', unit: '%',
    sql: `SELECT place_name AS place, ROUND(value, 1) AS women_share_pct, place AS code
FROM v_obs
WHERE variable = 'local_winners_women_share' AND period = '2025' AND place_type = 'province'
ORDER BY women_share_pct DESC
LIMIT 200`,
  },
  {
    id: 'ncr-pm25',
    topic: 'Air quality',
    question: 'How has fine-particle pollution (PM2.5) in Metro Manila changed since 2023?',
    chart: 'line', label: 'year', value: 'pm25', unit: 'µg/m³',
    sql: `SELECT substr(o.period, 1, 4) AS year, ROUND(AVG(o.value), 1) AS pm25
FROM v_obs o
JOIN place p ON p.code = o.place
WHERE o.variable = 'cams_pm25' AND p.region = 'PH13' AND o.period < '2026-12'
GROUP BY substr(o.period, 1, 4)
ORDER BY year
LIMIT 10`,
  },
  {
    id: 'top-salary-agencies',
    topic: 'Government pay',
    question: 'Which agencies paid their officials the most in 2024?',
    chart: 'bar', label: 'agency', value: 'total_pay_php', unit: 'PHP',
    sql: `SELECT agency, SUM(total_pay_php) AS total_pay_php, SUM(officials) AS officials
FROM salary_agency_year
WHERE year = 2024
GROUP BY agency
ORDER BY total_pay_php DESC
LIMIT 10`,
  },
  {
    id: 'startup-cities',
    topic: 'Startups',
    question: 'Which cities host the most startups, investors and tech firms?',
    chart: 'bar', label: 'city', value: 'organisations', unit: 'organisations',
    sql: `SELECT place_name AS city, value AS organisations
FROM v_obs
WHERE variable = 'organisations' AND place_type = 'city'
ORDER BY organisations DESC
LIMIT 10`,
  },
  {
    id: 'econ-gdp-growth',
    topic: 'Economy by President',
    question: 'How fast did the economy grow under each President?',
    chart: 'line', label: 'year', value: 'gdp_growth_pct', unit: '%',
    caveat: 'Bands: terms, split at 30 June. Policies act with lags; dashed lines mark outside shocks.',
    post: { source: 'PSA national accounts via World Bank WDI', bands: 'presidents', shocks: true, format: 'square', style: { bg: '#ffffff', ink: '#0e1a2b', muted: '#4a5566', accent: '#1f5aa6', head: 'sans' } },
    sql: `SELECT year, ROUND(value, 1) AS gdp_growth_pct
FROM macro_annual
WHERE indicator = 'gdp_growth_pct'
ORDER BY year
LIMIT 60`,
  },
  {
    id: 'econ-inflation',
    topic: 'Economy by President',
    question: 'How fast did prices rise under each President?',
    chart: 'line', label: 'year', value: 'inflation_pct', unit: '%',
    caveat: 'Bands: terms, split at 30 June. Policies act with lags; dashed lines mark outside shocks.',
    post: { source: 'PSA consumer price index (2018=100)', bands: 'presidents', shocks: true, format: 'square', style: { bg: '#ffffff', ink: '#0e1a2b', muted: '#4a5566', accent: '#1f5aa6', head: 'sans' } },
    sql: `SELECT year, ROUND(value, 1) AS inflation_pct
FROM macro_annual
WHERE indicator = 'inflation_pct'
ORDER BY year
LIMIT 60`,
  },
  {
    id: 'econ-peso',
    topic: 'Economy by President',
    question: 'How many pesos did a US dollar cost under each President?',
    chart: 'line', label: 'year', value: 'php_per_usd', unit: 'PHP',
    caveat: 'Bands: terms, split at 30 June. Policies act with lags; dashed lines mark outside shocks. Higher means a weaker peso.',
    post: { source: 'Bangko Sentral ng Pilipinas, annual average rate', bands: 'presidents', shocks: true, format: 'square', style: { bg: '#ffffff', ink: '#0e1a2b', muted: '#4a5566', accent: '#1f5aa6', head: 'sans' } },
    sql: `SELECT year, ROUND(value, 1) AS php_per_usd
FROM macro_annual
WHERE indicator = 'php_per_usd'
ORDER BY year
LIMIT 60`,
  },
  {
    id: 'econ-unemployment',
    topic: 'Economy by President',
    question: 'How did unemployment move under each President since 2005?',
    chart: 'line', label: 'year', value: 'unemployment_pct', unit: '%',
    caveat: 'Bands: terms, split at 30 June. Policies act with lags; dashed lines mark outside shocks. PSA rates before 2005 are not comparable.',
    post: { source: 'PSA Labor Force Survey', bands: 'presidents', shocks: true, format: 'square', style: { bg: '#ffffff', ink: '#0e1a2b', muted: '#4a5566', accent: '#1f5aa6', head: 'sans' } },
    sql: `SELECT year, ROUND(value, 1) AS unemployment_pct
FROM macro_annual
WHERE indicator = 'unemployment_pct'
ORDER BY year
LIMIT 60`,
  },
  {
    id: 'econ-debt-gdp',
    topic: 'Economy by President',
    question: 'How did national government debt compare with the economy under each President?',
    chart: 'line', label: 'year', value: 'ng_debt_pct_gdp', unit: '%',
    caveat: 'Bands: terms, split at 30 June. Policies act with lags; dashed lines mark outside shocks. 1993 rise: old Central Bank debt taken over.',
    post: { source: 'Bureau of the Treasury (via DBM to 2023; BTr releases 2024–25)', bands: 'presidents', shocks: true, format: 'square', style: { bg: '#ffffff', ink: '#0e1a2b', muted: '#4a5566', accent: '#1f5aa6', head: 'sans' } },
    sql: `SELECT year, ROUND(value, 1) AS ng_debt_pct_gdp
FROM macro_annual
WHERE indicator = 'ng_debt_pct_gdp'
ORDER BY year
LIMIT 60`,
  },
  {
    id: 'econ-growth-avg',
    topic: 'Economy by President',
    question: 'Average GDP growth per President (full years in office)',
    chart: 'bar', label: 'president', value: 'avg_gdp_growth_pct', unit: '%', keepOrder: true,
    caveat: 'Full years in office only. Includes shocks no President controlled (1997-98, 2020); policies act with lags.',
    post: { source: 'PSA via World Bank WDI; terms from Official Gazette', format: 'square', keepOrder: true, highlight: ['Benigno S. Aquino III', 'Rodrigo Roa Duterte'], style: { bg: '#ffffff', ink: '#0e1a2b', muted: '#4a5566', accent: '#1f5aa6', head: 'sans' } },
    sql: `SELECT p.name AS president, ROUND(AVG(m.value), 1) AS avg_gdp_growth_pct, COUNT(*) AS full_years
FROM macro_annual m
JOIN president_term p ON p.id = m.president
WHERE m.indicator = 'gdp_growth_pct' AND m.full_year = 1
GROUP BY p.name, p.start_date
ORDER BY p.start_date
LIMIT 10`,
  },
];

export const PDC_STARTERS = ALL_STARTERS.filter(s => !HELD.has(s.id));
