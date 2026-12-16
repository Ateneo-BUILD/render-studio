/**
 * ExportMenu — dropdown button in the PreviewPanel header.
 *
 * Props:
 *   ext      {string}  file extension, e.g. "md", "mermaid", "chart" …
 *   content  {string}  raw file content (source text / JSON)
 *   filename {string}  original filename, used for the download name
 *   projectId {string} project id, used for notebook image cells
 */

import { useState, useRef, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  downloadBlob, downloadText,
  getPreviewSvg, svgToString, svgToPngBlob, preparePostSvg,
  domToPngBlob, printHtml,
  markdownToHtmlDoc,
} from '../../utils/export.js';
import { buildRevealHtml } from '../../utils/revealHtml.js';
import { readFile } from '../../api.js';
import { getLatestGeneratedImage, parseImageAsset } from '../../utils/imageAssets.js';

// ── Format catalogue ──────────────────────────────────────────────────────────
// Each entry: [formatKey, label]
const FORMATS = {
  md:        [['pdf','PDF'],['html','HTML'],['source','Source (.md)']],
  mermaid:   [['svg','SVG'],['png','PNG'],['pdf','PDF'],['source','Source (.mermaid)']],
  chart:     [['svg','SVG'],['png','PNG'],['pdf','PDF'],['source','Source (.chart)']],
  timeline:  [['png','PNG'],['pdf','PDF'],['source','Source (.timeline)']],
  qr:        [['png','PNG'],['svg','SVG'],['source','Source (.qr)']],
  reveal:    [['html','HTML'],['pdf','PDF'],['source','Source (.reveal)']],
  excalidraw:[['source','Source (.excalidraw)']],        // editor has its own export UI
  drawio:    [['source','Source (.drawio)']],
  manim:        [['gif','GIF'],['source','Source (.py)']],
  notebook:     [['pdf','PDF'],['source','Source (.notebook)']],
  rslides:      [['pdf','PDF'],['pptx','PowerPoint'],['png','PNG (current slide)'],['source','Source (.rslides)']],
  mapvideo:     [['gif','GIF'],['source','Source (.mapvideo)']],
  infographic:  [['png','PNG'],['source','Source (.infographic)']],
};

// ── Print CSS for SVG-based types ─────────────────────────────────────────────
function svgPrintDoc(svgString, title) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <title>${title}</title>
  <style>
    @page { margin: 1cm; }
    body   { margin: 0; display: flex; align-items: center;
             justify-content: center; min-height: 100vh; }
    svg    { max-width: 100%; height: auto; }
  </style>
