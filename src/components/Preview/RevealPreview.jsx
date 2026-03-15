/**
 * RevealPreview — renders .reveal Markdown content as a live Reveal.js presentation
 * inside a sandboxed iframe using a blob: URL.
 *
 * The iframe is rebuilt whenever the content changes (debounced 600ms).
 * Reveal.js and plugins are loaded from the jsDelivr CDN.
 */

import { useEffect, useRef, useState } from 'react';
import { buildRevealHtml } from '../../utils/revealHtml.js';

const buildHtml = (content) => buildRevealHtml(content);

export default function RevealPreview({ content }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const prevUrl = useRef(null);
  const timerRef = useRef(null);

  useEffect(() => {
    // Debounce rebuilding the blob URL
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (prevUrl.current) URL.revokeObjectURL(prevUrl.current);
      const html = buildHtml(content || '');
      const blob = new Blob([html], { type: 'text/html' });
      const url  = URL.createObjectURL(blob);
      prevUrl.current = url;
      setBlobUrl(url);
    }, 600);

    return () => clearTimeout(timerRef.current);
  }, [content]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (prevUrl.current) URL.revokeObjectURL(prevUrl.current);
    };
  }, []);

  if (!content?.trim()) {
    return (
      <div className="reveal-preview-empty">
        <span>Add slides in the editor — separate them with <code>---</code></span>
      </div>
    );
  }

  return (
    <div className="reveal-preview-wrap">
      {blobUrl && (
        <iframe
          key={blobUrl}
          src={blobUrl}
          className="reveal-iframe"
          title="Reveal.js preview"
          sandbox="allow-scripts allow-same-origin"
        />
      )}
    </div>
  );
}
