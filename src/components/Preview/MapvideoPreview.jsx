/**
 * MapvideoPreview — export panel for .mapvideo files.
 *
 * Sends the JSON spec to /api/mapvideo/render (SSE stream) and displays:
 *   - Live render log with stage progress
 *   - Plain-English error card on failure
 *   - GIF / MP4 output with download link
 *
 * "Preview" is handled by the MapvideoCanvas in the editor (real-time, no Manim).
 * This panel is purely the Export / Render surface.
 */

import { useState, useCallback, useRef } from 'react';
import { Download, ChevronDown, ChevronUp } from 'lucide-react';

const QUALITY_OPTIONS = [
  { value: 'draft',        label: 'Draft',        hint: '480p · fastest' },
  { value: 'standard',     label: 'Standard',      hint: '720p · ~30s' },
  { value: 'presentation', label: 'Presentation',  hint: '1080p · ~90s' },
];

function extractTitle(json) {
  try { return JSON.parse(json)?.title || null; } catch { return null; }
}
function countScenes(json) {
  try { return JSON.parse(json)?.scenes?.length || 0; } catch { return 0; }
}

export default function MapvideoPreview({ content }) {
  const [status, setStatus]       = useState('idle');   // idle | loading | done | error | missing
  const [output, setOutput]       = useState(null);
  const [errorMsg, setErrorMsg]   = useState('');
  const [rawLog, setRawLog]       = useState('');
  const [logLines, setLogLines]   = useState([]);        // { type, text } stream
  const [logOpen, setLogOpen]     = useState(false);
  const [format, setFormat]       = useState('gif');
  const [quality, setQuality]     = useState('draft');
  const [progress, setProgress]   = useState(null);     // { animation, percent } | null

  const abortRef = useRef(null);

  const handleExport = useCallback(async () => {
    const scenes = countScenes(content);
    if (scenes === 0) {
      setStatus('error');
      setErrorMsg('No scenes defined in the spec. Add at least one scene entry to the "scenes" array.');
      return;
    }

    // Cancel any in-flight render
    if (abortRef.current) abortRef.current = false;
    const currentRender = {};
    abortRef.current = currentRender;

    setStatus('loading');
    setOutput(null);
    setErrorMsg('');
    setRawLog('');
    setLogLines([]);
    setProgress(null);

    const addLine = (line) => setLogLines(prev => [...prev, line]);

    try {
      const res = await fetch('/api/mapvideo/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ spec: content, format, quality }),
      });

      if (!res.ok || !res.body) throw new Error(`Server error: ${res.status}`);

      const reader  = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer    = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done || abortRef.current !== currentRender) break;

        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop(); // keep incomplete tail

        for (const part of parts) {
          if (!part.startsWith('data: ')) continue;
          let event;
          try { event = JSON.parse(part.slice(6)); } catch { continue; }

          if (event.type === 'status') {
            addLine({ kind: 'status', text: event.message });
          } else if (event.type === 'log') {
            addLine({ kind: 'log', text: event.text });
          } else if (event.type === 'progress') {
            setProgress({ animation: event.animation, percent: event.percent });
            addLine({ kind: 'progress', text: `Animation ${event.animation}: ${event.percent}%` });
          } else if (event.type === 'missing') {
            setStatus('missing');
            return;
          } else if (event.type === 'done') {
            setStatus('done');
            setOutput({ url: event.url });
            return;
          } else if (event.type === 'error') {
            setStatus('error');
            setErrorMsg(event.message || 'Render failed.');
            setRawLog(event.raw || '');
            return;
          }
        }
      }

      // If we reach here without 'done', something went wrong
      if (status !== 'done' && status !== 'error' && status !== 'missing') {
        setStatus('error');
        setErrorMsg('Connection closed before render completed.');
      }
    } catch (e) {
      if (abortRef.current === currentRender) {
        setStatus('error');
        setErrorMsg(e.message || 'Network error.');
      }
    }
  }, [content, format, quality]);

  const handleCancel = useCallback(() => {
    abortRef.current = false;
    setStatus('idle');
    setLogLines([]);
    setProgress(null);
  }, []);

  const title  = extractTitle(content);
  const scenes = countScenes(content);

  return (
    <div className="manim-preview">
      {/* ── Toolbar ────────────────────────────────────────────────────────── */}
      <div className="manim-toolbar">
        <span className="manim-scene-label">
          {title ? (
            <><strong>{title}</strong><span className="manim-scene-count">({scenes} scenes)</span></>
          ) : (
            <span style={{ color: 'var(--color-dim)' }}>No title</span>
          )}
        </span>

        <select
          className="slides-prop-input"
          value={format}
          onChange={e => setFormat(e.target.value)}
          disabled={status === 'loading'}
          style={{ fontSize: 11, padding: '2px 4px', width: 'auto' }}
        >
          <option value="gif">GIF</option>
          <option value="mp4">MP4</option>
        </select>

        <select
          className="slides-prop-input"
          value={quality}
          onChange={e => setQuality(e.target.value)}
          disabled={status === 'loading'}
          title="Export quality"
          style={{ fontSize: 11, padding: '2px 4px', width: 'auto' }}
        >
          {QUALITY_OPTIONS.map(q => (
            <option key={q.value} value={q.value}>{q.label}</option>
          ))}
        </select>

        {status === 'loading' ? (
          <button className="manim-render-btn cancel" onClick={handleCancel}>
            ✕ Cancel
          </button>
        ) : (
          <button
            className="manim-render-btn"
            onClick={handleExport}
            disabled={status === 'loading'}
          >
            ▶ Export
          </button>
        )}
      </div>

      {/* ── Body ───────────────────────────────────────────────────────────── */}
      <div className="manim-body">
        {/* Idle */}
        {status === 'idle' && (
          <div className="manim-hint">
            <div className="manim-hint-icon">🎬</div>
            <strong>Export as {format.toUpperCase()}</strong>
            <span style={{ fontSize: 11, color: 'var(--color-dim)', marginTop: 4 }}>
              {QUALITY_OPTIONS.find(q => q.value === quality)?.hint}
              {' · '}renders via Manim on the server
            </span>
            <div className="manim-quality-row">
              {QUALITY_OPTIONS.map(q => (
                <button
                  key={q.value}
                  className={`manim-quality-pill${quality === q.value ? ' active' : ''}`}
                  onClick={() => setQuality(q.value)}
                >
                  {q.label}
                  <span>{q.hint}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Loading */}
        {status === 'loading' && (
          <div className="manim-loading-body">
            {/* Overall progress bar */}
            <div className="manim-progress-bar-wrap">
              <div
                className="manim-progress-bar-fill"
                style={{ width: progress ? `${progress.percent}%` : '5%' }}
              />
            </div>
            {progress && (
              <div className="manim-progress-label">
                Animation {progress.animation} — {progress.percent}%
              </div>
            )}

            {/* Live log */}
            <div className="manim-log-panel">
              {logLines.slice(-40).map((line, i) => (
                <div
                  key={i}
                  className={`manim-log-line ${line.kind}`}
                >
                  {line.text}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Missing Manim */}
        {status === 'missing' && (
          <div className="manim-missing">
            <p><strong>Manim is not installed on this server</strong></p>
            <p>Map video export requires Manim. It is available on the production Railway deployment.</p>
          </div>
        )}

        {/* Error */}
        {status === 'error' && (
          <div className="manim-error-card">
            <div className="manim-error-icon">⚠</div>
            <div className="manim-error-message">{errorMsg}</div>
            {rawLog && (
              <details className="manim-error-details">
                <summary>Raw log</summary>
                <pre>{rawLog}</pre>
              </details>
            )}
            <button className="manim-render-btn" onClick={handleExport} style={{ marginTop: 12 }}>
              ▶ Retry
            </button>
          </div>
        )}

        {/* Done */}
        {status === 'done' && output && (
          <div className="manim-output">
            <div className="manim-output-actions">
              <a
                className="manim-download-btn"
                href={output.url}
                download
                target="_blank"
                rel="noreferrer"
              >
                <Download size={13} /> Download {format.toUpperCase()}
              </a>
              <button
                className="manim-render-btn secondary"
                onClick={handleExport}
                style={{ marginLeft: 6 }}
              >
                ▶ Re-export
              </button>
            </div>
            {output.url.endsWith('.gif') ? (
              <img src={output.url} alt="Map animation" />
            ) : (
              <video src={output.url} controls autoPlay loop />
            )}
            {/* Collapsible render log */}
            <button
              className="manim-log-toggle"
              onClick={() => setLogOpen(o => !o)}
            >
              {logOpen ? <ChevronUp size={12}/> : <ChevronDown size={12}/>}
              {logOpen ? 'Hide render log' : 'Show render log'}
            </button>
            {logOpen && (
              <div className="manim-log-panel compact">
                {logLines.map((line, i) => (
                  <div key={i} className={`manim-log-line ${line.kind}`}>{line.text}</div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
