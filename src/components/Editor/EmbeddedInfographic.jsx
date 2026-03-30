/**
 * EmbeddedInfographic — renders a .infographic file inline inside a document.
 *
 * Used by the Markdown preview when it encounters a fenced block:
 *
 *   ```infographic
 *   my-chart.infographic
 *   ```
 *
 * Loads the file from the open-files store if already open, otherwise fetches
 * from the API. Renders a read-only, scaled InfographicCanvas.
 */

import { useState, useEffect } from 'react';
import useStore from '../../store/index.js';
import * as api from '../../api.js';
import InfographicCanvas from './InfographicCanvas.jsx';

function parseDoc(raw) {
  try {
    const d = JSON.parse(raw);
    if (d?.version && Array.isArray(d?.elements)) return d;
  } catch {}
  return null;
}

export default function EmbeddedInfographic({ filename, projectId }) {
  const openFiles = useStore(s => s.openFiles);
  const [doc,    setDoc]    = useState(null);
  const [error,  setError]  = useState(null);

  useEffect(() => {
    // Prefer already-open version (has unsaved edits)
    const cached = openFiles.find(f => f.projectId === projectId && f.name === filename);
    if (cached?.content) {
      const parsed = parseDoc(cached.content);
      if (parsed) { setDoc(parsed); return; }
    }
    // Fetch from server
    setDoc(null);
    setError(null);
    api.readFile(projectId, filename)
      .then(({ content }) => {
        const parsed = parseDoc(content);
        parsed ? setDoc(parsed) : setError('Not a valid infographic file.');
      })
      .catch(e => setError(e.message));
  }, [filename, projectId, openFiles]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) {
    return (
      <div className="ig-embed-error">
        <code>{filename}</code>: {error}
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="ig-embed-loading">
        Loading <code>{filename}</code>…
      </div>
    );
  }

  const aspect = (doc.height || 630) / (doc.width || 1200);

  return (
    <figure className="ig-embed">
      {/* Aspect-ratio container so the canvas fills its width correctly */}
      <div className="ig-embed-ratio" style={{ paddingBottom: `${aspect * 100}%` }}>
        <div className="ig-embed-inner">
          <InfographicCanvas
            doc={doc}
            selectedId={null}
            onSelect={() => {}}
            onUpdateElement={() => {}}
            onDeleteElement={() => {}}
            readOnly
          />
        </div>
      </div>
      {doc.title && (
        <figcaption className="ig-embed-caption">{doc.title}</figcaption>
      )}
    </figure>
  );
}
