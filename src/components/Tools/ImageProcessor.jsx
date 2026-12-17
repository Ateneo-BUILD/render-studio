/**
 * ImageProcessor — batch resize tool.
 *
 * Drag-and-drop images → choose preset → Process → download ZIP.
 *
 * Server endpoints:
 *   POST /api/tools/probe  → [{ name, width, height, format, size }]
 *   POST /api/tools/resize → ZIP blob
 */

import { useState, useRef, useCallback } from 'react';
import { ImageDown, Upload, X, Loader, Download, CheckCircle, AlertCircle } from '../../icons.jsx';

// ── Constants ────────────────────────────────────────────────────────────────

const PRESETS = [
  { id: 'web',   label: 'Web (1920 × 1920)',   desc: 'Fits inside 1920×1920, keeps aspect ratio' },
  { id: 'thumb', label: 'Thumb (400 × 400)',    desc: 'Square crop, 400×400 cover' },
  { id: 'og',    label: 'OG / Social (1200 × 630)', desc: 'Cover-crops to 1200×630' },
  { id: 'custom', label: 'Custom…',             desc: 'Enter your own dimensions' },
];

const FORMATS = ['jpeg', 'webp', 'png'];

function fmt(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ── File row ─────────────────────────────────────────────────────────────────

function FileRow({ f, onRemove }) {
  return (
    <div className="ip-file-row">
      <div className="ip-file-thumb">
        {f.url ? (
          <img src={f.url} alt={f.file.name} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 3 }} />
        ) : (
          <div style={{ width: '100%', height: '100%', background: 'var(--bg-3)', borderRadius: 3 }} />
        )}
      </div>
      <div className="ip-file-info">
        <span className="ip-file-name">{f.file.name}</span>
        <span className="ip-file-meta">
          {f.width ? `${f.width}×${f.height}` : '…'}
          {' · '}
          {f.meta?.format?.toUpperCase() ?? ''}
          {' · '}
          {fmt(f.file.size)}
        </span>
      </div>
      <button className="ip-file-remove" onClick={() => onRemove(f.id)} title="Remove">
        <X size={12} />
      </button>
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────────────────

export default function ImageProcessor() {
  const [files,       setFiles]       = useState([]);   // { id, file, url, width, height, meta }
  const [preset,      setPreset]      = useState('web');
  const [format,      setFormat]      = useState('jpeg');
  const [quality,     setQuality]     = useState(82);
  const [customW,     setCustomW]     = useState(800);
  const [customH,     setCustomH]     = useState(600);
  const [customFit,   setCustomFit]   = useState('inside'); // inside | cover | fill
  const [probing,     setProbing]     = useState(false);
  const [processing,  setProcessing]  = useState(false);
  const [downloadUrl, setDownloadUrl] = useState(null);
  const [error,       setError]       = useState(null);
  const [dragging,    setDragging]    = useState(false);

  const inputRef    = useRef(null);
  const nextId      = useRef(0);

  // ── File ingestion ──────────────────────────────────────────────────────

  const addFiles = useCallback(async (newFileList) => {
    const images = [...newFileList].filter(f => f.type.startsWith('image/'));
    if (!images.length) return;

    const entries = images.map(file => ({
      id: nextId.current++,
      file,
      url: URL.createObjectURL(file),
      width: null, height: null, meta: null,
    }));

    setFiles(prev => [...prev, ...entries]);
    setDownloadUrl(null);
    setError(null);

    // Probe dimensions via API
    setProbing(true);
    try {
      const fd = new FormData();
      images.forEach(f => fd.append('images', f));
      const res = await fetch('/api/tools/probe', { method: 'POST', body: fd });
      if (!res.ok) throw new Error(await res.text());
      const metas = await res.json(); // [{ name, width, height, format, size }]

      setFiles(prev => prev.map(entry => {
        const m = metas.find(x => x.name === entry.file.name);
        if (!m) return entry;
        return { ...entry, width: m.width, height: m.height, meta: m };
      }));
    } catch (e) {
      console.warn('probe error:', e);
    } finally {
      setProbing(false);
    }
  }, []);

  const removeFile = useCallback((id) => {
    setFiles(prev => {
      const f = prev.find(x => x.id === id);
      if (f?.url) URL.revokeObjectURL(f.url);
      return prev.filter(x => x.id !== id);
    });
    setDownloadUrl(null);
  }, []);

  const clearAll = useCallback(() => {
    files.forEach(f => f.url && URL.revokeObjectURL(f.url));
    setFiles([]);
    setDownloadUrl(null);
    setError(null);
  }, [files]);

  // ── Drag & drop ─────────────────────────────────────────────────────────

  const onDragOver  = (e) => { e.preventDefault(); setDragging(true); };
  const onDragLeave = ()  => setDragging(false);
  const onDrop      = (e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); };
  const onPick      = (e) => addFiles(e.target.files);

  // ── Process ─────────────────────────────────────────────────────────────

  const handleProcess = async () => {
    if (!files.length || processing) return;
    setProcessing(true);
    setDownloadUrl(null);
    setError(null);

    try {
      const fd = new FormData();
      files.forEach(f => fd.append('images', f.file));
      fd.append('preset', preset);
      fd.append('format', format);
      fd.append('quality', quality);
      if (preset === 'custom') {
        fd.append('width',  customW);
        fd.append('height', customH);
        fd.append('fit',    customFit);
      }

      const res = await fetch('/api/tools/resize', { method: 'POST', body: fd });
      if (!res.ok) throw new Error(await res.text());

      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      setDownloadUrl(url);
    } catch (e) {
      setError(e.message || 'Processing failed');
    } finally {
      setProcessing(false);
    }
  };

  // ── Render ───────────────────────────────────────────────────────────────

  const selectedPreset = PRESETS.find(p => p.id === preset);

  return (
    <div className="ip-wrap">
      {/* Header */}
      <div className="ip-header">
        <ImageDown size={18} strokeWidth={1.5} />
        <h2 className="ip-title">Image Processor</h2>
        <span className="ip-subtitle">Batch resize images for web, social, or custom dimensions</span>
      </div>

      <div className="ip-body">
        {/* ── Left: Drop zone + file list ─────────────────────────────── */}
        <div className="ip-left">
          {/* Drop zone */}
          <div
            className={`ip-dropzone${dragging ? ' dragging' : ''}${files.length ? ' has-files' : ''}`}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            onClick={() => !files.length && inputRef.current?.click()}
          >
            {files.length === 0 ? (
              <>
                <Upload size={28} strokeWidth={1.3} style={{ color: 'var(--color-dim)' }} />
                <p className="ip-drop-text">Drop images here</p>
                <p className="ip-drop-sub">or click to browse · JPG, PNG, WebP, HEIC, TIFF</p>
              </>
            ) : (
              <div className="ip-file-list">
                {files.map(f => (
                  <FileRow key={f.id} f={f} onRemove={removeFile} />
                ))}
              </div>
            )}
          </div>

          {/* Add more / clear buttons */}
          {files.length > 0 && (
            <div className="ip-file-actions">
              <button className="ip-btn" onClick={() => inputRef.current?.click()}>
                <Upload size={12} /> Add more
              </button>
              <button className="ip-btn" onClick={clearAll}>
                <X size={12} /> Clear all
              </button>
              {probing && (
                <span style={{ fontSize: 11, color: 'var(--color-dim)', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Loader size={11} className="ip-spin" /> Probing…
                </span>
              )}
            </div>
          )}

          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/*"
            style={{ display: 'none' }}
            onChange={onPick}
          />
        </div>

        {/* ── Right: Options + actions ─────────────────────────────────── */}
        <div className="ip-right">
          {/* Preset */}
          <div className="ip-section">
            <label className="ip-label">Output preset</label>
            <div className="ip-preset-grid">
              {PRESETS.map(p => (
                <button
                  key={p.id}
                  className={`ip-preset-btn${preset === p.id ? ' active' : ''}`}
                  onClick={() => setPreset(p.id)}
                >
                  <span className="ip-preset-label">{p.label}</span>
                  <span className="ip-preset-desc">{p.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Custom dimensions */}
          {preset === 'custom' && (
            <div className="ip-section">
              <label className="ip-label">Dimensions</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="number" min={1} max={8000}
                  className="ip-number-input"
                  value={customW}
                  onChange={e => setCustomW(+e.target.value)}
                  placeholder="Width"
                />
                <span style={{ color: 'var(--color-dim)', fontSize: 12 }}>×</span>
                <input
                  type="number" min={1} max={8000}
                  className="ip-number-input"
                  value={customH}
                  onChange={e => setCustomH(+e.target.value)}
                  placeholder="Height"
                />
                <select className="ip-select" value={customFit} onChange={e => setCustomFit(e.target.value)}>
                  <option value="inside">inside (letterbox)</option>
                  <option value="cover">cover (crop)</option>
                  <option value="fill">fill (stretch)</option>
                </select>
              </div>
            </div>
          )}

          {/* Format + quality */}
          <div className="ip-section">
            <label className="ip-label">Output format</label>
            <div style={{ display: 'flex', gap: 6 }}>
              {FORMATS.map(f => (
                <button
                  key={f}
                  className={`ip-format-btn${format === f ? ' active' : ''}`}
                  onClick={() => setFormat(f)}
                >
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {format !== 'png' && (
            <div className="ip-section">
              <label className="ip-label">Quality — <strong>{quality}</strong></label>
              <input
                type="range" min={10} max={100}
                className="ip-range"
                value={quality}
                onChange={e => setQuality(+e.target.value)}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--color-dim)', marginTop: 2 }}>
                <span>Smaller file</span>
                <span>Best quality</span>
              </div>
            </div>
          )}

          {/* Process button */}
          <div className="ip-section" style={{ marginTop: 8 }}>
            <button
              className="ip-process-btn"
              disabled={!files.length || processing}
              onClick={handleProcess}
            >
              {processing ? (
                <><Loader size={14} className="ip-spin" /> Processing {files.length} image{files.length !== 1 ? 's' : ''}…</>
              ) : (
                <><ImageDown size={14} /> Process {files.length || ''} image{files.length !== 1 ? 's' : ''}</>
              )}
            </button>
          </div>

          {/* Error */}
          {error && (
            <div className="ip-status error">
              <AlertCircle size={13} /> {error}
            </div>
          )}

          {/* Download */}
          {downloadUrl && (
            <div className="ip-status success">
              <CheckCircle size={13} /> Done! {files.length} image{files.length !== 1 ? 's' : ''} processed.
              <a
                href={downloadUrl}
                download={`processed-images.zip`}
                className="ip-download-link"
              >
                <Download size={12} /> Download ZIP
              </a>
            </div>
          )}

          {/* Info */}
          <div className="ip-info-box">
            <strong>About this tool</strong>
            <ul>
              <li><strong>Web</strong> — fits inside 1920×1920, shrinks only, keeps aspect ratio. Good for blog/email images.</li>
              <li><strong>Thumb</strong> — 400×400 square crop from center. Good for profile pics, grid layouts.</li>
              <li><strong>OG / Social</strong> — 1200×630 crop. LinkedIn, Facebook, Open Graph previews.</li>
              <li><strong>Custom</strong> — your own size and fit mode.</li>
            </ul>
            <p>JPEG/WebP use mozjpeg for smaller file sizes. EXIF orientation is auto-corrected and stripped.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