</head>
<body>${svgString}</body>
</html>`;
}

// ── Notebook → print-ready HTML ───────────────────────────────────────────────
function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Build a print-ready HTML document from a notebook JSON string.
 *
 * - md cells: uses cached HTML when available, otherwise re-renders via marked + DOMPurify
 * - mermaid: always re-renders with theme:'default' (light) — cached dark-theme SVGs
 *   look broken on a white PDF page, so we ignore the cached version here
 * - chart: parses JSON and renders a styled data table
 * - timeline: rendered as an HTML table
 * - qr: renders an inline SVG QR code via the qrcode library
 * - code: formatted code block
 */
async function notebookImagePrintSrc(source, projectId) {
  const raw = String(source || '').trim();
  if (!raw) return { src: '', caption: '', error: 'Empty image cell' };

  const markdownMatch = raw.match(/^!\[(.*?)\]\((.+?)\)$/);
  const value = markdownMatch ? markdownMatch[2].trim() : raw;
  const alt = markdownMatch ? markdownMatch[1].trim() : '';

  if (/^(https?:)?\/\//i.test(value) || /^data:/i.test(value) || /^blob:/i.test(value) || value.startsWith('/')) {
    return { src: value, caption: alt, error: '' };
  }
  if (!projectId) return { src: '', caption: '', error: raw };

  if (value.endsWith('.image')) {
    try {
      const { content } = await readFile(projectId, value);
      const asset = parseImageAsset(content, value);
      const latest = getLatestGeneratedImage(asset);
      if (!latest?.name) {
        return { src: '', caption: '', error: `Image asset "${value}" has no generated outputs yet.` };
      }
      return {
        src: `/api/projects/${projectId}/files/${encodeURIComponent(latest.name)}/raw`,
        caption: alt || latest.name,
        error: '',
      };
    } catch {
      return { src: '', caption: '', error: `Could not load image asset "${value}".` };
    }
  }

  return {
    src: `/api/projects/${projectId}/files/${encodeURIComponent(value)}/raw`,
    caption: alt || value,
    error: '',
  };
}

async function notebookToPrintHtml(jsonContent, title, projectId) {
  let nb;
  try { nb = JSON.parse(jsonContent); } catch { nb = { version: 1, cells: [] }; }
  const cells = nb.cells || [];

  // Build each cell's HTML — async so we can import marked / mermaid / qrcode as needed
  const cellHtmlParts = await Promise.all(cells.map(async (cell) => {
    let bodyHtml = '';
    const src    = cell.source?.trim() || '';
    const cached = cell.output ?? null;

    switch (cell.type) {
      case 'md': {
        if (cached) {
          // Cached render — use directly, already sanitized when captured
          bodyHtml = `<div class="notebook-md-output">${cached}</div>`;
        } else if (src) {
          const [{ marked }, { default: DOMPurify }] = await Promise.all([
            import('marked'),
            import('dompurify'),
          ]);
          bodyHtml = `<div class="notebook-md-output">${DOMPurify.sanitize(marked.parse(src))}</div>`;
        } else {
          bodyHtml = '<p><em>Empty cell</em></p>';
        }
        break;
      }

      case 'mermaid': {
        // Always re-render with light theme — cached SVGs use dark theme and look
        // broken on a white PDF background (dark boxes, near-invisible light text).
        if (src) {
          try {
            const mermaid = (await import('mermaid')).default;
            mermaid.initialize({ startOnLoad: false, theme: 'default' });
            const { svg } = await mermaid.render(`print-mm-${cell.id}`, src);
            bodyHtml = `<div class="mermaid-svg">${svg}</div>`;
          } catch (e) {
            bodyHtml = `<pre class="code-block">${escHtml(src)}</pre>
              <p class="render-error">⚠ Diagram render error: ${escHtml(e.message)}</p>`;
          }
        } else {
          bodyHtml = '<p><em>Empty cell</em></p>';
        }
        break;
      }

      case 'chart': {
        // Render an inline SVG horizontal bar chart
        if (src) {
          try {
            const chartData = JSON.parse(src);
            const items = chartData.data ?? [];
            if (items.length) {
              const maxVal = Math.max(...items.map(it => Number(it.value) || 0)) || 1;
              const barH    = 28;
              const gap     = 12;
              const labelW  = 120;
              const barAreaW = 340;
              const svgW    = labelW + barAreaW + 60;
              const titleH  = chartData.title ? 36 : 8;
              const svgH    = titleH + items.length * (barH + gap) + 8;
              const COLORS  = ['#f97316','#ef4444','#22c55e','#4f8ef7','#a855f7','#06b6d4','#eab308'];

              let bars = '';
              items.forEach((it, i) => {
                const val  = Number(it.value) || 0;
                const barW = (val / maxVal) * barAreaW;
                const y    = titleH + i * (barH + gap);
                const col  = COLORS[i % COLORS.length];
                bars += `
    <text x="${labelW - 8}" y="${y + barH / 2 + 5}" text-anchor="end"
          font-family="system-ui,sans-serif" font-size="12" fill="#374151">${escHtml(String(it.label ?? ''))}</text>
    <rect x="${labelW}" y="${y}" width="${barW.toFixed(1)}" height="${barH}" fill="${col}" rx="3" opacity="0.85"/>
    <text x="${(labelW + barW + 8).toFixed(1)}" y="${y + barH / 2 + 5}"
          font-family="system-ui,sans-serif" font-size="12" fill="#374151">${escHtml(String(val))}</text>`;
              });

              const titleEl = chartData.title
                ? `<text x="${(svgW / 2).toFixed(1)}" y="22" text-anchor="middle"
         font-family="system-ui,sans-serif" font-size="14" font-weight="600" fill="#111827">${escHtml(chartData.title)}</text>`
                : '';

              bodyHtml = `<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">${titleEl}${bars}
