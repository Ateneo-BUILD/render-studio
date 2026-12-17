/**
 * PH Data Commons bridge for Render Studio.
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

// PH Data Commons is an Ateneo internal pilot (17 Dec 2026): pdc-query needs the signed-in user's
// Google access token, the same check as the Ateneo-only tier.
async function pdcSql(sql, token) {
  if (!token) throw Object.assign(new Error('PH Data Commons is an Ateneo internal pilot. Sign in with an ateneo.edu account.'), { status: 403 });
  const r = await fetch(PDC_QUERY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ sql }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await r.json().catch(() => ({ ok: false, error: `PH Data Commons answered HTTP ${r.status}` }));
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

/** Datasets an SQL statement reads, with credit lines, for the post footer. */
function sourcesFor(sql, catalog) {
  const s = sql.toLowerCase();
  const ids = new Set();
  for (const m of s.matchAll(/\b(?:from|join)\s+([a-z_]+)/g)) for (const d of TABLE_DATASETS[m[1]] || []) ids.add(d);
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
  return `You write SQL for PH Data Commons, a read-only layer over public Philippine data.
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

export function registerPdcRoutes(app, { accessToken } = {}) {
  const ateneo = (req) => /@ateneo\.edu$/i.test(req.session?.user?.email || '');
  const userToken = async (req) => {
    if (!ateneo(req) || !accessToken) throw Object.assign(new Error('PH Data Commons is an Ateneo internal pilot. Sign in with an ateneo.edu account.'), { status: 403 });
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
      res.json({ ...out, sql, tier: 'private', internal: true, sources: [{ id: 'ateneo-internal', title: 'Ateneo internal data (aggregates only)', credit: 'Ateneo internal data, aggregates only' }] });
    } catch (e) { res.status(e.status || 502).json({ error: e.message }); }
  });

  app.get('/api/pdc/catalog', async (req, res) => {
    try { res.json(await getCatalog(await userToken(req))); }
    catch (e) { res.status(e.status === 403 ? 403 : 502).json({ error: e.status === 403 ? e.message : `PH Data Commons is not reachable: ${e.message}` }); }
  });

  app.post('/api/pdc/query', async (req, res) => {
    const sql = String(req.body?.sql || '');
    try {
      const token = await userToken(req);
      const [out, catalog] = await Promise.all([pdcSql(sql, token), getCatalog(token).catch(() => ({ variables: [], datasets: [] }))]);
      res.json({ ...out, sql, sources: sourcesFor(sql, catalog), site: PDC_SITE_URL });
    } catch (e) { res.status(e.status || 502).json({ error: e.message }); }
  });

  app.post('/api/pdc/ask', async (req, res) => {
    const question = String(req.body?.question || '').trim().slice(0, 500);
    if (!question) return res.status(400).json({ error: 'Type a question.' });
    try {
      const token = await userToken(req);
      const catalog = await getCatalog(token);
      let plan = await geminiJson(askPrompt(question, catalog));
      if (!plan.sql) return res.status(422).json({ error: plan.caveat || 'PH Data Commons has no data for that question yet.' });
      let out;
      try { out = await pdcSql(plan.sql, token); }
      catch (e) {
        plan = await geminiJson(askPrompt(question, catalog, { sql: plan.sql, error: e.message }));
        if (!plan.sql) throw e;
        out = await pdcSql(plan.sql, token);
      }
      res.json({ ...out, question, sql: plan.sql, plan, sources: sourcesFor(plan.sql, catalog), site: PDC_SITE_URL });
    } catch (e) { res.status(e.status || 502).json({ error: e.message }); }
  });
}
