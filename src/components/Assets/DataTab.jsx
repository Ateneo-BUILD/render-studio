/**
 * DataTab — manage data sources (CSV/TSV uploads + Google Sheets + API connectors) for the project.
 */

import { useEffect, useRef, useState } from 'react';
import { Upload, Trash2, Database, Sheet, RefreshCw, Plug, ChevronRight } from '../../icons.jsx';
import useStore from '../../store/index.js';
import { parseCSV, createDatasource, parseDatasource } from '../../utils/datasource.js';
import * as api from '../../api.js';

const SHEETS_RE = /docs\.google\.com\/spreadsheets/;

const SECTION_TABS = ['CSV / TSV', 'Google Sheets', 'API'];

export default function DataTab() {
  const activeProjectId = useStore(s => s.activeProjectId);
  const projectFiles    = useStore(s => s.projectFiles);
  const openFiles       = useStore(s => s.openFiles);
  const createFile      = useStore(s => s.createFile);
  const deleteFile      = useStore(s => s.deleteFile);

  const [sectionTab,  setSectionTab]  = useState('CSV / TSV');
  const [uploading,   setUploading]   = useState(false);
  const [sheetUrl,    setSheetUrl]    = useState('');
  const [connecting,  setConnecting]  = useState(false);
  const [sheetPicker, setSheetPicker] = useState(null);
  const [pickedSheet, setPickedSheet] = useState('');
  const [error,       setError]       = useState(null);
  const [selected,    setSelected]    = useState(null);
  const [dsCache,     setDsCache]     = useState({});

  // API connector state
  const [connectors,    setConnectors]    = useState([]);
  const [connLoading,   setConnLoading]   = useState(false);
  const [activeConn,    setActiveConn]    = useState(null);   // connector id
  const [connParams,    setConnParams]    = useState({});
  const [connFetching,  setConnFetching]  = useState(false);
  const [connResult,    setConnResult]    = useState(null);   // {columns, rows}
  const [connSaveName,  setConnSaveName]  = useState('');

  const fileInputRef = useRef(null);

  const dsFiles = projectFiles.filter(f => f.name.endsWith('.datasource'));

  const loadDs = async (filename) => {
    if (dsCache[filename]) return dsCache[filename];
    const open = openFiles.find(f => f.name === filename && f.projectId === activeProjectId);
    const content = open?.content ?? (await api.readFile(activeProjectId, filename)).content;
    const ds = parseDatasource(content);
    if (ds) setDsCache(prev => ({ ...prev, [filename]: ds }));
    return ds;
  };

  // Load connectors when API tab opens
  useEffect(() => {
    if (sectionTab !== 'API') return;
    setConnLoading(true);
    fetch('/api/connectors', { credentials: 'include' })
      .then(r => r.json())
      .then(list => { setConnectors(list); setConnLoading(false); })
      .catch(() => setConnLoading(false));
  }, [sectionTab]);

  // When connector is selected, initialise params with defaults
  const selectConnector = (connId) => {
    const c = connectors.find(c => c.id === connId);
    if (!c) return;
    setActiveConn(connId);
    const defaults = {};
    for (const p of c.params) defaults[p.id] = p.default ?? '';
    setConnParams(defaults);
    setConnResult(null);
    setConnSaveName(c.name);
    setError(null);
  };

  // ── CSV upload ──────────────────────────────────────────────────────────────
  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !activeProjectId) return;
    e.target.value = '';
    setUploading(true);
    setError(null);
    try {
      const text = await file.text();
      const { columns, rows } = parseCSV(text);
      if (columns.length === 0) throw new Error('No columns found — is this a valid CSV?');
      const dsName   = file.name.replace(/\.(csv|tsv|txt)$/i, '').replace(/[^a-zA-Z0-9_\-. ]/g, '_');
      const filename = `${dsName}.datasource`;
      const ds = createDatasource(dsName, 'csv', file.name, columns, rows);
      await createFile(activeProjectId, filename, JSON.stringify(ds, null, 2));
      setDsCache(prev => ({ ...prev, [filename]: ds }));
      setSelected(filename);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  // ── Google Sheets connect ───────────────────────────────────────────────────
  const handleConnectSheet = async () => {
    if (!sheetUrl.trim() || !activeProjectId) return;
    setConnecting(true);
    setError(null);
    setSheetPicker(null);
    try {
      const r = await fetch(`/api/projects/${activeProjectId}/datasources/sheets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: sheetUrl.trim() }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? 'Failed to connect');
      if (data.sheets?.length > 1) {
        setSheetPicker(data);
        setPickedSheet(data.sheetName);
      } else {
        await saveSheetDatasource(data, sheetUrl.trim());
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setConnecting(false);
    }
  };

  const handlePickSheet = async () => {
    if (!sheetPicker || !pickedSheet) return;
    setConnecting(true);
    setError(null);
    try {
      const r = await fetch(`/api/projects/${activeProjectId}/datasources/sheets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: sheetUrl.trim(), sheetName: pickedSheet }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? 'Failed to connect');
      await saveSheetDatasource(data, sheetUrl.trim());
      setSheetPicker(null);
      setSheetUrl('');
    } catch (err) {
      setError(err.message);
    } finally {
      setConnecting(false);
    }
  };

  const saveSheetDatasource = async (data, url) => {
    const { title, sheetName, columns, rows } = data;
    const dsName   = `${title}${sheetName && sheetName !== title ? ` – ${sheetName}` : ''}`;
    const filename = `${dsName.replace(/[^a-zA-Z0-9_\-. ]/g, '_')}.datasource`;
    const ds = createDatasource(dsName, 'sheets', url, columns, rows);
    await createFile(activeProjectId, filename, JSON.stringify(ds, null, 2));
    setDsCache(prev => ({ ...prev, [filename]: ds }));
    setSelected(filename);
    setSheetUrl('');
    setSheetPicker(null);
  };

  // ── Refresh a sheets datasource ─────────────────────────────────────────────
  const handleRefresh = async (e, filename) => {
    e.stopPropagation();
    const ds = dsCache[filename];
    if (!ds || ds.sourceType !== 'sheets') return;
    setError(null);
    try {
      const r = await fetch(`/api/projects/${activeProjectId}/datasources/sheets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: ds.sourceRef }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? 'Refresh failed');
      const updated = createDatasource(ds.name, 'sheets', ds.sourceRef, data.columns, data.rows);
      await api.writeFile(activeProjectId, filename, JSON.stringify(updated, null, 2));
      setDsCache(prev => ({ ...prev, [filename]: updated }));
    } catch (err) {
      setError(err.message);
    }
  };

  // ── API connector fetch ─────────────────────────────────────────────────────
  const handleConnectorFetch = async () => {
    if (!activeConn || !activeProjectId) return;
    setConnFetching(true);
    setError(null);
    setConnResult(null);
    try {
      const r = await fetch(`/api/connectors/${activeConn}/fetch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(connParams),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? 'Fetch failed');
      setConnResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setConnFetching(false);
    }
  };

  const handleConnectorSave = async () => {
    if (!connResult || !connSaveName.trim() || !activeProjectId) return;
    const dsName   = connSaveName.trim();
    const filename = `${dsName.replace(/[^a-zA-Z0-9_\-. ]/g, '_')}.datasource`;
    const ds = createDatasource(dsName, 'api', activeConn, connResult.columns, connResult.rows);
    await createFile(activeProjectId, filename, JSON.stringify(ds, null, 2));
    setDsCache(prev => ({ ...prev, [filename]: ds }));
    setSelected(filename);
    setConnResult(null);
    setSectionTab('CSV / TSV'); // jump to list view
  };

  const handleDelete = async (filename) => {
    if (!confirm(`Delete "${filename}"?`)) return;
    await deleteFile(activeProjectId, filename);
    setDsCache(prev => { const n = { ...prev }; delete n[filename]; return n; });
    if (selected === filename) setSelected(null);
  };

  const handleExpand = async (filename) => {
    if (selected === filename) { setSelected(null); return; }
    setSelected(filename);
    await loadDs(filename);
  };

  // ── Render ──────────────────────────────────────────────────────────────────

  const conn = connectors.find(c => c.id === activeConn);

  return (
    <div className="data-tab">
      {/* Section tabs */}
      <div className="data-section-tabs">
        {SECTION_TABS.map(t => (
          <button
            key={t}
            className={`data-section-tab${sectionTab === t ? ' active' : ''}`}
            onClick={() => { setSectionTab(t); setError(null); }}
          >
            {t}
          </button>
        ))}
      </div>

      {/* ── CSV Tab ─────────────────────────────────────────────────────── */}
      {sectionTab === 'CSV / TSV' && (
        <div className="data-tab-upload">
          <input ref={fileInputRef} type="file" accept=".csv,.tsv,.txt"
            style={{ display: 'none' }} onChange={handleFileSelect} />
          <button className="data-upload-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || !activeProjectId}>
            <Upload size={13} />
            {uploading ? 'Importing…' : 'Import CSV / TSV'}
          </button>
          {error && <div className="data-upload-error">{error}</div>}
        </div>
      )}

      {/* ── Sheets Tab ──────────────────────────────────────────────────── */}
      {sectionTab === 'Google Sheets' && (
        <div className="data-tab-sheets">
          <div className="data-sheets-row">
            <input
              className="data-sheets-input"
              placeholder="Paste Google Sheets URL…"
              value={sheetUrl}
              onChange={e => { setSheetUrl(e.target.value); setSheetPicker(null); }}
              onKeyDown={e => e.key === 'Enter' && handleConnectSheet()}
              disabled={connecting}
            />
            <button
              className="data-sheets-btn"
              onClick={handleConnectSheet}
              disabled={connecting || !sheetUrl.trim() || !SHEETS_RE.test(sheetUrl)}
              title="Connect Google Sheet"
            >
              {connecting ? '…' : 'Connect'}
            </button>
          </div>

          {sheetPicker && (
            <div className="data-sheets-picker">
              <span className="data-sheets-picker-label">Pick a sheet:</span>
              <select className="ds-bind-select" value={pickedSheet}
                onChange={e => setPickedSheet(e.target.value)}>
                {sheetPicker.sheets.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <button className="data-sheets-btn" onClick={handlePickSheet} disabled={connecting}>
                Import
              </button>
            </div>
          )}

          {error && <div className="data-upload-error">{error}</div>}
        </div>
      )}

      {/* ── API Tab ─────────────────────────────────────────────────────── */}
      {sectionTab === 'API' && (
        <div className="data-api-section">
          {connLoading ? (
            <div className="data-tab-empty" style={{ paddingTop: 16 }}>
              <div style={{ fontSize: 11, color: 'var(--color-dim)' }}>Loading connectors…</div>
            </div>
          ) : connectors.length === 0 ? (
            <div className="data-tab-empty" style={{ paddingTop: 16 }}>
              <Plug size={22} style={{ opacity: 0.3, marginBottom: 8 }} />
              <div>No connectors available.</div>
            </div>
          ) : (
            <>
              {/* Connector picker */}
              {!activeConn && (
                <div className="data-conn-list">
                  {connectors.map(c => (
                    <button
                      key={c.id}
                      className={`data-conn-item${!c.available ? ' unavailable' : ''}`}
                      onClick={() => c.available && selectConnector(c.id)}
                      title={!c.available ? 'API key not configured' : c.description}
                    >
                      <Plug size={11} style={{ flexShrink: 0, opacity: 0.7 }} />
                      <div className="data-conn-info">
                        <span className="data-conn-name">{c.name}</span>
                        <span className="data-conn-category">{c.category}</span>
                      </div>
                      {c.available
                        ? <ChevronRight size={11} style={{ opacity: 0.4, marginLeft: 'auto' }} />
                        : <span className="data-conn-badge">no key</span>
                      }
                    </button>
                  ))}
                </div>
              )}

              {/* Connector params form */}
              {activeConn && conn && !connResult && (
                <div className="data-conn-form">
                  <div className="data-conn-form-header">
                    <button className="data-conn-back" onClick={() => { setActiveConn(null); setError(null); }}>
                      ← Back
                    </button>
                    <span className="data-conn-form-title">{conn.name}</span>
                  </div>
                  <div className="data-conn-desc">{conn.description}</div>

                  {conn.params.map(p => {
                    if (p.visibleWhen && connParams[p.visibleWhen.param] !== p.visibleWhen.value) return null;
                    return (
                      <div key={p.id} className="data-conn-field">
                        <label className="data-conn-field-label">{p.label}</label>
                        {p.type === 'select' ? (
                          <select
                            className="ds-bind-select"
                            value={connParams[p.id] ?? p.default ?? ''}
                            onChange={e => setConnParams(prev => ({ ...prev, [p.id]: e.target.value }))}
                          >
                            {p.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                          </select>
                        ) : (
                          <input
                            className="data-sheets-input"
                            value={connParams[p.id] ?? p.default ?? ''}
                            onChange={e => setConnParams(prev => ({ ...prev, [p.id]: e.target.value }))}
                            placeholder={p.hint ?? ''}
                          />
                        )}
                        {p.hint && p.type !== 'select' && (
                          <span className="data-conn-hint">{p.hint}</span>
                        )}
                      </div>
                    );
                  })}

                  {error && <div className="data-upload-error">{error}</div>}

                  <button
                    className="data-sheets-btn"
                    style={{ marginTop: 8, width: '100%' }}
                    onClick={handleConnectorFetch}
                    disabled={connFetching}
                  >
                    {connFetching ? 'Fetching…' : 'Fetch Data'}
                  </button>
                </div>
              )}

              {/* Result preview + save */}
              {activeConn && conn && connResult && (
                <div className="data-conn-result">
                  <div className="data-conn-form-header">
                    <button className="data-conn-back" onClick={() => { setConnResult(null); setError(null); }}>
                      ← Refetch
                    </button>
                    <span className="data-conn-form-title">{conn.name}</span>
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--color-dim)', marginBottom: 6 }}>
                    {connResult.columns.length} columns · {connResult.rows.length} rows
                  </div>

                  <div className="data-ds-preview-wrap" style={{ marginBottom: 8 }}>
                    <table className="ds-preview-table">
                      <thead><tr>{connResult.columns.map(c => <th key={c}>{c}</th>)}</tr></thead>
                      <tbody>
                        {connResult.rows.slice(0, 4).map((row, i) => (
                          <tr key={i}>{connResult.columns.map((_, ci) => (
                            <td key={ci}>{String(row[ci] ?? '')}</td>
                          ))}</tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="data-conn-save-row">
                    <input
                      className="data-sheets-input"
                      value={connSaveName}
                      onChange={e => setConnSaveName(e.target.value)}
                      placeholder="Datasource name…"
                      style={{ flex: 1 }}
                    />
                    <button
                      className="data-sheets-btn"
                      onClick={handleConnectorSave}
                      disabled={!connSaveName.trim()}
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Datasource list — always visible */}
      {dsFiles.length === 0 ? (
        <div className="data-tab-empty">
          <Database size={24} style={{ opacity: 0.3, marginBottom: 8 }} />
          <div>No data sources yet.</div>
          <div style={{ fontSize: 11, marginTop: 4, color: 'var(--color-dim)' }}>
            Import CSV, connect a Sheet, or pull from an API connector.
          </div>
        </div>
      ) : (
        <div className="data-tab-list">
          {dsFiles.map(f => {
            const ds = dsCache[f.name];
            const isOpen = selected === f.name;
            const isSheet = ds?.sourceType === 'sheets';
            const isApiDs = ds?.sourceType === 'api';
            return (
              <div key={f.name} className={`data-ds-item${isOpen ? ' open' : ''}`}>
                <div className="data-ds-header" onClick={() => handleExpand(f.name)}>
                  {isSheet
                    ? <Sheet size={11} style={{ flexShrink: 0, color: '#34a853', opacity: 0.8 }} />
                    : isApiDs
                      ? <Plug size={11} style={{ flexShrink: 0, color: 'var(--signal)', opacity: 0.8 }} />
                      : <Database size={11} style={{ flexShrink: 0, opacity: 0.6 }} />}
                  <span className="data-ds-name">{f.name.replace('.datasource', '')}</span>
                  {ds && <span className="data-ds-meta">{ds.columns.length}c × {ds.rows.length}r</span>}
                  {isSheet && (
                    <button className="data-ds-delete" title="Refresh from sheet"
                      onClick={e => handleRefresh(e, f.name)}>
                      <RefreshCw size={10} />
                    </button>
                  )}
                  <button className="data-ds-delete" title="Delete"
                    onClick={e => { e.stopPropagation(); handleDelete(f.name); }}>
                    <Trash2 size={11} />
                  </button>
                </div>

                {isOpen && ds && (
                  <div className="data-ds-preview">
                    <div className="data-ds-cols">
                      {ds.columns.map(c => <span key={c} className="data-ds-col-chip">{c}</span>)}
                    </div>
                    <div className="data-ds-preview-wrap">
                      <table className="ds-preview-table">
                        <thead><tr>{ds.columns.map(c => <th key={c}>{c}</th>)}</tr></thead>
                        <tbody>
                          {ds.rows.slice(0, 3).map((row, i) => (
                            <tr key={i}>{ds.columns.map((_, ci) => (
                              <td key={ci}>{String(row[ci] ?? '')}</td>
                            ))}</tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="data-ds-footer">
                      <span style={{ fontSize: 10, color: 'var(--color-dim)' }}>
                        {isSheet ? '🔗 ' : isApiDs ? '⚡ ' : '📄 '}{ds.sourceRef}
                        {ds.updatedAt && ` · ${new Date(ds.updatedAt).toLocaleDateString()}`}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