</svg>`;
            } else {
              bodyHtml = `<pre class="code-block">${escHtml(src)}</pre>`;
            }
          } catch {
            bodyHtml = `<pre class="code-block">${escHtml(src)}</pre>`;
          }
        } else {
          bodyHtml = '<p><em>Empty cell</em></p>';
        }
        break;
      }

      case 'timeline': {
        if (src) {
          try {
            const items = JSON.parse(src);
            const rows = items.map(it =>
              `<tr><td>${escHtml(it.date)}</td><td><strong>${escHtml(it.title)}</strong>${
                it.description ? `<br/><span>${escHtml(it.description)}</span>` : ''
              }</td></tr>`
            ).join('');
            bodyHtml = `<table class="tl-table"><thead><tr><th>Date</th><th>Event</th></tr></thead><tbody>${rows}</tbody></table>`;
          } catch {
            bodyHtml = `<pre class="code-block">${escHtml(src)}</pre>`;
          }
        } else {
          bodyHtml = '<p><em>Empty cell</em></p>';
        }
        break;
      }

      case 'qr': {
        if (src) {
          try {
            const qrSvg = await QRCode.toString(src, { type: 'svg', margin: 2, width: 180 });
            bodyHtml = `<div class="qr-wrap">${qrSvg}</div>
<p class="qr-text">${escHtml(src)}</p>`;
          } catch {
            bodyHtml = `<p class="qr-text">📎 ${escHtml(src)}</p>`;
          }
        } else {
          bodyHtml = '<p><em>Empty cell</em></p>';
        }
        break;
      }

      case 'image': {
        const imageSource = cached || src;
        if (imageSource) {
          const imageRef = await notebookImagePrintSrc(imageSource, projectId);
          bodyHtml = imageRef.src
            ? `<figure class="img-wrap">
<img src="${escHtml(imageRef.src)}" alt="${escHtml(imageRef.caption || src)}" class="notebook-image"/>
${imageRef.caption ? `<figcaption class="img-caption">${escHtml(imageRef.caption)}</figcaption>` : ''}
</figure>`
            : `<p class="render-error">⚠ ${escHtml(imageRef.error || 'Invalid image reference')}</p>`;
        } else {
          bodyHtml = '<p><em>Empty cell</em></p>';
        }
        break;
      }

      case 'code':
      default: {
        bodyHtml = src
          ? `<pre class="code-block">${escHtml(src)}</pre>`
          : '<p><em>Empty cell</em></p>';
        break;
      }
    }

    const execBadge = cell.executionCount != null
      ? `<span class="exec-count">[${cell.executionCount}]</span>`
      : '';

    return `<div class="cell cell-${escHtml(cell.type)}">
  <div class="cell-header">
    <span class="cell-badge">${escHtml(cell.type)}</span>${execBadge}
  </div>
  ${bodyHtml}
