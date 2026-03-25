/**
 * MapvideoPreview — render button + GIF viewer for .mapvideo files.
 *
 * Sends the JSON spec to /api/mapvideo/render, which compiles it to
 * a Manim script and renders a GIF animation.
 */

import { useState, useCallback } from 'react';

/** Extract the title from the JSON spec for display */
function extractTitle(json) {
  try { return JSON.parse(json)?.title || null; } catch { return null; }
}

/** Count scenes in the spec */
function countScenes(json) {
  try { return JSON.parse(json)?.scenes?.length || 0; } catch { return 0; }
}

export default function MapvideoPreview({ content }) {
  const [status, setStatus]     = useState('idle');
  const [output, setOutput]     = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [format, setFormat]     = useState('gif');

  const handleRender = useCallback(async () => {
    const scenes = countScenes(content);
    if (scenes === 0) {
      setStatus('error');
      setErrorMsg('No scenes defined in the spec.\nAdd at least one scene entry to the "scenes" array.');
      return;
    }

    setStatus('loading');
    setOutput(null);
    setErrorMsg('');

    try {
      const res = await fetch('/api/mapvideo/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ spec: content, format }),
      });
      const data = await res.json();

      if (data.missing) {
        setStatus('missing');
      } else if (data.ok) {
        setStatus('done');
        setOutput({ url: data.url });
      } else {
        setStatus('error');
        setErrorMsg(data.error || 'Render failed.');
      }
    } catch (e) {
      setStatus('error');
      setErrorMsg(e.message);
    }
  }, [content, format]);

  const title = extractTitle(content);
  const scenes = countScenes(content);

  return (
    <div className="manim-preview">
      {/* Toolbar */}
      <div className="manim-toolbar">
        <span className="manim-scene-label">
          {title ? (
            <><strong>{title}</strong> <span style={{ color: 'var(--color-dim)', fontSize: 11 }}>({scenes} scenes)</span></>
          ) : (
            <span style={{ color: 'var(--color-dim)' }}>No title</span>
          )}
        </span>
        <select
          className="slides-prop-input"
          value={format}
          onChange={(e) => setFormat(e.target.value)}
          disabled={status === 'loading'}
          style={{ fontSize: 11, padding: '2px 4px', width: 'auto' }}
        >
          <option value="gif">GIF</option>
          <option value="mp4">MP4</option>
        </select>
        <button
          className="manim-render-btn"
          onClick={handleRender}
          disabled={status === 'loading'}
        >
          {status === 'loading' ? (
            <span className="manim-spinner" />
          ) : (
            '▶ Render'
          )}
        </button>
      </div>

      {/* Body */}
      <div className="manim-body">
        {status === 'idle' && (
          <div className="manim-hint">
            Press <strong>▶ Render</strong> to generate the map animation.
            <br /><br />
            <span style={{ fontSize: 11, color: 'var(--color-dim)' }}>
              The spec will be compiled to a Manim script and rendered as a {format.toUpperCase()}.
              <br />This may take 10–30 seconds depending on complexity.
            </span>
          </div>
        )}

        {status === 'loading' && (
          <div className="manim-hint">
            <span className="manim-spinner large" />
            <span>Rendering map animation… this may take 10–30 seconds.</span>
          </div>
        )}

        {status === 'missing' && (
          <div className="manim-missing">
            <p><strong>Manim is not installed</strong></p>
            <p>Map video rendering requires Manim in the server environment.</p>
            <p>This feature works when deployed to the production server (Railway).</p>
          </div>
        )}

        {status === 'error' && (
          <div className="manim-error">
            <strong>Render error</strong>
            <pre>{errorMsg}</pre>
          </div>
        )}

        {status === 'done' && output && (
          <div className="manim-output">
            {output.url.endsWith('.gif') ? (
              <img src={output.url} alt="Map animation" />
            ) : (
              <video src={output.url} controls autoPlay loop />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
