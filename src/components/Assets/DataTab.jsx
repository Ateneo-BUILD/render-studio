/**
 * DataTab — manage data sources (CSV/TSV uploads) for the project.
 * Lives in the Asset Panel under the "Data" tab.
 */

import { useRef, useState } from 'react';
import { Upload, Trash2, RefreshCw, Database } from 'lucide-react';
import useStore from '../../store/index.js';
import { parseCSV, createDatasource, parseDatasource } from '../../utils/datasource.js';
import * as api from '../../api.js';

export default function DataTab() {
  const activeProjectId = useStore(s => s.activeProjectId);
  const projectFiles    = useStore(s => s.projectFiles);
  const openFiles       = useStore(s => s.openFiles);
  const createFile      = useStore(s => s.createFile);
  const deleteFile      = useStore(s => s.deleteFile);

  const [uploading, setUploading] = useState(false);
  const [error,     setError]     = useState(null);
  const [selected,  setSelected]  = useState(null); // filename of expanded datasource
  const [dsCache,   setDsCache]   = useState({});   // filename → parsed datasource
  const fileInputRef = useRef(null);

  const dsFiles = projectFiles.filter(f => f.name.endsWith('.datasource'));

  const loadDs = async (filename) => {
    if (dsCache[filename]) return dsCache[filename];
    // Check open files first
    const open = openFiles.find(f => f.name === filename && f.projectId === activeProjectId);
    const content = open?.content ?? (await api.readFile(activeProjectId, filename)).content;
    const ds = parseDatasource(content);
    if (ds) setDsCache(prev => ({ ...prev, [filename]: ds }));
    return ds;
  };

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !activeProjectId) return;
    e.target.value = '';

    setUploading(true);
    setError(null);
    try {
      const text = await file.text();
      const { columns, rows } = parseCSV(text);
      if (columns.length === 0) throw new Error('No columns found. Is this a valid CSV?');

      const baseName = file.name.replace(/\.(csv|tsv|txt)$/i, '');
      const dsName   = baseName.replace(/[^a-zA-Z0-9_\-. ]/g, '_');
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
      {/* Upload */}
      <div className="data-tab-upload">
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.tsv,.txt"
          style={{ display: 'none' }}
          onChange={handleFileSelect}
        />
        <button
          className="data-upload-btn"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading || !activeProjectId}
        >
          <Upload size={13} />
          {uploading ? 'Importing…' : 'Import CSV / TSV'}
        </button>
        {error && <div className="data-upload-error">{error}</div>}
      </div>

      {/* List */}
      {dsFiles.length === 0 ? (
        <div className="data-tab-empty">
          <Database size={24} style={{ opacity: 0.3, marginBottom: 8 }} />
          <div>No data sources yet.</div>
          <div style={{ fontSize: 11, marginTop: 4 }}>Upload a CSV to get started.</div>
        </div>
      ) : (
        <div className="data-tab-list">
          {dsFiles.map(f => {
            const ds = dsCache[f.name];
            const isOpen = selected === f.name;
            return (
              <div key={f.name} className={`data-ds-item${isOpen ? ' open' : ''}`}>
                <div className="data-ds-header" onClick={() => handleExpand(f.name)}>
                  <Database size={11} style={{ flexShrink: 0, opacity: 0.6 }} />
                  <span className="data-ds-name">{f.name.replace('.datasource', '')}</span>
                  {ds && (
                    <span className="data-ds-meta">
                      {ds.columns.length}c × {ds.rows.length}r
                    </span>
                  )}
                  <button
                    className="data-ds-delete"
                    onClick={e => { e.stopPropagation(); handleDelete(f.name); }}
                    title="Delete"
                  >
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
                        <thead>
                          <tr>{ds.columns.map(c => <th key={c}>{c}</th>)}</tr>
                        </thead>
                        <tbody>
                          {ds.rows.slice(0, 3).map((row, i) => (
                            <tr key={i}>
                              {ds.columns.map((_, ci) => (
                                <td key={ci}>{String(row[ci] ?? '')}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="data-ds-footer">
                      <span style={{ fontSize: 10, color: 'var(--color-dim)' }}>
                        Source: {ds.sourceRef}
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