</div>`;
  }));

  // No CDN needed — mermaid is now rendered locally with light theme
  const mermaidBlock = '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <title>${escHtml(title)}</title>
  ${mermaidBlock}
  <style>
    @page { margin: 2cm; }
    body { font-family: system-ui, -apple-system, sans-serif; font-size: 13px;
           color: #1a1a1a; max-width: 860px; margin: 0 auto; padding: 0; }
    h1 { font-size: 22px; margin: 0 0 28px; border-bottom: 2px solid #e5e7eb; padding-bottom: 10px; }
    .cell { margin-bottom: 24px; break-inside: avoid; }
    .cell-header { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
    .cell-badge { font-size: 10px; font-weight: 700; color: #fff; padding: 2px 8px;
                  border-radius: 4px; letter-spacing: 0.04em; text-transform: uppercase; }
    .exec-count { font-family: monospace; font-size: 10px; color: #9ca3af; }
    .cell-md       .cell-badge { background: #22c55e; }
    .cell-mermaid  .cell-badge { background: #3b82f6; }
    .cell-chart    .cell-badge { background: #f59e0b; }
    .cell-timeline .cell-badge { background: #8b5cf6; }
    .cell-qr       .cell-badge { background: #ec4899; }
    .cell-image    .cell-badge { background: #14b8a6; }
    .cell-code     .cell-badge { background: #6366f1; }
    pre.code-block { background: #f8f9fa; border: 1px solid #e5e7eb; border-radius: 6px;
                     padding: 10px 14px; white-space: pre-wrap; word-break: break-word;
                     font-size: 12px; margin: 0; }
    .mermaid { text-align: center; }
    .mermaid-svg { text-align: center; }
    .mermaid-svg svg { max-width: 100%; height: auto; }
    .tl-table { width: 100%; border-collapse: collapse; font-size: 12px; }
    .tl-table th, .tl-table td { border: 1px solid #e5e7eb; padding: 6px 10px; text-align: left; }
    .tl-table th { background: #f3f4f6; font-weight: 600; }
    .qr-wrap { text-align: center; margin-bottom: 6px; }
    .qr-wrap svg { width: 180px; height: 180px; }
    .qr-text { text-align: center; font-size: 11px; color: #6b7280;
               word-break: break-all; margin: 0; }
    .img-wrap { text-align: center; margin: 0; }
    .notebook-image { max-width: 100%; max-height: 420px; object-fit: contain; border-radius: 10px; }
    .img-caption { margin-top: 6px; font-size: 11px; color: #6b7280; word-break: break-word; }
    .chart-meta { font-size: 11px; color: #9ca3af; text-transform: uppercase;
                  letter-spacing: 0.05em; margin: 0 0 6px; }
    .chart-table .val-col { text-align: right; font-variant-numeric: tabular-nums; }
    .render-error { font-size: 11px; color: #dc2626; margin: 4px 0 0; }
    /* Markdown output styles */
    .notebook-md-output h1, .notebook-md-output h2, .notebook-md-output h3 { margin-top: 0.6em; }
    .notebook-md-output p { margin: 0 0 0.5em; }
    .notebook-md-output pre { background: #f5f5f5; padding: 0.75em 1em; border-radius: 4px; overflow-x: auto; }
    .notebook-md-output code { font-size: 0.85em; }
    .notebook-md-output blockquote { border-left: 3px solid #d1d5db; margin: 0; padding-left: 0.75em; color: #6b7280; }
    .notebook-md-output table { border-collapse: collapse; width: 100%; }
    .notebook-md-output th, .notebook-md-output td { border: 1px solid #e5e7eb; padding: 4px 8px; }
    img, svg { max-width: 100%; }
    .nb-render-error { color: #dc2626; font-size: 11px; }
  </style>
</head>
<body>
  <h1>${escHtml(title)}</h1>
  ${cellHtmlParts.join('\n  ')}
</body>
</html>`;
}

// ── Slides (.rslides) export helpers ──────────────────────────────────────────

const SLIDE_W = 1920;
const SLIDE_H = 1080;

/** Render a single slide to a PNG data URL using an offscreen StaticCanvas. */
async function renderSlideToDataUrl(slide) {
  const fabric = await import('fabric');
  const canvasEl = document.createElement('canvas');
  canvasEl.width = SLIDE_W;
  canvasEl.height = SLIDE_H;
  const c = new fabric.StaticCanvas(canvasEl, { width: SLIDE_W, height: SLIDE_H });
  c.backgroundColor = slide.background || '#ffffff';
  if (slide.fabricJSON?.objects?.length > 0) {
    await c.loadFromJSON(slide.fabricJSON);
    c.backgroundColor = slide.background || '#ffffff';
  }
  c.renderAll();
  const dataUrl = c.toDataURL({ format: 'png', multiplier: 1 });
  c.dispose();
  return dataUrl;
}

