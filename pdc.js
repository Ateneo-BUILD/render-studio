/**
 * Ateneo BUILD Database bridge for Render Studio.
 *
 * Render Studio never talks to the database directly. It forwards one SELECT at a
 * time to the public pdc-query function (read-only role, 8 s timeout, table and
 * function whitelist enforced there). Gemini, when configured, turns a plain
 * question into such a SELECT; the SQL always comes back to the user with the rows
 * and the sources it read, so every post can show its work.
 *
 * Routes (mounted after requireAuth):
 *   GET  /api/pdc/catalog          variables, datasets and tables (cached 10 min)
 *   POST /api/pdc/query  { sql }   rows + sources
 *   POST /api/pdc/ask    { question } sql + rows + sources + suggested chart
 *   GET  /api/pdc/private/catalog       Ateneo-only datasets (signed-in @ateneo.edu users)
 *   POST /api/pdc/private/query { sql } Ateneo-only rows, tier "private"
 *
 * The private tier is called server to server with the signed-in user's own Google
 * access token; the function checks the token with Google (verified @ateneo.edu,
 * this app's client ID) before it runs anything. Answers are marked internal.
 */

const PDC_QUERY_URL = process.env.PDC_QUERY_URL
  || 'https://sdezvgwldlojltmbawil.supabase.co/functions/v1/pdc-query';
const PDC_PRIVATE_URL = process.env.PDC_PRIVATE_URL
  || 'https://sdezvgwldlojltmbawil.supabase.co/functions/v1/pdc-private-query';
const PDC_SITE_URL = 'https://jobenilagan.com/phdatacommons-site/';
const GEMINI_MODELS = (process.env.PDC_GEMINI_MODELS || 'gemini-flash-latest,gemini-2.5-flash,gemini-2.0-flash').split(',');

// Which dataset each table reads from. Observation tables are resolved per variable.
const TABLE_DATASETS = {
  flood_project: ['dpwh-flood-control'],
  budget: ['dbm-gaa', 'bettergov-budget'],
  lgu_finance: ['bettergov-coa-lgu'], lgu_audit_opinion: ['bettergov-coa-lgu'], lgu_audit_findings: ['bettergov-coa-lgu'],
  source_document: ['bettergov-coa-lgu'],
  salary_agency_year: ['bettergov-salaries'],
  bill: ['bettergov-congress'], v_bill_source: ['bettergov-congress'],
  organisation: ['startuppulse'], org_psic: ['startuppulse'],
  school: ['ncr-schools'],
  air_quality_daily: ['cams'], air_sensor_reading: ['bmm-clarity'],
  place: ['census-2020'], v_city: ['census-2020'], v_province: ['census-2020'], place_alias: ['census-2020'],
};

// Ateneo BUILD Database is an Ateneo internal pilot (17 Dec 2026): pdc-query needs the signed-in user's
// Google access token, the same check as the Ateneo-only tier.
async function pdcSql(sql, token) {
  if (!token) throw Object.assign(new Error('The Ateneo BUILD Database is an Ateneo internal pilot. Sign in with an ateneo.edu account.'), { status: 403 });
  const r = await fetch(PDC_QUERY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ sql }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await r.json().catch(() => ({ ok: false, error: `The Ateneo BUILD Database answered HTTP ${r.status}` }));
  if (!r.ok || !data.ok) throw Object.assign(new Error(data.error || `HTTP ${r.status}`), { status: r.status === 401 ? 403 : r.status === 429 ? 429 : 400 });
  return data;
}

let catalogCache = null;
async function getCatalog(token) {
  if (catalogCache && Date.now() - catalogCache.at < 10 * 60_000) return catalogCache.data;
  const [vars, sets] = await Promise.all([
    pdcSql('SELECT id, name, unit, description, dataset, level, periods FROM variable ORDER BY dataset, id LIMIT 500', token),
    pdcSql('SELECT id, title, publisher, intermediary, licence, source_url, source_commit, catalog_page, note FROM dataset ORDER BY id LIMIT 200', token),
  ]);
  const toObjs = (d) => d.rows.map(r => Object.fromEntries(d.columns.map((c, i) => [c, r[i]])));
  const data = { variables: toObjs(vars), datasets: toObjs(sets), site: PDC_SITE_URL };
  catalogCache = { at: Date.now(), data };
  return data;
}

/* ─── How to cite ────────────────────────────────────────────────────────────
 * Joben (19 Dec 2026): students must know what to cite. Two kinds of table:
 *  - 'source'   PDC passes the publisher's figures through unchanged. Cite the
 *               publisher and its table, then "accessed via Ateneo BUILD Database".
 *  - 'computed' PDC built the numbers (corrections, rebuilds, merges, classifiers).
 *               Cite the working paper (SSRN 7842400) and the underlying sources.
 * One entry per table. `ds` links the table to its pdc.dataset row (Sources tab).
 * A table missing here falls back to its catalog dataset as a 'source'. */
