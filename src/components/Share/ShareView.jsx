/**
 * ShareView — public read-only renderer for shared files.
 * Loaded at /s/:shareId with no authentication required.
 */

import { useEffect, useState, useRef } from 'react';
import { marked } from 'marked';
import mermaid from 'mermaid';
import QRCode from 'qrcode';

const LOGO_URL = '/logo.svg'; // falls back gracefully if missing

export default function ShareView({ shareId }) {
  const [data,    setData]    = useState(null);  // share row from Supabase
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState(null);

  useEffect(() => {
    fetch(`/rs/${shareId}`)
      .then(r => r.ok ? r.json() : r.json().then(d => Promise.reject(d.error)))
      .then(d => { setData(d); setLoading(false); })
      .catch(e => { setError(String(e)); setLoading(false); });
  }, [shareId]);

  if (loading) return (
    <div className="sv-shell sv-loading">
      <div className="sv-spinner" />
    </div>
  );

  if (error) return (
    <div className="sv-shell sv-error-page">
      <div className="sv-error-card">
        <div className="sv-error-icon">🔗</div>
        <h2>Share not found</h2>
        <p>{error === 'Share not found or has been revoked.' ? 'This link may have been revoked or never existed.' : error}</p>
        <a href="/" className="sv-cta-btn">Open Render Studio</a>
      </div>
    </div>
  );

  const { file_type, content, title, file_name } = data;

  return (
    <div className="sv-shell">
      <header className="sv-header">
        <span className="sv-file-name">{file_name}</span>
        <a href="/" className="sv-brand" title="Open Render Studio">
          Made with Render Studio
        </a>
      </header>
      <main className="sv-body">
        <Renderer fileType={file_type} content={content} title={title} />
      </main>
    </div>
  );
}

// ── Per-type renderers ────────────────────────────────────────────────────────

function Renderer({ fileType, content, title }) {
  switch (fileType) {
    case 'md':         return <MarkdownRenderer content={content} />;
    case 'mermaid':    return <MermaidRenderer content={content} />;
    case 'qr':         return <QrRenderer content={content} title={title} />;
    case 'chart':      return <StructuredRenderer content={content} title={title} hint="Chart" />;
    case 'timeline':   return <StructuredRenderer content={content} title={title} hint="Timeline" />;
    case 'infographic':return <StructuredRenderer content={content} title={title} hint="Infographic" />;
    case 'rslides':    return <StructuredRenderer content={content} title={title} hint="Slides" />;
    case 'notebook':   return <StructuredRenderer content={content} title={title} hint="Notebook" />;
    case 'mindmap':    return <StructuredRenderer content={content} title={title} hint="Mindmap" />;
    case 'drawio':     return <StructuredRenderer content={content} title={title} hint="Diagram" />;
    default:           return <StructuredRenderer content={content} title={title} hint={fileType} />;
  }
}

// Markdown
function MarkdownRenderer({ content }) {
  const html = marked.parse(content, { gfm: true, breaks: true });
  return (
    <article
      className="sv-prose"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

// Mermaid
function MermaidRenderer({ content }) {
  const ref = useRef(null);
  const [svgHtml, setSvgHtml] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    mermaid.initialize({ startOnLoad: false, theme: 'default', securityLevel: 'loose' });
    mermaid.render('sv-mermaid', content)
      .then(({ svg }) => setSvgHtml(svg))
      .catch(e => setErr(String(e)));
  }, [content]);

  if (err) return <pre className="sv-source">{content}</pre>;
  if (!svgHtml) return <div className="sv-loading-inner">Rendering diagram…</div>;

  return (
    <div className="sv-mermaid-wrap" dangerouslySetInnerHTML={{ __html: svgHtml }} />
  );
}

// QR Code
function QrRenderer({ content, title }) {
  const canvasRef = useRef(null);
  const [err, setErr] = useState('');

  let parsed = {};
  try { parsed = JSON.parse(content); } catch { parsed = { text: content }; }
  const text = parsed.text || parsed.url || title;

  useEffect(() => {
    if (!canvasRef.current || !text) return;
    QRCode.toCanvas(canvasRef.current, text, {
      width: 320,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
    }).catch(e => setErr(String(e)));
  }, [text]);

  return (
    <div className="sv-qr-wrap">
      {err ? <p className="sv-error-inline">{err}</p> : <canvas ref={canvasRef} />}
      {text && <p className="sv-qr-text">{text}</p>}
    </div>
  );
}

// Structured source view (charts, timelines, etc.)
function StructuredRenderer({ content, title, hint }) {
  let pretty = content;
  try { pretty = JSON.stringify(JSON.parse(content), null, 2); } catch { /* keep raw */ }

  return (
    <div className="sv-structured">
      <div className="sv-structured-header">
        <span className="sv-type-badge">.{hint.toLowerCase()}</span>
        <span className="sv-structured-title">{title}</span>
      </div>
      <p className="sv-structured-note">
        This file type renders interactively inside Render Studio.
        The source data is shown below.
      </p>
      <pre className="sv-source">{pretty}</pre>
    </div>
  );
}
