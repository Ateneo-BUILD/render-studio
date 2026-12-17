/**
 * RichObjectEditor — modal for editing Mermaid / Chart / QR source.
 *
 * • Mermaid / QR: same as before — renders to SVG/dataUrl inline.
 * • Chart: uses ChartPreview (full D3 renderer) in the preview pane,
 *   then html2canvas-captures it on Apply so any chart type works.
 *   Also offers a "Browse .chart files" picker to import existing charts.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Check, FolderOpen } from '../../icons.jsx';
import mermaid from 'mermaid';
import QRCode from 'qrcode';
import ChartPreview from '../Preview/ChartPreview.jsx';

mermaid.initialize({ startOnLoad: false, theme: 'dark' });

const DEFAULT_SOURCES = {
  mermaid: 'graph LR\n  A[Start] --> B[Process] --> C[End]',
  chart: JSON.stringify({
    type: 'bar',
    title: 'Chart',
    data: [
      { label: 'A', value: 40 },
      { label: 'B', value: 60 },
      { label: 'C', value: 30 },
    ],
  }, null, 2),
  qr: 'https://example.com',
};

function svgToDataUrl(svgStr) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
}

// Used only for mermaid / qr
async function renderNonChart(type, source) {
  if (!source?.trim()) return null;
  try {
    if (type === 'mermaid') {
      const id = 'rich-obj-preview-' + Date.now();
      const { svg } = await mermaid.render(id, source);
      return { svg, dataUrl: svgToDataUrl(svg) };
    }
    if (type === 'qr') {
      const dataUrl = await QRCode.toDataURL(source, { width: 400, margin: 2, color: { dark: '#000', light: '#fff' } });
      return { svg: null, dataUrl };
    }
  } catch (e) {
    console.warn('RichObjectEditor preview error:', e);
    return null;
  }
  return null;
}

export default function RichObjectEditor({
  type, source, isInsert, onApply, onClose,
  // chart-specific extras
  chartFiles,   // string[] — names of .chart files in current project
  onLoadFile,   // async (filename) => string — returns file content
}) {
  const [src, setSrc] = useState(source || DEFAULT_SOURCES[type] || '');
  const [preview, setPreview] = useState(null);   // for mermaid / qr
  const [error, setError] = useState(null);
  const [chartReady, setChartReady] = useState(false);  // true after D3 settle delay
  const [capturing, setCapturing] = useState(false);
  const [showBrowse, setShowBrowse] = useState(false);
  const [loadingFile, setLoadingFile] = useState(false);
  const previewRef = useRef(null);

  // ── Mermaid / QR preview (debounced) ──────────────────────────────────────
  useEffect(() => {
    if (type === 'chart') return;
    const timer = setTimeout(async () => {
      setError(null);
      const result = await renderNonChart(type, src);
      if (result) setPreview(result);
      else if (src.trim()) setError('Preview failed — check syntax');
    }, 400);
    return () => clearTimeout(timer);
  }, [type, src]);

  // ── Chart: mark ready after D3 animations settle ───────────────────────────
  useEffect(() => {
    if (type !== 'chart') return;
    setChartReady(false);
    const t = setTimeout(() => setChartReady(true), 900);
    return () => clearTimeout(t);
  }, [type, src]);

  // ── Apply ──────────────────────────────────────────────────────────────────
  const handleApply = useCallback(async () => {
    if (type === 'chart') {
      const el = previewRef.current;
      if (!el) return;
      setCapturing(true);
      try {
        // Try grabbing the SVG from the rendered ChartPreview first (lossless)
        const svgEl = el.querySelector('svg');
        if (svgEl) {
          // Fix any percentage width/height so the captured SVG is self-contained
          const clone = svgEl.cloneNode(true);
          const w = svgEl.getBoundingClientRect().width || 600;
          const h = svgEl.getBoundingClientRect().height || 400;
          if (!clone.getAttribute('width'))  clone.setAttribute('width',  w);
          if (!clone.getAttribute('height')) clone.setAttribute('height', h);
          const dataUrl = svgToDataUrl(clone.outerHTML);
          onApply(src, dataUrl);
        } else {
          // Canvas-based chart (sim types) → html2canvas
          const { default: h2c } = await import('html2canvas');
          const canvas = await h2c(el, {
            scale: 2, backgroundColor: '#ffffff', logging: false,
            allowTaint: true, useCORS: true,
          });
          onApply(src, canvas.toDataURL('image/png'));
        }
      } catch (e) {
        console.error('Chart capture failed:', e);
        setError('Capture failed — try again');
      } finally {
        setCapturing(false);
      }
    } else if (preview?.dataUrl) {
      onApply(src, preview.dataUrl);
    }
  }, [type, src, preview, onApply]);

  // ── Browse .chart files ────────────────────────────────────────────────────
  const handleSelectFile = useCallback(async (filename) => {
    setShowBrowse(false);
    if (!onLoadFile) return;
    setLoadingFile(true);
    try {
      const content = await onLoadFile(filename);
      setSrc(typeof content === 'string' ? content : JSON.stringify(content, null, 2));
    } catch (e) {
      setError(`Could not load ${filename}`);
    } finally {
      setLoadingFile(false);
    }
  }, [onLoadFile]);

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Escape') onClose();
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !capturing) handleApply();
  }, [onClose, handleApply, capturing]);

  const label = type === 'mermaid' ? 'Mermaid Diagram'
    : type === 'chart' ? 'Chart (JSON)'
    : type === 'qr' ? 'QR Code'
    : 'Object';

  const canApply = type === 'chart'
    ? chartReady && !capturing
    : !!preview?.dataUrl;

  return createPortal(
    <div className="rich-object-modal" onKeyDown={handleKeyDown} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="rich-object-editor">
        <div className="rich-object-header">
          <span className="rich-object-title">{isInsert ? 'Insert' : 'Edit'} {label}</span>
          <button className="rich-object-close" onClick={onClose}><X size={16} /></button>
        </div>

        <div className="rich-object-body">
          <div className="rich-object-source">
            {/* Browse existing .chart files */}
            {type === 'chart' && chartFiles?.length > 0 && (
              <div className="rich-object-browse-wrap">
                <button
                  className="rich-object-browse-btn"
                  onClick={() => setShowBrowse(b => !b)}
                  disabled={loadingFile}
                >
                  <FolderOpen size={12} />
                  {loadingFile ? 'Loading…' : 'Browse .chart files'}
                </button>
                {showBrowse && (
                  <div className="rich-object-file-list">
                    {chartFiles.map(name => (
                      <button
                        key={name}
                        className="rich-object-file-item"
                        onClick={() => handleSelectFile(name)}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <textarea
              className="rich-object-textarea"
              value={src}
              onChange={(e) => setSrc(e.target.value)}
              placeholder={`Enter ${type} source…`}
              spellCheck={false}
              autoFocus={type !== 'chart' || !chartFiles?.length}
            />
          </div>

          <div className="rich-object-preview" ref={previewRef}>
            {error && <div className="rich-object-error">{error}</div>}

            {type === 'chart' ? (
              /* Full ChartPreview — supports all 20+ chart types */
              <div style={{ width: '100%', overflow: 'auto' }}>
                <ChartPreview content={src} />
              </div>
            ) : preview?.svg ? (
              <div dangerouslySetInnerHTML={{ __html: preview.svg }} />
            ) : preview?.dataUrl ? (
              <img src={preview.dataUrl} alt="Preview" style={{ maxWidth: '100%', maxHeight: '100%' }} />
            ) : (
              <div style={{ color: 'var(--color-dim)', fontSize: 12 }}>Preview will appear here</div>
            )}
          </div>
        </div>

        <div className="rich-object-footer">
          <button className="slides-insert-btn" onClick={onClose}>Cancel</button>
          <button
            className="slides-insert-btn present"
            onClick={handleApply}
            disabled={!canApply}
          >
            <Check size={13} />
            {capturing ? 'Capturing…' : isInsert ? 'Insert' : 'Apply'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