const PDC_PAPER = {
  authors: 'Ilagan, J. B., Uy, G. A. L., and Ilagan, J. R. S.',
  year: 2026,
  title: 'PH Data Commons: a query layer over Philippine public data that traces each dataset to its original publisher',
  venue: 'SSRN Working Paper 7842400',
  url: 'https://ssrn.com/abstract=7842400',
};
const PSA_OPENSTAT = 'https://openstat.psa.gov.ph/';
const W = (publisher, work, url = '', id = '') => ({ publisher, work, url, id });
const TABLE_CITE = {
  flood_project: { kind: 'source', ds: 'dpwh-flood-control', works: [W('Department of Public Works and Highways', 'Flood-control projects list (Sumbong sa Pangulo)', 'https://github.com/rukku/sumbongsapangulo.ph-datasets')] },
  budget: { kind: 'source', ds: 'dbm-gaa', works: [W('Department of Budget and Management', 'General Appropriations Act', 'https://www.dbm.gov.ph/index.php/budget-documents-archives')] },
  lgu_finance: { kind: 'source', ds: 'bettergov-coa-lgu', works: [W('Commission on Audit', 'Annual audit reports of local government units', 'https://www.coa.gov.ph/')] },
  lgu_audit_opinion: { kind: 'source', ds: 'bettergov-coa-lgu', works: [W('Commission on Audit', 'Annual audit reports of local government units', 'https://www.coa.gov.ph/')] },
  lgu_audit_findings: { kind: 'source', ds: 'bettergov-coa-lgu', works: [W('Commission on Audit', 'Annual audit reports of local government units', 'https://www.coa.gov.ph/')] },
  source_document: { kind: 'source', ds: 'bettergov-coa-lgu', works: [W('Commission on Audit', 'Annual audit reports of local government units', 'https://www.coa.gov.ph/')] },
  salary_agency_year: { kind: 'computed', ds: 'bettergov-salaries', works: [W('Commission on Audit', 'Report on Salaries and Allowances (ROSA), via BetterGov.PH', 'https://github.com/bettergovph/salaries')] },
  salary_sector_year: { kind: 'computed', ds: 'bettergov-salaries', works: [W('Commission on Audit', 'Report on Salaries and Allowances (ROSA), via BetterGov.PH', 'https://github.com/bettergovph/salaries')] },
  bill: { kind: 'source', ds: 'bettergov-congress', works: [W('Senate and House of Representatives', 'Bills filed in Congress, via BetterGov.PH open-congress-data', 'https://github.com/bettergovph/open-congress-data')] },
  v_bill_source: { kind: 'source', ds: 'bettergov-congress', works: [W('Senate and House of Representatives', 'Bills filed in Congress, via BetterGov.PH open-congress-data', 'https://github.com/bettergovph/open-congress-data')] },
  organisation: { kind: 'source', ds: 'startuppulse', works: [W('Ateneo BUILD', 'StartupPulse organisation database', 'https://github.com/jilagan/startuppulse')] },
  org_psic: { kind: 'computed', ds: 'startuppulse', works: [W('Ateneo BUILD', 'StartupPulse organisation database', 'https://github.com/jilagan/startuppulse'), W('Philippine Statistics Authority', 'Philippine Standard Industrial Classification 2009', 'https://psa.gov.ph/classification/psic')] },
  psic: { kind: 'source', works: [W('Philippine Statistics Authority', 'Philippine Standard Industrial Classification 2009', 'https://psa.gov.ph/classification/psic')] },
  school: { kind: 'computed', ds: 'ncr-schools', works: [W('Department of Education', 'School lists, NCR (merged by Ateneo BUILD)')] },
  air_quality_daily: { kind: 'source', ds: 'cams', works: [W('Copernicus Atmosphere Monitoring Service (ECMWF)', 'CAMS global air quality forecasts, via the Open-Meteo air-quality API', 'https://open-meteo.com/en/docs/air-quality-api')] },
  air_sensor_reading: { kind: 'source', ds: 'bmm-clarity', works: [W('Breathe Metro Manila', 'Clarity air sensor network readings')] },
  place: { kind: 'source', ds: 'census-2020', works: [W('Philippine Statistics Authority', '2020 Census of Population and Philippine Standard Geographic Code', 'https://psa.gov.ph/')] },
  v_city: { kind: 'source', ds: 'census-2020', works: [W('Philippine Statistics Authority', '2020 Census of Population and Philippine Standard Geographic Code', 'https://psa.gov.ph/')] },
  v_province: { kind: 'source', ds: 'census-2020', works: [W('Philippine Statistics Authority', '2020 Census of Population and Philippine Standard Geographic Code', 'https://psa.gov.ph/')] },
  place_alias: { kind: 'source', ds: 'census-2020', works: [W('Philippine Statistics Authority', 'Philippine Standard Geographic Code', 'https://psa.gov.ph/classification/psgc')] },
  census2020_occupation_lgu: { kind: 'computed', works: [W('Philippine Statistics Authority', '2020 Census of Population and Housing, Report No. 2B, Table 3 (gainful workers by major occupation group), with two misaligned blocks corrected by the Ateneo BUILD Database', 'https://psa.gov.ph/', 'CPH 2020 Report 2B Table 3')] },
  census2020_occupation_province: { kind: 'computed', works: [W('Philippine Statistics Authority', '2020 Census of Population and Housing, Report No. 2B, Table 3, corrected and rolled up to provinces by the Ateneo BUILD Database', 'https://psa.gov.ph/', 'CPH 2020 Report 2B Table 3')] },
  lfs_occupation: { kind: 'source', ds: 'psa-lfs', works: [W('Philippine Statistics Authority', 'Labor Force Survey, employed persons by major occupation group', PSA_OPENSTAT, 'OpenSTAT 0121B3FEMP4, 2016 on; 0111B3FEMP3, 2005-2016')] },
  lfs_employment: { kind: 'source', ds: 'psa-lfs', works: [W('Philippine Statistics Authority', 'Labor Force Survey, employed persons by major industry group', PSA_OPENSTAT)] },
  lfs_daily_pay: { kind: 'source', ds: 'psa-lfs', works: [W('Philippine Statistics Authority', 'Labor Force Survey, average daily basic pay by major industry group', PSA_OPENSTAT)] },
  ilo_sector_occupation: { kind: 'source', works: [W('International Labour Organization', 'ILOSTAT, employment by sex, occupation and economic activity, Philippines (harmonised from PSA LFS)', 'https://ilostat.ilo.org/', 'EMP_TEMP_SEX_OCU_EC2_NB_A')] },
  ilo_ai_exposure: { kind: 'source', works: [W('International Labour Organization', 'Generative AI occupational exposure index by ISCO-08 occupation (Working Papers 96 and 140)', 'https://www.ilo.org/')] },
  ai_exposure_isco2: { kind: 'computed', works: [W('World Bank', 'Future Jobs (2025), AI exposure at ISCO 2-digit'), W('International Monetary Fund', 'Working Paper 25/43, AI exposure in the Philippines'), W('International Labour Organization', 'Generative AI exposure index (WP96, WP140) and ILOSTAT EMP_TEMP_SEX_OC2_NB_A (PSA LFS)')] },
  ai_exposure_ph_year: { kind: 'computed', works: [W('World Bank', 'Future Jobs (2025), AI exposure at ISCO 2-digit'), W('International Monetary Fund', 'Working Paper 25/43, AI exposure in the Philippines'), W('International Labour Organization', 'Generative AI exposure index (WP96, WP140) and ILOSTAT EMP_TEMP_SEX_OC2_NB_A (PSA LFS)')] },
  ai_exposure_occupation_year: { kind: 'computed', works: [W('World Bank', 'Future Jobs (2025), AI exposure at ISCO 2-digit'), W('International Monetary Fund', 'Working Paper 25/43, AI exposure in the Philippines'), W('International Labour Organization', 'Generative AI exposure index (WP96, WP140) and ILOSTAT EMP_TEMP_SEX_OC2_NB_A (PSA LFS)')] },
  ai_exposure_sector: { kind: 'computed', works: [W('World Bank', 'Future Jobs (2025), AI exposure at ISCO 2-digit'), W('International Labour Organization', 'Generative AI exposure index and ILOSTAT EMP_TEMP_SEX_OCU_EC2_NB_A (PSA LFS)')] },
  ai_exposure_place_2020: { kind: 'computed', works: [W('Philippine Statistics Authority', '2020 Census of Population and Housing, Report No. 2B, Table 3 (corrected by the Ateneo BUILD Database)'), W('World Bank', 'Future Jobs (2025), AI exposure at ISCO 2-digit'), W('International Labour Organization', 'Generative AI exposure index (WP96, WP140)')] },
  job_pay: { kind: 'source', perRow: 'job_pay_source', works: [W('Philippine Statistics Authority, International Labour Organization and published salary guides', 'Monthly pay figures as published; each row names its source')] },
  job_pay_source: { kind: 'source', perRow: 'job_pay_source', works: [W('Philippine Statistics Authority, International Labour Organization and published salary guides', 'Monthly pay figures as published; each row names its source')] },
  min_wage: { kind: 'source', ds: 'nwpc-min-wage', perRow: 'wage_source', works: [W('National Wages and Productivity Commission (DOLE)', 'Summary of daily minimum wage rates per wage order by region, 1989 to present; current regional rates; latest wage orders matrix', 'https://nwpc.dole.gov.ph/')] },
  v_min_wage_latest: { kind: 'source', ds: 'nwpc-min-wage', perRow: 'wage_source', works: [W('National Wages and Productivity Commission (DOLE)', 'Latest regional daily minimum wage rates by wage order', 'https://nwpc.dole.gov.ph/')] },
  living_wage_estimate: { kind: 'source', ds: 'ibon-family-living-wage', works: [W('IBON Foundation', 'Family living wage estimates by region (IBON computations from NWPC and PSA data; not official statistics)', 'https://www.ibon.org/')] },
  poverty_threshold: { kind: 'source', ds: 'psa-poverty-threshold-region', works: [W('Philippine Statistics Authority', 'Full Year Official Poverty Statistics, annual per capita poverty threshold by region', PSA_OPENSTAT)] },
  v_living_wage_compare: { kind: 'source', ds: 'ibon-family-living-wage', works: [W('IBON Foundation', 'Family living wage estimates by region (not official statistics)', 'https://www.ibon.org/'), W('National Wages and Productivity Commission (DOLE)', 'Summary of daily minimum wage rates per wage order by region', 'https://nwpc.dole.gov.ph/'), W('Philippine Statistics Authority', 'Full Year Official Poverty Statistics, annual per capita poverty threshold by region', PSA_OPENSTAT)] },
  motorcycle_sales: { kind: 'source', ds: 'mdppa-motorcycle-sales', works: [W('Motorcycle Development Program Participants Association (MDPPA)', 'Motorcycle sales of member companies', 'https://mdppa.site/')] },
  ows_wage: { kind: 'source', ds: 'psa-ows', perRow: 'wage_source', works: [W('Philippine Statistics Authority', 'Occupational Wages Survey (OpenSTAT OWS tables; 2022 and 2024 statistical tables)', 'https://psa.gov.ph/statistics/occupational-wages-survey')] },
  wage_source: { kind: 'source', perRow: 'wage_source', works: [W('National Wages and Productivity Commission and Philippine Statistics Authority', 'Source files for minimum wage and occupational wage tables')] },
  aspbi_industry: { kind: 'source', ds: 'psa-aspbi', works: [W('Philippine Statistics Authority', 'Annual Survey of Philippine Business and Industry (ASPBI), summary statistics', PSA_OPENSTAT)] },
  building_permit: { kind: 'source', ds: 'psa-building-permits', works: [W('Philippine Statistics Authority', 'Construction statistics from approved building permits', PSA_OPENSTAT)] },
  popcen2024_town: { kind: 'source', ds: 'psa-popcen-2024', works: [W('Philippine Statistics Authority', '2024 Census of Population (POPCEN)', PSA_OPENSTAT)] },
  popcen2024_barangay: { kind: 'source', ds: 'psa-popcen-2024', works: [W('Philippine Statistics Authority', '2024 Census of Population (POPCEN)', PSA_OPENSTAT)] },
  lgu_sre: { kind: 'source', ds: 'blgf-sre', works: [W('Bureau of Local Government Finance', 'Statement of Receipts and Expenditures of LGUs', 'https://blgf.gov.ph/lgu-timeseries-data/')] },
  bank_geo: { kind: 'source', ds: 'bsp-bank-geo', works: [W('Bangko Sentral ng Pilipinas', 'Deposit liabilities and loans of banks by geographical distribution', 'https://www.bsp.gov.ph/')] },
  cmci_score: { kind: 'source', ds: 'dti-cmci', works: [W('Department of Trade and Industry, Competitiveness Bureau', 'Cities and Municipalities Competitiveness Index', 'https://cmci.dti.gov.ph/')] },
  nightlights_lgu: { kind: 'source', ds: 'viirs-nightlights', works: [W('Zenodo record 17057876', 'VIIRS annual night lights per Philippine LGU', 'https://zenodo.org/records/17057876')] },
  macro_annual: { kind: 'source', ds: 'macro-by-president', perRow: 'macro_source', works: [W('PSA, BSP, DBM, Bureau of the Treasury and World Bank', 'Annual macroeconomic indicators; each series names its source')] },
  macro_source: { kind: 'source', ds: 'macro-by-president', perRow: 'macro_source', works: [W('PSA, BSP, DBM, Bureau of the Treasury and World Bank', 'Annual macroeconomic indicators; each series names its source')] },
  president_term: { kind: 'computed', ds: 'macro-by-president', works: [W('Official Gazette of the Philippines', 'Terms of office of Presidents', 'https://www.officialgazette.gov.ph/')] },
  office_demand: { kind: 'source', ds: 'office-demand', perRow: 'office_source', works: [W('Colliers, Santos Knight Frank, JLL, Leechiu, IBPAP, PSA, BSP and PEZA', 'Metro Manila office market figures; each row names its source document')] },
  office_obs: { kind: 'source', ds: 'office-demand', perRow: 'office_source', works: [W('Colliers, Santos Knight Frank, JLL, Leechiu, IBPAP, PSA, BSP and PEZA', 'Metro Manila office market figures; each row names its source document')] },
  office_source: { kind: 'source', ds: 'office-demand', perRow: 'office_source', works: [W('Colliers, Santos Knight Frank, JLL, Leechiu, IBPAP, PSA, BSP and PEZA', 'Metro Manila office market figures; each row names its source document')] },
  office_geo: { kind: 'computed', ds: 'office-demand', works: [W('Philippine Statistics Authority', 'Philippine Standard Geographic Code (office submarkets mapped by the Ateneo BUILD Database)')] },
  v_office_city_permits: { kind: 'computed', ds: 'office-demand', works: [W('Philippine Statistics Authority', 'Construction statistics from approved building permits, summed over office submarket cities', PSA_OPENSTAT)] },
  pogo_panel: { kind: 'source', ds: 'pogo-panel', perRow: 'pogo_panel', works: [W('DOT, PSA, DOLE BLE, Bureau of Immigration, Colliers, Leechiu and CAMPI-TMA', 'POGO-era panel figures; each row names its source (rows marked DERIVED were computed from stated shares)')] },
  philsys_stat: { kind: 'source', ds: 'philsys-stat', perRow: 'philsys_stat', works: [W('Philippine Statistics Authority', 'PhilSys headline figures; each row names its source', 'https://philsys.gov.ph/')] },
  everify_rp: { kind: 'source', ds: 'everify-rp-registry', works: [W('Philippine Statistics Authority', 'eVerify relying party registry (dated snapshot)', 'https://ws.everify.gov.ph/api/relying_party')] },
  everify_rp_golive: { kind: 'computed', ds: 'everify-rp-golive', works: [W('Technical Resource Lab, Ateneo BUILD', 'PhilSys eVerify Relying Party Adoption (report, 24 Nov 2026), compiled from public announcements')] },
  everify_rp_change: { kind: 'computed', ds: 'everify-rp-golive', works: [W('Technical Resource Lab, Ateneo BUILD', 'PhilSys eVerify Relying Party Adoption (report, 24 Nov 2026), from weekly registry snapshots')] },
  // vehicles (20 Dec 2026)
  vehicle_sales: { kind: 'source', ds: 'campi-vehicle-sales', perRow: 'vehicle_sales', works: [W('Chamber of Automotive Manufacturers of the Philippines and Truck Manufacturers Association', 'Joint new vehicle sales reports (BYD, PSA and LTO rows as marked; DERIVED rows computed)')] },
  v_vehicle_sales_annual: { kind: 'source', ds: 'campi-vehicle-sales', perRow: 'vehicle_sales', works: [W('Chamber of Automotive Manufacturers of the Philippines and Truck Manufacturers Association', 'Joint new vehicle sales reports, summed by year')] },
  vehicle_sales_brand: { kind: 'source', ds: 'campi-vehicle-sales-brand', perRow: 'vehicle_sales_brand_source', works: [W('CAMPI, TMA and AVID', 'New vehicle sales by brand (DERIVED rows computed)')] },
  vehicle_sales_brand_source: { kind: 'source', ds: 'campi-vehicle-sales-brand', perRow: 'vehicle_sales_brand_source', works: [W('CAMPI, TMA and AVID', 'New vehicle sales by brand, source releases')] },
  vehicle_loans: { kind: 'source', ds: 'bsp-vehicle-loans', works: [W('Bangko Sentral ng Pilipinas', 'Consumer loans: auto loans of banks, by bank group (historical files 9, 27, 36)', 'https://www.bsp.gov.ph/SitePages/Statistics/BSLoanAccounts.aspx?TabId=5')] },
  vehicle_loans_item: { kind: 'source', ds: 'bsp-vehicle-loans', works: [W('Bangko Sentral ng Pilipinas', 'Consumer loans: auto loans of banks, by bank group (historical files 9, 27, 36)', 'https://www.bsp.gov.ph/SitePages/Statistics/BSLoanAccounts.aspx?TabId=5')] },
  // tourism (20 Dec 2026)
  tourism_arrivals: { kind: 'source', works: [W('Department of Tourism', 'Visitor arrivals by market, monthly (DOT open data CSVs)', 'https://tourism.gov.ph/')] },
  v_tourism_arrivals_annual: { kind: 'source', works: [W('Department of Tourism', 'Visitor arrivals by market, summed by year (DOT open data CSVs)', 'https://tourism.gov.ph/')] },
  v_tourism_arrivals_country: { kind: 'computed', works: [W('Department of Tourism', 'Visitor arrivals by market (DOT open data CSVs), mapped to ISO country codes by the Ateneo BUILD Database', 'https://tourism.gov.ph/')] },
  tourism_market_iso: { kind: 'computed', works: [W('Department of Tourism', 'Market names in the visitor arrivals CSVs, mapped to ISO 3166 codes by the Ateneo BUILD Database')] },
  tourism_indicator: { kind: 'source', works: [W('Philippine Statistics Authority', 'Philippine Tourism Satellite Account (PTSA) and Household Survey on Domestic Visitors (HSDV)', 'https://psa.gov.ph/statistics/tourism-satellite-account')] },
  tourism_source_file: { kind: 'source', works: [W('Department of Tourism and Philippine Statistics Authority', 'Tourism source files')] },
  // foreclosures (20 Dec 2026)
  foreclosure_series: { kind: 'source', ds: 'bsp-foreclosures', perRow: 'foreclosure_source', works: [W('Bangko Sentral ng Pilipinas', 'Balance Sheet of the Philippine Banking System (ROPA), Selected Performance Indicators (NPA) and Real Estate Exposure; each series names its file', 'https://www.bsp.gov.ph/SitePages/Statistics/Statistics.aspx')] },
  foreclosure_source: { kind: 'source', ds: 'bsp-foreclosures', perRow: 'foreclosure_source', works: [W('Bangko Sentral ng Pilipinas and Pag-IBIG Fund (HDMF)', 'Foreclosure source files')] },
  foreclosed_stock: { kind: 'computed', ds: 'pagibig-foreclosed', works: [W('Pag-IBIG Fund (HDMF)', 'Acquired Assets Online Public Auction listings, counted by town by the Ateneo BUILD Database (snapshot date in the table)', 'https://www.pagibigfundservices.com/OnlinePublicAuction/')] },
  // graduate pay study (19 Dec 2026)
  grad_job_map: { kind: 'computed', works: [W('JobStreet', 'Graduate entry job pages (Dec 2026), hand-mapped to ISCO-08 by the Ateneo BUILD Database')] },
  pay_premium: { kind: 'computed', works: [W('Liyab', 'First Pay Survey (self-reported, self-selected); premiums estimated by the Ateneo BUILD Database, association only')] },
  v_grad_job_pay: { kind: 'computed', perRow: 'job_pay_source', works: [W('Philippine Statistics Authority', 'Occupational Wages Survey 2022', 'https://psa.gov.ph/'), W('International Labour Organization', 'ILOSTAT earnings by occupation'), W('JobStreet', 'Graduate job postings, Dec 2026'), W('Liyab', 'First Pay Survey (self-reported)')] },
  // POGO panel view and catalog tables
  v_pogo_panel: { kind: 'source', ds: 'pogo-panel', perRow: 'pogo_panel', works: [W('DOT, PSA, DOLE BLE, Bureau of Immigration, Colliers, Leechiu and CAMPI-TMA', 'POGO-era panel figures; each row names its source (rows marked DERIVED were computed from stated shares)')] },
  topic: { kind: 'source', works: [] }, audit_check: { kind: 'computed', works: [] }, correction: { kind: 'computed', works: [] },
  join_flag: { kind: 'computed', works: [] }, join_report: { kind: 'computed', works: [] }, join_unmatched: { kind: 'computed', works: [] },
  dataset: { kind: 'source', works: [] }, variable: { kind: 'source', works: [] },
};

