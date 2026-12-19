/**
 * Shared export utilities for Render Studio.
 * Used by ExportMenu to produce files from rendered previews.
 */

// ── Download helpers ─────────────────────────────────────────────────────────

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a   = document.createElement('a');
  a.href     = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function downloadText(text, filename, mime = 'text/plain;charset=utf-8') {
  downloadBlob(new Blob([text], { type: mime }), filename);
}

// ── SVG helpers ───────────────────────────────────────────────────────────────

/** Returns the first SVG element inside the preview body, or null. */
export function getPreviewSvg() {
  return document.querySelector('.preview-body svg.rs-post') || document.querySelector('.preview-body svg');
}

// Post cards use self-hosted fonts. An SVG drawn through <img> cannot see page
// fonts, so exports embed them as data URLs.
const POST_FONTS = [
  ['Source Serif 4', '/fonts/source-serif-4.woff2', '200 900'],
  ['Public Sans', '/fonts/public-sans.woff2', '100 900'],
  ['IBM Plex Mono', '/fonts/ibm-plex-mono-400.woff2', '400'],
];
let postFontParts = null;
async function embeddedPostFontParts() {
  if (postFontParts) return postFontParts;
  postFontParts = await Promise.all(POST_FONTS.map(async ([family, url, weight]) => {
    const buf = await (await fetch(url)).arrayBuffer();
    let bin = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return [family, `@font-face{font-family:'${family}';src:url(data:font/woff2;base64,${btoa(bin)}) format('woff2');font-weight:${weight};}`];
  }));
  return postFontParts;
}
/** Only the fonts this SVG uses: video frames are drawn hundreds of times, and each embedded font costs a parse. */
async function embeddedPostFontCss(svgEl) {
  const parts = await embeddedPostFontParts();
  if (!svgEl) return parts.map(p => p[1]).join('');
  const used = new Set([...svgEl.querySelectorAll('[font-family]')].map(el => el.getAttribute('font-family')).join(',').split(',').map(f => f.trim().replace(/^['"]|['"]$/g, '')));
  return parts.filter(([family]) => used.has(family)).map(p => p[1]).join('');
}

/**
 * Clone a post-card SVG at its native export size with the fonts embedded,
 * so it draws the same in an <img> (where page fonts are not available).
 */
export async function preparePostSvg(svgEl) {
  const W = +svgEl.dataset.exportWidth, H = +svgEl.dataset.exportHeight;
  const clone = svgEl.cloneNode(true);
  clone.setAttribute('width', W);
  clone.setAttribute('height', H);
  clone.removeAttribute('style');
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = await embeddedPostFontCss(svgEl).catch(() => '');
  clone.insertBefore(style, clone.firstChild);
  // How to cite travels with the exported file (SVG <desc>, readable by screen readers and file viewers)
  if (svgEl.dataset.cite) {
    const desc = document.createElementNS('http://www.w3.org/2000/svg', 'desc');
    desc.textContent = `How to cite: ${svgEl.dataset.cite}`;
    clone.insertBefore(desc, clone.firstChild);
  }
  return { clone, W, H };
}

/** Serialise an SVG element to a well-formed XML string. */
export function svgToString(svgEl) {
  let str = new XMLSerializer().serializeToString(svgEl);
  if (!str.includes('xmlns='))
    str = str.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  return `<?xml version="1.0" encoding="UTF-8"?>\n${str}`;
}

/**
 * Convert an SVG DOM element → PNG Blob.
 * Draws through an offscreen canvas at 2× device resolution by default.
 */
export async function svgToPngBlob(svgEl, scale = 2) {
  let W, H, clone;
  if (svgEl.dataset?.exportWidth) {
    // Post card: export at its native social size (e.g. 1080 × 1080)
    ({ clone, W, H } = await preparePostSvg(svgEl));
  } else {
    const { width, height } = svgEl.getBoundingClientRect();
    W = Math.round(Math.max(width,  400) * scale);
    H = Math.round(Math.max(height, 300) * scale);
    // Clone and fix viewBox so it renders at full resolution
    clone = svgEl.cloneNode(true);
    clone.setAttribute('width',  W);
    clone.setAttribute('height', H);
    if (!clone.getAttribute('viewBox'))
      clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
  }

  const svgStr = svgToString(clone);
  const blobUrl = URL.createObjectURL(new Blob([svgStr], { type: 'image/svg+xml' }));

  return new Promise((resolve, reject) => {
    const img = new Image(W, H);
    img.onload = () => {
      const cv  = Object.assign(document.createElement('canvas'), { width: W, height: H });
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(img, 0, 0, W, H);
      URL.revokeObjectURL(blobUrl);
      cv.toBlob(resolve, 'image/png');
    };
    img.onerror = (e) => { URL.revokeObjectURL(blobUrl); reject(e); };
    img.src = blobUrl;
  });
}

// ── DOM → PNG (html2canvas) ───────────────────────────────────────────────────

/**
 * Rasterise any DOM element → PNG Blob using html2canvas.
 * Lazy-loads the library so it doesn't bloat the initial bundle.
 */
export async function domToPngBlob(el, scale = 2) {
  const { default: html2canvas } = await import('html2canvas');
  const canvas = await html2canvas(el, {
    scale,
    backgroundColor: '#ffffff',
    useCORS: true,
    logging: false,
  });
  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}

// ── Print helper (→ PDF via OS dialog) ───────────────────────────────────────

/**
 * Open an HTML string in a popup window and trigger the print dialog.
 * The user's OS "Save as PDF" option produces a PDF.
 */
export function printHtml(htmlString, title = 'Export') {
  const win = window.open('', '_blank', 'width=960,height=720');
  if (!win) {
    alert('Pop-up blocked — please allow pop-ups for this site to use PDF export.');
    return;
  }
  win.document.title = title;
  win.document.write(htmlString);
  win.document.close();
  win.focus();
  // Give external stylesheets (CDN fonts, reveal.css, etc.) time to load
  setTimeout(() => win.print(), 800);
}

// ── Markdown → HTML string ────────────────────────────────────────────────────

/** Render Markdown → a complete, self-contained HTML document string. */
export async function markdownToHtmlDoc(mdContent, title = 'Document') {
  const { marked } = await import('marked');
  const { default: DOMPurify } = await import('dompurify');
  marked.setOptions({ gfm: true, breaks: false });
  const body = DOMPurify.sanitize(marked.parse(mdContent));
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <title>${title}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
           max-width: 800px; margin: 2rem auto; line-height: 1.7; color: #1a1a1a; }
    h1,h2,h3,h4,h5,h6 { line-height: 1.2; margin-top: 2em; }
    pre  { background: #f5f5f5; padding: 1rem; border-radius: 6px; overflow-x: auto; }
    code { font-size: 0.85em; }
    blockquote { border-left: 4px solid #d1d5db; margin: 0; padding-left: 1em; color: #6b7280; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #e5e7eb; padding: .4em .7em; }
    th { background: #f9fafb; }
    img { max-width: 100%; }
    @media print { body { margin: 1cm; max-width: none; } }
  </style>
</head>
<body>${body}</body>
</html>`;
}
