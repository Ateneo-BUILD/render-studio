/**
 * RichObjectEditor — modal for editing Mermaid / Chart / QR source.
 *
 * Renders a live preview alongside a textarea editor.
 * On Apply, re-renders the SVG and returns it to the parent.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Check } from 'lucide-react';
import mermaid from 'mermaid';
import QRCode from 'qrcode';

// Initialize mermaid for rendering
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

async function renderPreview(type, source) {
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
    if (type === 'chart') {
      // Simple SVG bar chart generation
      const spec = JSON.parse(source);
      const data = spec.data || [];
      const maxVal = Math.max(...data.map(d => d.value), 1);
      const barW = 50;
      const gap = 10;
      const chartH = 200;
      const chartW = data.length * (barW + gap) + gap;
      let bars = '';
      data.forEach((d, i) => {
        const h = (d.value / maxVal) * (chartH - 30);
        const x = gap + i * (barW + gap);
        const y = chartH - h - 20;
        bars += `<rect x="${x}" y="${y}" width="${barW}" height="${h}" fill="#2563eb" rx="3"/>`;
        bars += `<text x="${x + barW / 2}" y="${chartH - 4}" text-anchor="middle" fill="#e2e8f0" font-size="10">${d.label}</text>`;
        bars += `<text x="${x + barW / 2}" y="${y - 4}" text-anchor="middle" fill="#94a3b8" font-size="9">${d.value}</text>`;
      });
      if (spec.title) {
        bars += `<text x="${chartW / 2}" y="14" text-anchor="middle" fill="#e2e8f0" font-size="13" font-weight="bold">${spec.title}</text>`;
      }
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${chartW}" height="${chartH}" viewBox="0 0 ${chartW} ${chartH}" style="background:#1e293b;border-radius:6px">${bars}</svg>`;
      return { svg, dataUrl: svgToDataUrl(svg) };
    }
  } catch (e) {
    console.warn('RichObjectEditor preview error:', e);
    return null;
  }
  return null;
}

export default function RichObjectEditor({ type, source, isInsert, onApply, onClose }) {
  const [src, setSrc] = useState(source || DEFAULT_SOURCES[type] || '');
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const previewRef = useRef(null);

  // Render preview on source change (debounced)
  useEffect(() => {
    const timer = setTimeout(async () => {
      setError(null);
      const result = await renderPreview(type, src);
      if (result) {
        setPreview(result);
      } else if (src.trim()) {
        setError('Preview failed — check syntax');
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [type, src]);

  const handleApply = useCallback(() => {
    if (preview?.dataUrl) {
      onApply(src, preview.dataUrl);
    }
  }, [src, preview, onApply]);

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Escape') onClose();
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleApply();
  }, [onClose, handleApply]);

  const label = type === 'mermaid' ? 'Mermaid Diagram'
    : type === 'chart' ? 'Chart (JSON)'
    : type === 'qr' ? 'QR Code'
    : 'Object';

  return createPortal(
    <div className="rich-object-modal" onKeyDown={handleKeyDown} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="rich-object-editor">
        <div className="rich-object-header">
          <span className="rich-object-title">{isInsert ? 'Insert' : 'Edit'} {label}</span>
          <button className="rich-object-close" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="rich-object-body">
          <div className="rich-object-source">
            <textarea
              className="rich-object-textarea"
              value={src}
              onChange={(e) => setSrc(e.target.value)}
              placeholder={`Enter ${type} source...`}
              spellCheck={false}
              autoFocus
            />
          </div>
          <div className="rich-object-preview" ref={previewRef}>
            {error && <div className="rich-object-error">{error}</div>}
            {preview?.svg ? (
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
          <button className="slides-insert-btn present" onClick={handleApply} disabled={!preview?.dataUrl}>
            <Check size={13} /> {isInsert ? 'Insert' : 'Apply'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
