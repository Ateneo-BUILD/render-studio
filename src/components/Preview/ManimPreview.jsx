import { useState, useCallback } from 'react';
import useStore from '../../store/index.js';

/** Extract the first Scene subclass name from Python source */
function extractSceneName(code) {
  const m = code.match(/class\s+(\w+)\s*\([^)]*Scene[^)]*\)/);
  return m?.[1] ?? null;
}

export default function ManimPreview({ content }) {
  const [status, setStatus]     = useState('idle'); // idle | loading | done | error | missing
  const [output, setOutput]     = useState(null);   // { url } | null
  const [errorMsg, setErrorMsg] = useState('');
  const [fixedCode, setFixedCode] = useState(null);

  const activeFileId      = useStore(s => s.activeFileId);
  const updateFileContent = useStore(s => s.updateFileContent);
  const saveFile          = useStore(s => s.saveFile);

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
    setFixedCode(null);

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
        if (data.autoFixed && data.fixedCode) setFixedCode(data.fixedCode);
      } else {
        setStatus('error');
        setErrorMsg(data.error || 'Render failed.');
      }
    } catch (e) {
      setStatus('error');
      setErrorMsg(e.message);
    }
  }, [content]);

  const handleApplyFix = useCallback(() => {
    if (!fixedCode || !activeFileId) return;
    updateFileContent(activeFileId, fixedCode);
    saveFile(activeFileId);
    setFixedCode(null);
  }, [fixedCode, activeFileId, updateFileContent, saveFile]);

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
            {fixedCode && (
              <div className="manim-autofixed-banner">
                <span>⚡ Auto-fixed by AI</span>
                <button className="manim-apply-fix-btn" onClick={handleApplyFix}>
                  Apply fix to file
                </button>
              </div>
            )}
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
