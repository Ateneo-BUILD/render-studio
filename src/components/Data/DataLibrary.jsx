/**
 * DataLibrary — the one place to find data for a visual.
 *
 *   Ateneo BUILD Database   ask a question, pick a starter, browse indicators, or write SQL;
 *                     every answer keeps its SQL and source credits
 *   Live feeds        Breathe Metro Manila air sensors (Clarity network) and other API connectors
 *   Your files        CSV / TSV uploads, Google Sheets, saved .datasource files
 *
 * An Ateneo BUILD Database answer turns into a post (.chart, type "post") or a saved data source.
 */

import { useEffect, useMemo, useState } from 'react';
import { Search, Play, FileText, Database, Wind, FolderOpen, Copy, Check, ExternalLink, Loader2, Plus, CornerDownLeft, Lock } from '../../icons.jsx';
import useStore from '../../store/index.js';
import { PDC_STARTERS } from '../../utils/pdcStarters.js';
import HowToCite from './HowToCite.jsx';
import { pdcAsk, pdcQuery, pdcCatalog, codeColumn, guessShape, buildPostSpec, buildDatasource, slugify, rowsToData, withCoverage, pdcPrivateCatalog, pdcPrivateQuery } from '../../utils/pdc.js';
import PostCard, { formatPostValue } from '../Preview/PostCard.jsx';
import PostChecks from '../Preview/PostChecks.jsx';
import AirQuality from '../Tools/AirQuality.jsx';
import DataTab from '../Assets/DataTab.jsx';

const SECTIONS = [
  { id: 'pdc',   group: 'Ateneo BUILD Database', label: 'Ask and explore', icon: Search },
  { id: 'vars',  group: 'Ateneo BUILD Database', label: 'Indicators',      icon: Database },
  { id: 'sql',   group: 'Ateneo BUILD Database', label: 'SQL',             icon: FileText },
  { id: 'private', group: 'Ateneo internal', label: 'Ateneo-only data', icon: Lock },
  { id: 'air',   group: 'Live feeds',      label: 'Metro Manila air (Clarity sensors)', icon: Wind },
  { id: 'files', group: 'Your data',       label: 'Files, Sheets and APIs', icon: FolderOpen },
];

function useProjectReady() {
  const activeProjectId = useStore(s => s.activeProjectId);
  const projects = useStore(s => s.projects);
  const createProject = useStore(s => s.createProject);
  return async () => {
    if (activeProjectId) return activeProjectId;
    const existing = projects.find(p => /data commons|pdc/i.test(p.name));
    if (existing) { await useStore.getState().openProject(existing.id, false); return existing.id; }
    const p = await createProject('Ateneo BUILD Database posts');
    return p.id;
  };
}

// ── Result view ──────────────────────────────────────────────────────────────

