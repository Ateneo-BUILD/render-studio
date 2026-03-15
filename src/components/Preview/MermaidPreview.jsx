import { useEffect, useState, useRef } from 'react';
import mermaid from 'mermaid';
import useStore from '../../store/index.js';

// Monotonically increasing counter avoids duplicate IDs across renders.
let seq = 0;

function initMermaid(isDark) {
  mermaid.initialize({
    startOnLoad: false,
    theme: isDark ? 'dark' : 'default',
    securityLevel: 'strict',
    fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
    fontSize: 14,
    darkMode: isDark,
  });
}

// Bootstrap with dark theme (default).
initMermaid(true);

/**
 * Renders a Mermaid diagram string into an inline SVG.
 * Re-renders when content or app theme changes.
 */
export default function MermaidPreview({ content }) {
  const [svg,   setSvg]   = useState('');
  const [error, setError] = useState('');
  const generation = useRef(0);
  const theme = useStore(s => s.theme); // 'dark' | 'light'

  useEffect(() => {
    // Re-initialise Mermaid whenever the app theme changes.
    initMermaid(theme !== 'light');
  }, [theme]);

  useEffect(() => {
    const src = content?.trim();

    if (!src) {
      setSvg('');
      setError('');
      return;
    }

    const myGen = ++generation.current;
    const renderId = `rs-mermaid-${++seq}`;

    mermaid.render(renderId, src)
      .then(({ svg: rendered }) => {
        if (myGen !== generation.current) return;
        setSvg(rendered);
        setError('');
      })
      .catch((err) => {
        if (myGen !== generation.current) return;
        setError(String(err?.message ?? err));
        setSvg('');
      });
  }, [content, theme]); // re-render on theme change

  if (!content?.trim()) {
    return (
      <div style={{ padding: '20px', textAlign: 'center', color: 'var(--color-dim)', fontSize: '12px' }}>
        Enter a Mermaid diagram in the editor
      </div>
    );
  }

  if (error) {
    return (
      <div className="mermaid-error">
        <code>{error}</code>
      </div>
    );
  }

  if (!svg) {
    return (
      <div style={{ padding: '20px', textAlign: 'center', color: 'var(--color-dim)', fontSize: '12px' }}>
        Rendering…
      </div>
    );
  }

  return (
    <div
      className="mermaid-preview"
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