// ─── Corrections log and revision policy (20 Dec 2026) ─────────────────────
// pdc.correction lists every fix or source restatement that changes a figure. Signed-in users get the
// live table; the public /corrections page and signed-out callers get the bundled snapshot.
export const REVISION_POLICY = 'Figures can change when a source restates its data or when we find an error. Every change that moves a number is logged with its date, the old and new value and the reason, and the old value stays in the log.';
export const REPORT_CONTACT = process.env.PDC_CORRECTIONS_CONTACT || 'joben.ilagan@gmail.com';
// Views and tables that read the same rows, so a correction to one shows on queries of the other.
const CORRECTION_RELATED = {
  observation: ['v_obs', 'v_city', 'v_province', 'lgu_finance'],
  v_meralco_residential: ['power_rate'],
  retail_obs: ['v_mall_occupancy'],
  min_wage: ['v_min_wage_latest'],
};
const relatedTables = (t) => {
  const out = new Set([t, ...(CORRECTION_RELATED[t] || [])]);
  for (const [k, v] of Object.entries(CORRECTION_RELATED)) if (v.includes(t)) { out.add(k); v.forEach(x => out.add(x)); }
  return out;
};
let correctionSnapshot = null;
async function loadSnapshot() {
  if (correctionSnapshot) return correctionSnapshot;
  try {
    const { readFile } = await import('node:fs/promises');
    const j = JSON.parse(await readFile(new URL('./pdc-corrections.json', import.meta.url), 'utf8'));
    correctionSnapshot = j.corrections || [];
  } catch { correctionSnapshot = []; }
  return correctionSnapshot;
}
let correctionCache = null;
async function getCorrections(token) {
  if (token) {
    if (correctionCache && Date.now() - correctionCache.at < 5 * 60_000) return { live: true, corrections: correctionCache.data };
    try {
      const d = await pdcSql('SELECT id, found_on, fixed_on, table_name, rows_affected, n_rows, old_value, new_value, reason, found_by, origin, status FROM correction ORDER BY found_on DESC, id LIMIT 1000', token);
      const data = d.rows.map(r => Object.fromEntries(d.columns.map((c, i) => [c, r[i]])));
      correctionCache = { at: Date.now(), data };
      return { live: true, corrections: data };
    } catch { /* fall back to the snapshot */ }
  }
  return { live: false, corrections: await loadSnapshot() };
}
/** Corrections that touch any of these tables (or views over the same rows). */
export function correctionsFor(tables, list) {
  const want = new Set((tables || []).flatMap(t => [...relatedTables(t)]));
  return (list || []).filter(c => want.has(c.table_name));
}

const fmtDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Manila' });
const tablesIn = (sql) => [...new Set([...String(sql).toLowerCase().matchAll(/\b(?:from|join)\s+([a-z_][a-z0-9_]*)/g)].map(m => m[1]))];

/** Citation for one query: which tables it reads, what kind of figures they hold, and the text to copy. */
export function citationFor(sql, catalog = { datasets: [], variables: [] }, when = Date.now()) {
  const date = fmtDate(when);
  const s = String(sql).toLowerCase();
  const tables = tablesIn(s).filter(t => TABLE_CITE[t] || catalog.datasets.length);
  const works = []; const perRow = new Set(); let computed = false; const used = [];
  const addWork = (w) => { if (w && !works.some(x => x.publisher === w.publisher && x.work === w.work)) works.push(w); };
  for (const t of tables) {
    const e = TABLE_CITE[t];
    if (t === 'observation' || t === 'v_obs') {
      for (const v of catalog.variables || []) if (s.includes(`'${v.id}'`)) {
        const d = (catalog.datasets || []).find(x => x.id === v.dataset);
        if (d) addWork(W(d.publisher, d.title, d.source_url || ''));
      }
      used.push(t); continue;
    }
    if (!e) continue;
    used.push(t);
    if (e.kind === 'computed') computed = true;
    if (e.perRow) perRow.add(e.perRow);
    for (const w of e.works) addWork(w);
  }
  // budget: the WHERE clause may pick the BetterGov copy (NEP) over the DBM spreadsheets
  if (used.includes('budget') && /'nep'/.test(s)) {
    const i = works.findIndex(w => w.work === 'General Appropriations Act');
    if (i >= 0) works[i] = W('Department of Budget and Management', 'National Expenditure Program, via BetterGov.PH open-budget-data', 'https://github.com/bettergovph/open-budget-data');
  }
  if (!used.length) return null;
  const one = (w) => `${w.publisher}. ${w.work}${w.id ? ` (${w.id})` : ''}.${w.url ? ` ${w.url}` : ''}`;
  const paper = `${PDC_PAPER.authors} (${PDC_PAPER.year}). ${PDC_PAPER.title}. ${PDC_PAPER.venue}. ${PDC_PAPER.url}`;
  const rowNote = perRow.size ? ` Each value's own source is listed in ${[...perRow].map(t => `pdc.${t}`).join(' and ')}; cite that document for a single figure.` : '';
  const pubs = [...new Set(works.map(w => w.publisher))];
  let text, short;
  if (computed) {
    text = `${paper}. Table${used.length > 1 ? 's' : ''} ${used.map(t => `pdc.${t}`).join(', ')}, queried ${date}.` +
      (works.length ? ` Built from: ${works.map(one).join(' ')}` : '') + rowNote;
    short = `Ateneo BUILD Database (SSRN 7842400)${pubs.length ? `, built from data by ${listJoin(pubs.length > 3 ? [...pubs.slice(0, 3), 'others'] : pubs)}` : ''}`;
  } else {
    text = works.map(one).join(' ') + ` Accessed via Ateneo BUILD Database, Ateneo BUILD, ${date}.` + rowNote;
    short = works.length === 1
      ? `${works[0].publisher}, ${works[0].work}${works[0].id ? ` (${works[0].id})` : ''}, accessed via Ateneo BUILD Database`
      : `${listJoin(pubs.length > 3 ? [...pubs.slice(0, 3), 'others'] : pubs)}, accessed via Ateneo BUILD Database`;
  }
  return {
    kind: computed ? 'computed' : 'source',
    rule: computed
      ? 'Ateneo BUILD Database computed these figures. Cite the working paper (SSRN 7842400) and the sources it built them from.'
      : 'Ateneo BUILD Database passes these figures through unchanged. Cite the original publisher; adding "accessed via Ateneo BUILD Database" is good practice.',
    text: text.replace(/\.\./g, '.').trim(), short, tables: used, date,
    works: works.map(w => ({ ...w })),
    paper: computed ? { ...PDC_PAPER } : null,
  };
}
function listJoin(a) { return a.length <= 1 ? (a[0] || '') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`; }

/** Datasets an SQL statement reads, with credit lines, for the post footer. */
function sourcesFor(sql, catalog) {
  const s = sql.toLowerCase();
  const ids = new Set();
  for (const m of s.matchAll(/\b(?:from|join)\s+([a-z_][a-z0-9_]*)/g)) {
    for (const d of TABLE_DATASETS[m[1]] || []) ids.add(d);
    if (!TABLE_DATASETS[m[1]] && TABLE_CITE[m[1]]?.ds) ids.add(TABLE_CITE[m[1]].ds);
  }
  if (/\b(observation|v_obs)\b/.test(s)) {
    for (const v of catalog.variables) if (s.includes(`'${v.id}'`)) ids.add(v.dataset);
  }
  // budget: keep only the source the WHERE clause picks, when it picks one
  if (ids.has('dbm-gaa') && ids.has('bettergov-budget')) {
    if (/'gaa'/.test(s)) ids.delete('bettergov-budget');
    else if (/'nep'/.test(s)) ids.delete('dbm-gaa');
  }
  return catalog.datasets.filter(d => ids.has(d.id)).map(d => ({
    id: d.id, title: d.title, publisher: d.publisher, intermediary: d.intermediary || '',
    licence: d.licence, url: d.source_url,
    page: d.catalog_page ? PDC_SITE_URL + d.catalog_page : '',
    credit: d.intermediary ? `${d.publisher}, via ${d.intermediary}` : d.publisher,
  }));
}

const SCHEMA_NOTES = `Tables (PostgreSQL, schema already selected; never prefix names, never quote identifiers):
place(code, name, type[region|province|city|barangay|district], parent, region, province, population_2020)  -- PSGC codes; region codes like PH13 = NCR
v_city(code, city, province, region, population_2020); v_province(code, province, region, population_2020)
v_obs(place, place_name, place_type, variable, variable_name, unit, period, value)  -- long table of indicators; filter by variable id
flood_project(contract_id, description, type_of_work, infra_year, funding_year, approved_budget_php, contract_cost_php, contractor, city_municipality, province_as_listed, region_as_listed, latitude, longitude, province_code, region_code)
budget(fiscal_year, budget_type[GAA|NEP], department, agency, region, region_code, expense_class, amount, source)  -- amount in PHP
lgu_finance(lgu_slug, lgu_name, lgu_type, coa_region, place, year, assets, liabilities, revenue, expenses, surplus, cash_end)
lgu_audit_opinion(lgu_slug, lgu_name, lgu_type, place, year, opinion[Unmodified|Qualified|Adverse|Disclaimer|Not Audited])
lgu_audit_findings(lgu_slug, year, findings, amount_php)
salary_agency_year(agency, sector, region, year, officials, total_pay_php, avg_pay_php)
bill(chamber, congress, number, title, date_filed, scope, subjects)
organisation(org_id, name, types, sectors, rounds, funding_usd_reported, city_municipality, lat, lng)
school(school_id, name, city, grade_level)
air_quality_daily(code, day, pm2_5, pm10, no2, o3, uv_max)
dataset(id, title, publisher, licence, source_url)
Rules: one SELECT (or WITH ... SELECT), at most 25 result rows unless a time series needs more, always ORDER BY, always LIMIT.
Allowed functions: count sum avg min max round abs substr length lower upper trim coalesce nullif cast greatest least lag lead rank row_number string_agg extract.
Text match with LIKE (case-insensitive). Place names look like "City of Makati", "Quezon City", "Cebu" (province).`;

async function geminiJson(prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw Object.assign(new Error('Plain-language questions need GEMINI_API_KEY on the server. Starter questions and SQL still work.'), { status: 503 });
  let lastErr;
  for (const model of GEMINI_MODELS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.trim())}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 2048, responseMimeType: 'application/json' },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (r.status === 404) { lastErr = new Error(`Model ${model} not available`); continue; }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { lastErr = new Error(data?.error?.message || `Gemini HTTP ${r.status}`); continue; }
    const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    try { return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')); }
    catch { lastErr = new Error('Gemini did not return JSON'); }
  }
  throw lastErr || new Error('No Gemini model answered');
}

function askPrompt(question, catalog, previous) {
  const vars = catalog.variables.map(v => `${v.id}: ${v.name} (${v.unit}; ${v.level}; periods ${v.periods})`).join('\n');
  return `You write SQL for the Ateneo BUILD Database, a read-only layer over public Philippine data.
${SCHEMA_NOTES}

Indicator variables in v_obs (variable id: name (unit; levels; periods)):
${vars}

Question: ${question}
${previous ? `\nYour previous SQL failed.\nSQL: ${previous.sql}\nError: ${previous.error}\nFix it.\n` : ''}
Answer with JSON only:
{"sql": "...", "title": "short chart title (sentence case, no period)", "chart": "bar|line|kpi|table", "label": "column for categories or x axis", "value": "column with the main number", "unit": "unit of the value", "caveat": "one plain sentence on what the data does not cover, or empty"}
If the data cannot answer, return {"sql": "", "caveat": "why"}.`;
}

async function privateCall(token, method, body) {
  const r = await fetch(PDC_PRIVATE_URL, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const data = await r.json().catch(() => ({ ok: false, error: `Ateneo-only data answered HTTP ${r.status}` }));
  if (!r.ok || data.ok === false) {
    const msg = r.status === 401 ? 'Ateneo-only data needs a signed-in, verified @ateneo.edu account.' : (data.error || `HTTP ${r.status}`);
    throw Object.assign(new Error(msg), { status: r.status === 401 ? 403 : r.status === 429 ? 429 : 400 });
  }
  return data;
}

async function withCorrections(cite, token) {
  if (!cite) return cite;
  const { corrections } = await getCorrections(token);
  return { ...cite, corrections: correctionsFor(cite.tables, corrections), policy: REVISION_POLICY, report: REPORT_CONTACT };
}

export function registerPdcRoutes(app, { accessToken } = {}) {
  const ateneo = (req) => /@ateneo\.edu$/i.test(req.session?.user?.email || '');
  const userToken = async (req) => {
    if (!ateneo(req) || !accessToken) throw Object.assign(new Error('The Ateneo BUILD Database is an Ateneo internal pilot. Sign in with an ateneo.edu account.'), { status: 403 });
    return accessToken(req);
  };
  app.get('/api/pdc/private/catalog', async (req, res) => {
    try {
      if (!/@ateneo\.edu$/i.test(req.session?.user?.email || '')) return res.status(403).json({ error: 'Ateneo accounts only.' });
      res.json({ ...(await privateCall(await accessToken(req), 'GET')), tier: 'private' });
    } catch (e) { res.status(e.status || 502).json({ error: e.message }); }
  });

  app.post('/api/pdc/private/query', async (req, res) => {
    const sql = String(req.body?.sql || '');
    try {
      if (!/@ateneo\.edu$/i.test(req.session?.user?.email || '')) return res.status(403).json({ error: 'Ateneo accounts only.' });
      const out = await privateCall(await accessToken(req), 'POST', { sql });
      res.json({ ...out, sql, tier: 'private', internal: true, sources: [{ id: 'ateneo-internal', title: 'Ateneo internal data (aggregates only)', credit: 'Ateneo internal data, aggregates only' }],
        cite: { kind: 'internal', rule: 'Ateneo internal data. Do not cite or publish outside Ateneo, and not for research without AdMUREC clearance.', text: `Ateneo de Manila University, internal aggregate data via the Ateneo BUILD Database private tier, queried ${fmtDate(Date.now())}. Internal use only.`, short: 'Ateneo internal data, aggregates only', tables: [] } });
    } catch (e) { res.status(e.status || 502).json({ error: e.message }); }
  });

  // Corrections log. Live for signed-in Ateneo users, bundled snapshot otherwise. ?tables=a,b filters.
  app.get('/api/pdc/corrections', async (req, res) => {
    let token = null;
    try { token = await userToken(req); } catch { /* snapshot */ }
    const { live, corrections } = await getCorrections(token);
    const tables = String(req.query.tables || '').split(',').map(t => t.trim().toLowerCase()).filter(Boolean);
    res.json({ live, policy: REVISION_POLICY, report: REPORT_CONTACT, corrections: tables.length ? correctionsFor(tables, corrections) : corrections });
  });

  // Public corrections page (no sign-in needed; shows the live log to signed-in Ateneo users).
  app.get('/corrections', async (req, res) => {
    let token = null;
    try { token = ateneo(req) && accessToken ? await accessToken(req) : null; } catch { /* snapshot */ }
    const { live, corrections } = await getCorrections(token);
    const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const row = (c) => `<tr><td class="d">${esc(c.found_on)}</td><td><code>pdc.${esc(c.table_name)}</code><br>${esc(c.rows_affected)}${c.n_rows ? ` <span class="n">(${esc(c.n_rows)} row${c.n_rows === 1 ? '' : 's'})</span>` : ''}</td><td>${esc(c.old_value)}</td><td>${esc(c.new_value)}</td><td>${esc(c.reason)}</td><td>${c.origin === 'source' ? 'Source' : 'Ateneo BUILD Database'}</td><td>${esc(c.status)}${c.fixed_on && c.fixed_on !== c.found_on ? `<br><span class="n">on ${esc(c.fixed_on)}</span>` : ''}</td></tr>`;
    res.type('html').send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ateneo BUILD Database corrections</title>
<style>body{font:15px/1.55 'Public Sans',system-ui,sans-serif;max-width:1100px;margin:40px auto;padding:0 20px;color:#0e1a2b}h1{font-size:26px}h2{font-size:17px;margin-top:26px}a{color:#1f5aa6}table{border-collapse:collapse;width:100%;font-size:14px}th,td{border-top:1px solid #d6dde6;padding:8px 10px;text-align:left;vertical-align:top}th{background:#f2f5f8;font-weight:600}code{font-size:12.5px}.n{color:#5b6b7f;font-size:12.5px}.d,td .n{white-space:nowrap}</style>
<h1>Ateneo BUILD Database corrections</h1>
<p>Every fix or restatement that changes a figure in the Ateneo BUILD Database, newest first. Charts made in Render Studio show the corrections that touch their tables in the "How to cite" and Accuracy panels.</p>
<h2>Revision policy</h2>
<p>${esc(REVISION_POLICY)} A correction to the data is fixed and logged here. A source restatement is logged and the row is flagged, so both values stay traceable. A finding is withdrawn only when its conclusion no longer holds.</p>
<h2>Report an error</h2>
<p>Email <a href="mailto:${esc(REPORT_CONTACT)}?subject=Ateneo%20BUILD%20Database%20error">${esc(REPORT_CONTACT)}</a> with the chart or query, the figure and what you think it should be. Errors that come from a source are also reported to the publisher.</p>
<h2>Log (${corrections.length})</h2>
<p class="n">${live ? 'Live log.' : 'Published copy of the log. Signed-in Ateneo users see the live table.'} "Origin" says whether the error was in the source or in our processing.</p>
<table><thead><tr><th>Found</th><th>Table and rows</th><th>Old</th><th>New</th><th>Why</th><th>Origin</th><th>Status</th></tr></thead><tbody>${corrections.map(row).join('')}</tbody></table>
<p><a href="/">Back to Render Studio</a></p>`);
  });

  app.get('/api/pdc/catalog', async (req, res) => {
    try { res.json(await getCatalog(await userToken(req))); }
    catch (e) { res.status(e.status === 403 ? 403 : 502).json({ error: e.status === 403 ? e.message : `The Ateneo BUILD Database is not reachable: ${e.message}` }); }
  });

  app.post('/api/pdc/query', async (req, res) => {
    const sql = String(req.body?.sql || '');
    try {
      const token = await userToken(req);
      const [out, catalog] = await Promise.all([pdcSql(sql, token), getCatalog(token).catch(() => ({ variables: [], datasets: [] }))]);
      res.json({ ...out, sql, sources: sourcesFor(sql, catalog), cite: await withCorrections(citationFor(sql, catalog), token), site: PDC_SITE_URL });
    } catch (e) { res.status(e.status || 502).json({ error: e.message }); }
  });

  app.post('/api/pdc/ask', async (req, res) => {
    const question = String(req.body?.question || '').trim().slice(0, 500);
    if (!question) return res.status(400).json({ error: 'Type a question.' });
    try {
      const token = await userToken(req);
      const catalog = await getCatalog(token);
      let plan = await geminiJson(askPrompt(question, catalog));
      if (!plan.sql) return res.status(422).json({ error: plan.caveat || 'The Ateneo BUILD Database has no data for that question yet.' });
      let out;
      try { out = await pdcSql(plan.sql, token); }
      catch (e) {
        plan = await geminiJson(askPrompt(question, catalog, { sql: plan.sql, error: e.message }));
        if (!plan.sql) throw e;
        out = await pdcSql(plan.sql, token);
      }
      res.json({ ...out, question, sql: plan.sql, plan, sources: sourcesFor(plan.sql, catalog), cite: await withCorrections(citationFor(plan.sql, catalog), token), site: PDC_SITE_URL });
    } catch (e) { res.status(e.status || 502).json({ error: e.message }); }
  });
}