/** Build a print-ready HTML doc with one slide per page (landscape). */
async function slidesToPrintHtml(jsonContent, title) {
  let doc;
  try { doc = JSON.parse(jsonContent); } catch { return null; }
  const slides = doc?.slides || [];
  if (!slides.length) return null;
  const images = await Promise.all(slides.map(s => renderSlideToDataUrl(s)));
  const pages = images.map((img, i) =>
    `<div class="slide-page"><img src="${img}" alt="Slide ${i + 1}" /></div>`
  ).join('\n');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <title>${escHtml(title)}</title>
  <style>
    @page { size: landscape; margin: 0; }
    body { margin: 0; padding: 0; }
    .slide-page {
      page-break-after: always;
      width: 100vw; height: 100vh;
      display: flex; align-items: center; justify-content: center;
      background: #000;
    }
    .slide-page:last-child { page-break-after: auto; }
    .slide-page img { max-width: 100%; max-height: 100%; object-fit: contain; }
  </style>
</head>
<body>${pages}</body>
</html>`;
}

/** Generate a .pptx file from slides JSON and trigger download. */
async function slidesToPptx(jsonContent, filename) {
  let doc;
  try { doc = JSON.parse(jsonContent); } catch { return; }
  const slides = doc?.slides || [];
  if (!slides.length) return;

  const PptxGenJS = (await import('pptxgenjs')).default;
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'CUSTOM_16x9', width: 10, height: 5.625 });
  pptx.layout = 'CUSTOM_16x9';

  for (const slide of slides) {
    const dataUrl = await renderSlideToDataUrl(slide);
    const pptxSlide = pptx.addSlide();
    pptxSlide.background = { color: (slide.background || '#ffffff').replace('#', '') };
    pptxSlide.addImage({ data: dataUrl, x: 0, y: 0, w: 10, h: 5.625 });
  }

  const blob = await pptx.write({ outputType: 'blob' });
  downloadBlob(blob, filename);
}

// ── Main component ────────────────────────────────────────────────────────────
export default function ExportMenu({ ext, content, filename, projectId }) {
  const [open,  setOpen]  = useState(false);
  const [busy,  setBusy]  = useState(null); // null | format key
  const menuRef = useRef(null);

  const formats = FORMATS[ext] ?? [['source', 'Source']];
  const baseName = filename?.replace(/\.[^.]+$/, '') || 'export';

  // Close on outside click
  useEffect(() => {
    const h = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const doExport = async (fmt) => {
    setOpen(false);
    setBusy(fmt);
    try {
      switch (fmt) {

        // ── Source ────────────────────────────────────────────────────────────
        case 'source': {
          const py = ext === 'manim' ? 'py' : ext;
          downloadText(content, `${baseName}.${py}`);
          break;
        }

        // ── SVG ───────────────────────────────────────────────────────────────
        case 'svg': {
          if (ext === 'qr') {
            const svgStr = await QRCode.toString(content || ' ', { type: 'svg', margin: 1 });
            downloadText(svgStr, `${baseName}.svg`, 'image/svg+xml');
          } else {
            const svgEl = getPreviewSvg();
            if (svgEl?.dataset?.exportWidth) downloadText(svgToString((await preparePostSvg(svgEl)).clone), `${baseName}.svg`, 'image/svg+xml');
            else if (svgEl) downloadText(svgToString(svgEl), `${baseName}.svg`, 'image/svg+xml');
            else alert('SVG element not found — make sure the preview has rendered.');
          }
          break;
        }

        // ── PNG ───────────────────────────────────────────────────────────────
        case 'png': {
          if (ext === 'qr') {
            const canvas = document.querySelector('.preview-body canvas.qr-canvas');
            if (canvas) {
              canvas.toBlob(blob => downloadBlob(blob, `${baseName}.png`), 'image/png');
            }
          } else if (ext === 'timeline') {
            const el = document.querySelector('.preview-body .timeline-preview');
            if (el) {
              const blob = await domToPngBlob(el);
              downloadBlob(blob, `${baseName}.png`);
            } else {
              alert('Timeline not rendered yet.');
            }
          } else if (ext === 'md') {
            const el = document.querySelector('.preview-body .md-preview');
            if (el) {
              const blob = await domToPngBlob(el);
              downloadBlob(blob, `${baseName}.png`);
            }
          } else if (ext === 'rslides') {
            // Render current slide (first) to PNG via offscreen StaticCanvas
            try {
              const doc = JSON.parse(content);
              const slide = doc?.slides?.[0];
              if (slide) {
                const dataUrl = await renderSlideToDataUrl(slide);
                const res = await fetch(dataUrl);
                const blob = await res.blob();
                downloadBlob(blob, `${baseName}.png`);
              }
            } catch (e) {
              alert('Could not render slide: ' + e.message);
            }
          } else if (ext === 'infographic') {
            const el = document.querySelector('.infographic-canvas');
            if (el) {
              const blob = await domToPngBlob(el, 2);
              downloadBlob(blob, `${baseName}.png`);
            } else {
              alert('Infographic canvas not found — make sure the file is open in the editor.');
            }
          } else {
            const svgEl = getPreviewSvg();
            if (svgEl) {
              const blob = await svgToPngBlob(svgEl);
              downloadBlob(blob, `${baseName}.png`);
            } else {
              alert('No SVG found to export — render the preview first.');
            }
          }
          break;
        }

        // ── PDF ───────────────────────────────────────────────────────────────
        case 'pdf': {
          if (ext === 'notebook') {
            const html = await notebookToPrintHtml(content, baseName, projectId);
            printHtml(html, baseName);

          } else if (ext === 'md') {
            const doc = await markdownToHtmlDoc(content, baseName);
            printHtml(doc, baseName);

          } else if (ext === 'reveal') {
            printHtml(buildRevealHtml(content, { forPrint: true }), baseName);

          } else if (ext === 'rslides') {
            const html = await slidesToPrintHtml(content, baseName);
            if (html) printHtml(html, baseName);
            else alert('No slides to export.');

          } else {
            // SVG-based types: embed SVG in a print-ready page
            const svgEl = getPreviewSvg();
            if (svgEl) {
              printHtml(svgPrintDoc(svgToString(svgEl), baseName), baseName);
            } else {
              // Fallback: DOM print for timeline etc.
              const el = document.querySelector('.preview-body');
              if (el) {
                const clone = el.cloneNode(true);
                printHtml(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${baseName}</title>
<style>body{font-family:sans-serif;padding:2rem}*{box-sizing:border-box}</style></head>
<body>${clone.innerHTML}</body></html>`, baseName);
              }
            }
          }
          break;
        }

        // ── PPTX (slides only) ──────────────────────────────────────────────
        case 'pptx': {
          await slidesToPptx(content, `${baseName}.pptx`);
          break;
        }

        // ── HTML ──────────────────────────────────────────────────────────────
        case 'html': {
          if (ext === 'md') {
            const doc = await markdownToHtmlDoc(content, baseName);
            downloadText(doc, `${baseName}.html`, 'text/html;charset=utf-8');
          } else if (ext === 'reveal') {
            downloadText(buildRevealHtml(content), `${baseName}.html`, 'text/html;charset=utf-8');
          }
          break;
        }

        // ── GIF (mapvideo rendered animation) ──────────────────────────────
        case 'gif': {
          const gifImg = document.querySelector('.manim-output img[src$=".gif"]');
          if (gifImg?.src) {
            const r = await fetch(gifImg.src);
            const blob = await r.blob();
            downloadBlob(blob, `${baseName}.gif`);
          } else {
            alert('No rendered GIF found — click Render first.');
          }
          break;
        }

        default:
          console.warn('ExportMenu: unknown format', fmt);
      }
    } catch (err) {
      console.error('Export failed:', err);
      alert(`Export failed: ${err.message}`);
    } finally {
      setBusy(null);
    }
  };

  if (formats.length === 0) return null;

  return (
    <div className="export-menu" ref={menuRef}>
      <button
        className="export-trigger"
        onClick={() => setOpen(o => !o)}
        title="Export / Download"
        disabled={!!busy}
      >
        {busy ? '⏳' : '⬇'} Export
      </button>

      {open && (
        <div className="export-dropdown">
          {formats.map(([key, label]) => (
            <button
              key={key}
              className="export-item"
              onClick={() => doExport(key)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
