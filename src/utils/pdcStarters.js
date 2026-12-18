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
    id: 'pogo-chinese-arrivals',
    topic: 'POGO era',
    question: 'How many Chinese visitors arrived each year, 2015 to 2025?',
    chart: 'line', label: 'year', value: 'chinese_arrivals', unit: 'visitors',
    sql: `SELECT year, value AS chinese_arrivals
FROM pogo_panel
WHERE series = 'cn_arrivals'
ORDER BY year`,
  },
  {
    id: 'pogo-condo-vacancy',
    topic: 'POGO era',
    question: 'How did Metro Manila condo vacancy change after the POGO ban?',
    chart: 'line', label: 'year', value: 'condo_vacancy_pct', unit: '%',
    sql: `SELECT year, value AS condo_vacancy_pct
FROM pogo_panel
WHERE series = 'condo_vacancy_pct'
ORDER BY year`,
  },
  {
    id: 'pogo-condo-sales',
    topic: 'POGO era',
    question: 'How many pre-selling condo units sold in Metro Manila each year?',
    chart: 'bar', label: 'year', value: 'condo_units_sold', unit: 'units',
    sql: `SELECT year, value AS condo_units_sold
FROM pogo_panel
WHERE series = 'condo_takeup_units'
ORDER BY year`,
  },
];

export const PDC_STARTERS = ALL_STARTERS.filter(s => !HELD.has(s.id));
