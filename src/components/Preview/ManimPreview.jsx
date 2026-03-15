import { useState, useCallback } from 'react';

/** Extract the first Scene subclass name from Python source */
function extractSceneName(code) {
  const m = code.match(/class\s+(\w+)\s*\([^)]*Scene[^)]*\)/);
  return m?.[1] ?? null;
}

export default function ManimPreview({ content }) {
  const [status, setStatus]   = useState('idle'); // idle | loading | done | error | missing
  const [output, setOutput]   = useState(null);   // { url } | null
  const [errorMsg, setErrorMsg] = useState('');

  const handleRender = useCallback(async () => {
    const className = extractSceneName(content || '');
    if (!className) {
      setStatus('error');
      setErrorMsg('No Scene class found.\nDefine a class that extends Scene, e.g.:\n  class MyScene(Scene): ...');
      return;
    }

    setStatus('loading');
    setOutput(null);
    setErrorMsg('');

    try {
      const res = await fetch('/api/manim/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ content, className }),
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
  }, [content]);

  const sceneName = extractSceneName(content || '');

  return (
    <div className="manim-preview">
      {/* Toolbar */}
      <div className="manim-toolbar">
        <span className="manim-scene-label">
          {sceneName ? (
            <>Scene: <strong>{sceneName}</strong></>
          ) : (
            <span style={{ color: 'var(--color-dim)' }}>No scene class detected</span>
          )}
        </span>
        <button
          className="manim-render-btn"
          onClick={handleRender}
          disabled={status === 'loading' || !sceneName}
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
            Press <strong>▶ Render</strong> to generate the animation using Manim.
          </div>
        )}

        {status === 'loading' && (
          <div className="manim-hint">
            <span className="manim-spinner large" />
            <span>Rendering… this may take a few seconds.</span>
          </div>
        )}

        {status === 'missing' && (
          <div className="manim-missing">
            <p><strong>Manim is not installed</strong></p>
            <p>Install it with pip:</p>
            <pre>pip install manim</pre>
            <p>
              Then restart the Render Studio server and try again.<br />
              See the{' '}
              <a href="https://docs.manim.community/en/stable/installation.html" target="_blank" rel="noreferrer">
                Manim installation guide
              </a>{' '}
              for more details.
            </p>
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
              <img src={output.url} alt="Manim animation" />
            ) : (
              <video src={output.url} controls autoPlay loop />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
