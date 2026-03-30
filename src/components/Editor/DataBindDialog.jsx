/**
 * DataBindDialog — column-mapping modal for binding a datasource to a chart or timeline.
 *
 * Props:
 *   fileType      'bar' | 'timeline'
 *   projectId     string
 *   dsFiles       [{name}]  — .datasource files in the project
 *   currentTitle  string    — existing chart/timeline title
 *   onApply(jsonString)
 *   onClose()
 */

import { useState, useEffect } from 'react';
import { readFile } from '../../api.js';
import { parseDatasource, datasourceToBarChart, datasourceToTimeline } from '../../utils/datasource.js';

const PREVIEW_ROWS = 4;

export default function DataBindDialog({ fileType, projectId, dsFiles, currentTitle, onApply, onClose }) {
  const [selectedFile, setSelectedFile] = useState(dsFiles[0]?.name ?? '');
  const [ds,           setDs]           = useState(null);
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState(null);

  // Chart mapping
  const [labelCol,  setLabelCol]  = useState('');
  const [valueCol,  setValueCol]  = useState('');
  const [title,     setTitle]     = useState(currentTitle || '');

  // Timeline mapping
  const [dateCol,  setDateCol]  = useState('');
  const [titleCol, setTitleCol] = useState('');
  const [descCol,  setDescCol]  = useState('');

  useEffect(() => {
    if (!selectedFile) return;
    setLoading(true);
    setError(null);
    setDs(null);
    readFile(projectId, selectedFile)
      .then(({ content }) => {
        const parsed = parseDatasource(content);
        if (!parsed) { setError('Not a valid datasource file.'); return; }
        setDs(parsed);
        // Auto-select reasonable defaults
        const cols = parsed.columns;
        if (fileType === 'bar') {
          setLabelCol(cols[0] ?? '');
          const numCol = cols.find((c, i) =>
            i > 0 && parsed.rows.some(r => typeof r[i] === 'number')
          );
          setValueCol(numCol ?? cols[1] ?? '');
        } else {
          const dateCol = cols.find(c => /date|time|year|when/i.test(c)) ?? cols[0] ?? '';
          const titleCol = cols.find(c => /title|name|event|label/i.test(c)) ?? cols[1] ?? '';
          const descCol  = cols.find(c => /desc|detail|note|body/i.test(c)) ?? cols[2] ?? '';
          setDateCol(dateCol);
          setTitleCol(titleCol);
          setDescCol(descCol);
        }
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [selectedFile, projectId, fileType]);

  const handleApply = () => {
    if (!ds) return;
    let result;
    if (fileType === 'bar') {
      result = datasourceToBarChart(ds, { labelCol, valueCol, title });
      if (!result) { setError('Invalid column mapping.'); return; }
      onApply(JSON.stringify(result, null, 2));
    } else {
      result = datasourceToTimeline(ds, { dateCol, titleCol, descCol });
      if (!result) { setError('Invalid column mapping.'); return; }
      onApply(JSON.stringify(result, null, 2));
    }
    onClose();
  };

  const canApply = ds && (
    fileType === 'bar'
      ? labelCol && valueCol
      : dateCol && titleCol
  );

  return (
    <div className="dialog-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="dialog-box ds-bind-dialog">
        <div className="dialog-header">
          <span className="dialog-title">Bind Data Source</span>
          <button className="dialog-close" onClick={onClose}>✕</button>
        </div>

        {/* Source picker */}
        <div className="ds-bind-section">
          <label className="ds-bind-label">Data source</label>
          {dsFiles.length === 0 ? (
            <p className="ds-bind-empty">No data sources in this project. Upload a CSV in the Assets → Data tab.</p>
          ) : (
            <select
              className="ds-bind-select"
              value={selectedFile}
              onChange={e => setSelectedFile(e.target.value)}
            >
              {dsFiles.map(f => (
                <option key={f.name} value={f.name}>{f.name.replace('.datasource', '')}</option>
              ))}
            </select>
          )}
        </div>

        {loading && <div className="ds-bind-loading">Loading…</div>}
        {error   && <div className="ds-bind-error">{error}</div>}

        {ds && (
          <>
            {/* Column preview */}
            <div className="ds-bind-section">
              <label className="ds-bind-label">
                Preview — {ds.rows.length} rows × {ds.columns.length} columns
              </label>
              <div className="ds-preview-wrap">
                <table className="ds-preview-table">
                  <thead>
                    <tr>{ds.columns.map(c => <th key={c}>{c}</th>)}</tr>
                  </thead>
                  <tbody>
                    {ds.rows.slice(0, PREVIEW_ROWS).map((row, i) => (
                      <tr key={i}>
                        {ds.columns.map((_, ci) => <td key={ci}>{String(row[ci] ?? '')}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Column mapping */}
            <div className="ds-bind-section">
              <label className="ds-bind-label">Map columns</label>

              {fileType === 'bar' && (
                <div className="ds-bind-grid">
                  <div className="ds-bind-row">
                    <span className="ds-bind-field-label">Title</span>
                    <input
                      className="ds-bind-input"
                      value={title}
                      onChange={e => setTitle(e.target.value)}
                      placeholder="Chart title"
                    />
                  </div>
                  <div className="ds-bind-row">
                    <span className="ds-bind-field-label">Label (X)</span>
                    <select className="ds-bind-select" value={labelCol} onChange={e => setLabelCol(e.target.value)}>
                      {ds.columns.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="ds-bind-row">
                    <span className="ds-bind-field-label">Value (Y)</span>
                    <select className="ds-bind-select" value={valueCol} onChange={e => setValueCol(e.target.value)}>
                      {ds.columns.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>
              )}

              {fileType === 'timeline' && (
                <div className="ds-bind-grid">
                  <div className="ds-bind-row">
                    <span className="ds-bind-field-label">Date</span>
                    <select className="ds-bind-select" value={dateCol} onChange={e => setDateCol(e.target.value)}>
                      {ds.columns.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="ds-bind-row">
                    <span className="ds-bind-field-label">Title</span>
                    <select className="ds-bind-select" value={titleCol} onChange={e => setTitleCol(e.target.value)}>
                      {ds.columns.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="ds-bind-row">
                    <span className="ds-bind-field-label">Description</span>
                    <select className="ds-bind-select" value={descCol} onChange={e => setDescCol(e.target.value)}>
                      <option value="">— none —</option>
                      {ds.columns.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="dialog-footer">
              <button className="dialog-btn-cancel" onClick={onClose}>Cancel</button>
              <button className="dialog-btn-ok" onClick={handleApply} disabled={!canApply}>
                Apply to editor
              </button>
            </div>
          </>
        )}

        {!ds && !loading && dsFiles.length > 0 && !error && (
          <div className="dialog-footer">
            <button className="dialog-btn-cancel" onClick={onClose}>Cancel</button>
          </div>
        )}
      </div>
    </div>
  );
}
