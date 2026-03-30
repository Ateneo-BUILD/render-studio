/**
 * DataTab — manage data sources (CSV/TSV uploads + Google Sheets) for the project.
 */

import { useRef, useState } from 'react';
import { Upload, Trash2, Database, Sheet, RefreshCw } from 'lucide-react';
import useStore from '../../store/index.js';
import { parseCSV, createDatasource, parseDatasource } from '../../utils/datasource.js';
import * as api from '../../api.js';

const SHEETS_RE = /docs\.google\.com\/spreadsheets/;

export default function DataTab() {
  const activeProjectId = useStore(s => s.activeProjectId);
  const projectFiles    = useStore(s => s.projectFiles);
  const openFiles       = useStore(s => s.openFiles);
  const createFile      = useStore(s => s.createFile);
  const deleteFile      = useStore(s => s.deleteFile);

  const [uploading,   setUploading]   = useState(false);
  const [sheetUrl,    setSheetUrl]    = useState('');
  const [connecting,  setConnecting]  = useState(false);
  const [sheetPicker, setSheetPicker] = useState(null); // { sheets[], title, url, columns, rows }
  const [pickedSheet, setPickedSheet] = useState('');
  const [error,       setError]       = useState(null);
  const [selected,    setSelected]    = useState(null);
  const [dsCache,     setDsCache]     = useState({});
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
        // Multiple sheets — ask which one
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

  return (
    <div className="data-tab">
      {/* CSV upload */}
      <div className="data-tab-upload">
        <input ref={fileInputRef} type="file" accept=".csv,.tsv,.txt"
          style={{ display: 'none' }} onChange={handleFileSelect} />
        <button className="data-upload-btn"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading || !activeProjectId}>
          <Upload size={13} />
          {uploading ? 'Importing…' : 'Import CSV / TSV'}
        </button>
      </div>

      {/* Google Sheets connect */}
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

        {/* Sheet picker (when spreadsheet has multiple sheets) */}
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

      {/* Datasource list */}
      {dsFiles.length === 0 ? (
        <div className="data-tab-empty">
          <Database size={24} style={{ opacity: 0.3, marginBottom: 8 }} />
          <div>No data sources yet.</div>
          <div style={{ fontSize: 11, marginTop: 4 }}>Upload a CSV or connect a Google Sheet.</div>
        </div>
      ) : (
        <div className="data-tab-list">
          {dsFiles.map(f => {
            const ds = dsCache[f.name];
            const isOpen = selected === f.name;
            const isSheet = ds?.sourceType === 'sheets';
            return (
              <div key={f.name} className={`data-ds-item${isOpen ? ' open' : ''}`}>
                <div className="data-ds-header" onClick={() => handleExpand(f.name)}>
                  {isSheet
                    ? <Sheet size={11} style={{ flexShrink: 0, color: '#34a853', opacity: 0.8 }} />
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
                        {isSheet ? '🔗 ' : '📄 '}{ds.sourceRef}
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