function ResultTable({ result }) {
  const { columns, rows } = result;
  return (
    <div className="dl-table-wrap">
      <table className="dl-table">
        <thead><tr>{columns.map(c => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>
          {rows.slice(0, 200).map((r, i) => (
            <tr key={i}>{r.map((v, k) => <td key={k} className={typeof v === 'number' ? 'num' : ''}>{typeof v === 'number' ? v.toLocaleString('en-PH', { maximumFractionDigits: 2 }) : String(v ?? '')}</td>)}</tr>
          ))}
        </tbody>
      </table>
      {rows.length > 200 && <div className="dl-muted">Showing 200 of {rows.length} rows.</div>}
    </div>
  );
}

function Sources({ sources = [], site, cite }) {
  if (!sources.length && cite?.works?.length) {
    // tables outside the catalog (computed tables, newer loads): list the inputs the citation names
    sources = cite.works.map((w, i) => ({ id: `w${i}`, title: w.work, publisher: w.publisher, licence: w.id || '', url: w.url }));
  }
  if (!sources.length) return <div className="dl-muted">No dataset matched this query. Add the credit line by hand.</div>;
  return (
    <ul className="dl-sources">
      {sources.map(s => (
        <li key={s.id}>
          <div className="dl-source-title">{s.title}</div>
          <div className="dl-source-meta">{s.publisher}{s.intermediary ? ` · via ${s.intermediary}` : ''}{s.licence ? ` · ${s.licence}` : ''}</div>
          <div className="dl-source-links">
            {s.url && <a href={s.url} target="_blank" rel="noreferrer">Original source <ExternalLink size={11} /></a>}
            {s.page && <a href={s.page} target="_blank" rel="noreferrer">Catalog page <ExternalLink size={11} /></a>}
          </div>
        </li>
      ))}
      {site && <li className="dl-muted">Query layer: <a href={site} target="_blank" rel="noreferrer">Ateneo BUILD Database</a></li>}
    </ul>
  );
}

function ResultPanel({ question, result, hint, kicker, onOpenSql }) {
  const ensureProject = useProjectReady();
  const createFile = useStore(s => s.createFile);
  const projectFiles = useStore(s => s.projectFiles);
  const [tab, setTab] = useState('post');
  const [busy, setBusy] = useState('');
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState('');

  const shape = useMemo(() => guessShape(result, hint), [result, hint]);
  const [label, setLabel] = useState(shape.label);
  const [value, setValue] = useState(shape.value);
  const [chart, setChart] = useState(shape.chart);
  useEffect(() => { setLabel(shape.label); setValue(shape.value); setChart(shape.chart); }, [shape]);

  const unit = hint?.unit || '';
  const baseSpec = useMemo(() => {
    const s0 = buildPostSpec({ question, result, shape: { label, value, chart }, unit, kicker: kicker || hint?.kicker, caveat: hint?.caveat });
    // starter extras: size, a highlighted row (by position), a fixed source line for tables outside the catalog
    const s = {
      ...s0,
      ...(hint?.format ? { format: hint.format } : {}),
      ...(hint?.highlightRows ? { highlight: hint.highlightRows.map(i => s0.data[i]?.label).filter(Boolean) } : {}),
      ...(hint?.source && !s0.source ? { source: hint.source } : {}),
    };
    return result.internal ? { ...s, internal: true, kicker: s.kicker || 'Internal', credit: 'Ateneo BUILD · Internal, Ateneo only' } : s;
  }, [question, result, label, value, chart, unit, kicker, hint]);
  const [spec, setSpec] = useState(baseSpec);
  useEffect(() => {
    let alive = true;
    setSpec(baseSpec);
    if (!result.internal) withCoverage(baseSpec).then(s => alive && setSpec(s));
    return () => { alive = false; };
  }, [baseSpec, result.internal]);

  const uniqueName = (base, ext) => {
    let n = `${base}.${ext}`, i = 2;
    while (projectFiles.some(f => f.name === n)) n = `${base}-${i++}.${ext}`;
    return n;
  };

  const makePost = async () => {
    setBusy('post'); setMsg('');
    try {
      const pid = await ensureProject();
      await createFile(pid, uniqueName(slugify(question), 'chart'), JSON.stringify(spec, null, 2));
    } catch (e) { setMsg(e.message); } finally { setBusy(''); }
  };
  const saveData = async () => {
    setBusy('data'); setMsg('');
    try {
      const pid = await ensureProject();
      const name = uniqueName(slugify(question), 'datasource');
      await createFile(pid, name, JSON.stringify(buildDatasource(question, result), null, 2));
      setMsg(`Saved ${name}`);
    } catch (e) { setMsg(e.message); } finally { setBusy(''); }
  };
  const copySql = async () => {
    await navigator.clipboard.writeText(result.sql || '');
    setCopied(true); setTimeout(() => setCopied(false), 1500);
  };

  const preview = rowsToData(result, label, value, 3).map(d => `${d.label} ${formatPostValue(d.value, unit)}`).join(' · ');

  return (
    <section className="dl-result">
      <header className="dl-result-head">
        <div>
          <div className="dl-eyebrow">{result.rows.length} rows · {result.ms ?? '–'} ms · read-only</div>
          <h2 className="dl-result-title">{question}</h2>
          {preview && <div className="dl-result-sub">{preview}</div>}
        </div>
        <div className="dl-actions">
          <button className="dl-btn dl-btn-primary" onClick={makePost} disabled={!!busy}>
            {busy === 'post' ? <Loader2 size={14} className="spin" /> : <Plus size={14} />} Make post
          </button>
          <button className="dl-btn" onClick={saveData} disabled={!!busy}>Save as data</button>
          <button className="dl-btn" onClick={copySql}>{copied ? <Check size={14} /> : <Copy size={14} />} SQL</button>
        </div>
      </header>
      {msg && <div className="dl-note">{msg}</div>}
      <HowToCite cite={result.cite} compact />

      <div className="dl-tabs">
        {[['post', 'Post preview'], ['table', 'Table'], ['sql', 'SQL'], ['sources', `Sources (${result.sources?.length || result.cite?.works?.length || 0})`]].map(([k, l]) => (
          <button key={k} className={`dl-tab${tab === k ? ' active' : ''}`} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'post' && (
        <div className="dl-post">
          <div className="dl-post-controls">
            <label>Draw as
              <select value={chart} onChange={e => setChart(e.target.value)}>
                <option value="bar">Ranked bars</option>
                <option value="line">Line over time</option>
                <option value="kpi">One big number</option>
                <option value="tiles">Headline numbers (tiles)</option>
                {codeColumn(result) && <option value="map">Map of the Philippines</option>}
              </select>
            </label>
            <label>Labels
              <select value={label} onChange={e => setLabel(e.target.value)}>{result.columns.map(c => <option key={c}>{c}</option>)}</select>
            </label>
            <label>Values
              <select value={value} onChange={e => setValue(e.target.value)}>{result.columns.map(c => <option key={c}>{c}</option>)}</select>
            </label>
            <p className="dl-muted">Edit the answer, highlight and size after you make the post.</p>
          </div>
          <PostChecks spec={spec} svgSelector=".dl-post-frame svg.rs-post" allowSource={false} />
          <div className="dl-post-frame"><PostCard spec={spec} /></div>
        </div>
      )}
      {tab === 'table' && <ResultTable result={result} />}
      {tab === 'sql' && (
        <div>
          <pre className="dl-sql">{result.sql}</pre>
          <button className="dl-btn" onClick={() => onOpenSql(result.sql)}>Edit in SQL view</button>
        </div>
      )}
      {tab === 'sources' && <><HowToCite cite={result.cite} /><Sources sources={result.sources} site={result.site} cite={result.cite} /></>}
    </section>
  );
}

// ── Ateneo BUILD Database: ask + starters ─────────────────────────────────────────

function AskView({ state, setState, onOpenSql }) {
  const [q, setQ] = useState('');
  const run = async (question, fn, hint, kicker) => {
    setState({ loading: question, error: '', result: null });
    try {
      const result = await fn();
      setState({ loading: '', error: '', result, question, hint: hint || result.plan || {}, kicker });
    } catch (e) { setState({ loading: '', error: e.message, result: null }); }
  };
  const ask = () => q.trim() && run(q.trim(), () => pdcAsk(q.trim()), null, '');
  const topics = [...new Set(PDC_STARTERS.map(s => s.topic))];

  return (
    <div className="dl-main-inner">
      <div className="dl-hero">
        <h1 className="dl-h1">Ask the Ateneo BUILD Database</h1>
        <p className="dl-lede">Public Philippine data from BetterGov.PH, COA, DBM, DPWH, PSA, COMELEC and others, joined by place and year. Every answer keeps its SQL and its sources.</p>
        <div className="dl-ask">
          <Search size={17} />
          <input value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && ask()}
            placeholder="e.g. Which provinces had the most flood-control projects in 2024?" />
          <button className="dl-btn dl-btn-primary" onClick={ask} disabled={!q.trim() || !!state.loading}>
            Ask <CornerDownLeft size={13} />
          </button>
        </div>
      </div>

      {state.loading && <div className="dl-loading"><Loader2 size={15} className="spin" /> Looking up “{state.loading}”…</div>}
      {state.error && <div className="dl-error">{state.error}</div>}
      {state.result && (
        <ResultPanel question={state.question} result={state.result} hint={state.hint} kicker={state.kicker} onOpenSql={onOpenSql} />
      )}

      <div className="dl-starters">
        <div className="dl-section-title">Starter questions <span className="dl-muted">tested queries, no AI involved</span></div>
        {topics.map(topic => (
          <div key={topic} className="dl-starter-group">
            <div className="dl-starter-topic">{topic}</div>
            <div className="dl-starter-list">
            {PDC_STARTERS.filter(s => s.topic === topic).map(s => (
              <button key={s.id} className="dl-starter" disabled={!!state.loading}
                onClick={() => run(s.question, () => pdcQuery(s.sql), s, s.topic)}>
                {s.question}
              </button>
            ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Indicators browser ──────────────────────────────────────────────────────

function finestLevel(level = '') {
  const l = level.toLowerCase();
  if (l.includes('city') || l.includes('barangay')) return 'city';
  if (l.includes('province')) return 'province';
  if (l.includes('region')) return 'region';
  return null;
}
function lastPeriod(periods = '') {
  const m = periods.match(/\.\.([^\s(]+)/);
  return m ? m[1] : null;
}

function VariablesView({ setState, go }) {
  const [cat, setCat] = useState(null);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState('');
  useEffect(() => { pdcCatalog().then(setCat).catch(e => setErr(e.message)); }, []);
  if (err) return <div className="dl-main-inner"><div className="dl-error">{err}</div></div>;
  if (!cat) return <div className="dl-main-inner"><div className="dl-loading"><Loader2 size={15} className="spin" /> Loading the catalog…</div></div>;

  const byDs = Object.fromEntries(cat.datasets.map(d => [d.id, d]));
  const vars = cat.variables.filter(v => !filter || `${v.name} ${v.description} ${v.dataset}`.toLowerCase().includes(filter.toLowerCase()));
  const groups = [...new Set(vars.map(v => v.dataset))];

  const open = async (v, mode) => {
    const lvl = finestLevel(v.level) || 'region';
    const per = lastPeriod(v.periods);
    const sql = mode === 'trend'
      ? `SELECT period, ROUND(AVG(value), 2) AS ${v.id}\nFROM v_obs\nWHERE variable = '${v.id}' AND place_type = '${lvl}'\nGROUP BY period\nORDER BY period\nLIMIT 60`
      : `SELECT place_name AS place, ROUND(value, 2) AS ${v.id}\nFROM v_obs\nWHERE variable = '${v.id}' AND place_type = '${lvl}'${per ? ` AND period = '${per}'` : ''}\nORDER BY ${v.id} DESC\nLIMIT 15`;
    const question = mode === 'trend' ? `${v.name}: average across ${lvl === 'city' ? 'cities and towns' : lvl === 'province' ? 'provinces' : 'regions'} over time` : `${v.name}: top places${per ? `, ${per}` : ''}`;
    setState({ loading: question, error: '', result: null });
    go('pdc');
    try {
      const result = await pdcQuery(sql);
      setState({ loading: '', error: '', result, question, hint: { unit: v.unit, chart: mode === 'trend' ? 'line' : 'bar' }, kicker: byDs[v.dataset]?.publisher || '' });
    } catch (e) { setState({ loading: '', error: e.message, result: null }); }
  };

  return (
    <div className="dl-main-inner">
      <h1 className="dl-h1">Indicators</h1>
      <p className="dl-lede">{cat.variables.length} indicators from {cat.datasets.length} datasets, keyed by PSGC place code and period.</p>
      <input className="dl-filter" placeholder="Filter indicators" value={filter} onChange={e => setFilter(e.target.value)} />
      {groups.map(g => (
        <div key={g} className="dl-var-group">
          <div className="dl-var-ds">{byDs[g]?.title || g} <span className="dl-muted">{byDs[g]?.publisher}{byDs[g]?.licence ? ` · ${byDs[g].licence}` : ''}</span></div>
          {vars.filter(v => v.dataset === g).map(v => (
            <div key={v.id} className="dl-var">
              <div>
                <div className="dl-var-name">{v.name}</div>
                <div className="dl-muted">{v.unit} · {v.level} · {v.periods}</div>
              </div>
              <div className="dl-var-actions">
                <button className="dl-btn" onClick={() => open(v, 'rank')}>Top places</button>
                <button className="dl-btn" onClick={() => open(v, 'trend')}>Over time</button>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

// ── SQL ─────────────────────────────────────────────────────────────────────

function SqlView({ sql, setSql, setState, go }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async () => {
    setBusy(true); setErr('');
    try {
      const result = await pdcQuery(sql);
      setState({ loading: '', error: '', result, question: 'Custom query', hint: {}, kicker: '' });
      go('pdc');
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="dl-main-inner">
      <h1 className="dl-h1">SQL</h1>
      <p className="dl-lede">One read-only SELECT against the Ateneo BUILD Database tables (place, v_obs, flood_project, budget, lgu_finance, lgu_audit_opinion, salary_agency_year, bill, organisation, school, air_quality_daily, dataset, variable). Up to 5,000 rows, 8-second limit.</p>
      <textarea className="dl-sql-input" spellCheck={false} value={sql} onChange={e => setSql(e.target.value)}
        onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') run(); }} />
      <div className="dl-row">
        <button className="dl-btn dl-btn-primary" onClick={run} disabled={busy || !sql.trim()}>
          {busy ? <Loader2 size={14} className="spin" /> : <Play size={14} />} Run
        </button>
        <span className="dl-muted">⌘/Ctrl + Enter</span>
      </div>
      {err && <div className="dl-error">{err}</div>}
    </div>
  );
}

// ── Ateneo-only tier ────────────────────────────────────────────────────────

function PrivateView({ setState, go }) {
  const [cat, setCat] = useState(null);
  const [err, setErr] = useState('');
  const [sql, setSql] = useState('SELECT * FROM private_dataset LIMIT 50');
  const [busy, setBusy] = useState(false);
  useEffect(() => { pdcPrivateCatalog().then(setCat).catch(e => setErr(e.message)); }, []);
  const run = async () => {
    setBusy(true); setErr('');
    try {
      const result = await pdcPrivateQuery(sql);
      setState({ loading: '', error: '', result, question: 'Ateneo-only query', hint: {}, kicker: 'Internal' });
      go('pdc');
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const tables = cat?.tables || cat?.datasets || cat?.rows || [];
  return (
    <div className="dl-main-inner">
      <h1 className="dl-h1">Ateneo-only data</h1>
      <div className="dl-privacy">
        <b>Privacy notice.</b> This view shows aggregate figures from Ateneo internal sources (ITE and JGSOM). No group smaller than 5 is shown,
        and nothing here identifies a person. Only signed-in, verified @ateneo.edu accounts can run these queries; each one runs with your own Google sign-in.
        Posts made here are marked <b>Internal, Ateneo only</b> and cannot be shared by public link. Keep them inside the university.
        Data controller: Ateneo de Manila University, through its University Data Protection Office
        (<a href="mailto:info.udpo@ateneo.edu">info.udpo@ateneo.edu</a>). Project contact: Joben Ilagan, Ateneo BUILD.
      </div>
      {err && <div className="dl-error">{err}</div>}
      {!cat && !err && <div className="dl-loading"><Loader2 size={15} className="spin" /> Checking your Ateneo access…</div>}
      {cat && (
        <div className="dl-muted">Tables: private_dataset, survey_item, survey_answer, jgsom_enrollment, jgsom_program_flow, ite_requests_summary, plus every public Ateneo BUILD Database table.
          {Array.isArray(tables) && tables.length > 0 && <> {tables.length} internal datasets listed.</>}</div>
      )}
      <textarea className="dl-sql-input" spellCheck={false} value={sql} onChange={e => setSql(e.target.value)}
        onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') run(); }} />
      <div className="dl-row">
        <button className="dl-btn dl-btn-primary" onClick={run} disabled={busy || !sql.trim()}>
          {busy ? <Loader2 size={14} className="spin" /> : <Play size={14} />} Run
        </button>
        <span className="dl-muted">Read-only, 60 queries a minute</span>
      </div>
    </div>
  );
}

// ── Shell ───────────────────────────────────────────────────────────────────

export default function DataLibrary() {
  const [section, setSection] = useState('pdc');
  const [state, setState] = useState({ loading: '', error: '', result: null });
  const [sql, setSql] = useState(PDC_STARTERS[0].sql);
  const groups = [...new Set(SECTIONS.map(s => s.group))];

  return (
    <div className="data-library">
      <nav className="dl-nav">
        {groups.map(g => (
          <div key={g} className="dl-nav-group">
            <div className="dl-nav-label">{g}</div>
            {SECTIONS.filter(s => s.group === g).map(s => (
              <button key={s.id} className={`dl-nav-item${section === s.id ? ' active' : ''}`} onClick={() => setSection(s.id)}>
                <s.icon size={14} /> {s.label}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="dl-main">
        {section === 'pdc'   && <AskView state={state} setState={setState} onOpenSql={(s) => { setSql(s); setSection('sql'); }} />}
        {section === 'vars'  && <VariablesView setState={setState} go={setSection} />}
        {section === 'sql'   && <SqlView sql={sql} setSql={setSql} setState={setState} go={setSection} />}
        {section === 'private' && <PrivateView setState={setState} go={setSection} />}
        {section === 'air'   && <div className="dl-embed"><AirQuality /></div>}
        {section === 'files' && (
          <div className="dl-main-inner">
            <h1 className="dl-h1">Your data</h1>
            <p className="dl-lede">Upload a CSV, link a Google Sheet, or pull from an API connector. Saved sources live in the open project as .datasource files.</p>
            <div className="dl-embed-panel"><DataTab /></div>
          </div>
        )}
      </div>
    </div>
  );
}
