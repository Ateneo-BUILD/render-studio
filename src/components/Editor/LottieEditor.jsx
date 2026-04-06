import { useCallback, useEffect, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { json } from '@codemirror/lang-json';
import { dracula } from '@uiw/codemirror-theme-dracula';
import { Download, ExternalLink } from 'lucide-react';
import useStore from '../../store/index.js';
import { studioTheme, baseKeymap, lineWrap, useDebounce } from './editorTheme.js';
import Dialog from '../common/Dialog.jsx';

export default function LottieEditor({ fileId }) {
  const openFiles     = useStore(s => s.openFiles);
  const updateContent = useStore(s => s.updateFileContent);
  const saveFile      = useStore(s => s.saveFile);
  const appTheme      = useStore(s => s.theme);

  const file    = openFiles.find(f => f.id === fileId);
  const content = file?.content ?? '';
  const isDirty = file?.isDirty ?? false;

  const [showImport, setShowImport] = useState(false);
  const [importUrl, setImportUrl]   = useState('');
  const [importErr, setImportErr]   = useState(null);
  const [importing, setImporting]   = useState(false);

  const debouncedSave = useDebounce(() => saveFile(fileId), 1500);

  const onChange = useCallback((val) => {
    updateContent(fileId, val);
    debouncedSave();
  }, [fileId, updateContent, debouncedSave]);

  // ⌘S handled globally in ThreePanelLayout — do not re-register here.

  const doImport = useCallback(async () => {
    const url = importUrl.trim();
    if (!url) { setImportErr('Paste a URL first'); return; }
    setImporting(true);
    setImportErr(null);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      // Validate it's at least parseable Lottie JSON
      const parsed = JSON.parse(text);
      if (!parsed.v && !parsed.layers) {
        throw new Error("Doesn't look like a Lottie file (no version/layers)");
      }
      updateContent(fileId, text);
      saveFile(fileId);
      setShowImport(false);
      setImportUrl('');
    } catch (e) {
      setImportErr(e.message);
    } finally {
      setImporting(false);
    }
  }, [importUrl, fileId, updateContent, saveFile]);

  if (!file) return null;

  return (
    <div className="md-editor-wrap">
      {/* Toolbar */}
      <div className="md-editor-toolbar">
        <span className="editor-badge">
          <span className="badge-dot" style={{ background: '#ec4899' }} />
          .lottie
        </span>

        <span className="md-toolbar-sep" />

        <button
          className="editor-template-btn"
          onClick={() => { setImportUrl(''); setImportErr(null); setShowImport(true); }}
          title="Fetch Lottie JSON from a URL"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
        >
          <Download size={12} /> From URL
        </button>

        <span className="md-toolbar-sep" />

        <a
          className="editor-template-btn"
          href="https://lottiefiles.com/free-animations"
          target="_blank"
          rel="noreferrer"
          title="Browse free Lottie animations"
          style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}
        >
          LottieFiles <ExternalLink size={11} />
        </a>

        <span className="md-toolbar-sep" />
        <span className={`md-save-indicator${isDirty ? ' dirty' : ''}`}>
          {isDirty ? '● unsaved' : '✓ saved'}
        </span>
        <span className="md-toolbar-spacer" />
        <span style={{ fontSize: '11px', color: 'var(--color-dim)', marginLeft: 6 }}>{file.name}</span>
      </div>

      {/* CodeMirror */}
      <div className="md-codemirror">
        <CodeMirror
          value={content}
          onChange={onChange}
          theme={appTheme === 'light' ? 'light' : dracula}
          extensions={[json(), studioTheme, baseKeymap, lineWrap]}
          basicSetup={{ tabSize: 2 }}
        />
      </div>

      {showImport && (
        <Dialog
          title="Import Lottie from URL"
          onClose={() => setShowImport(false)}
          footer={
            <>
              <button className="btn" onClick={() => setShowImport(false)} disabled={importing}>Cancel</button>
              <button className="btn primary" onClick={doImport} disabled={importing || !importUrl.trim()}>
                {importing ? 'Importing…' : 'Import'}
              </button>
            </>
          }
        >
          <p style={{ fontSize: 12, color: 'var(--color-muted)', marginTop: 0, marginBottom: 10 }}>
            Paste the JSON URL of a Lottie animation. Most LottieFiles pages
            expose this under the <code>⋯</code> menu → <em>Lottie JSON</em>.
          </p>
          <input
            type="url"
            className="dialog-input"
            placeholder="https://assets.lottiefiles.com/packages/lf20_xxxx.json"
            value={importUrl}
            onChange={e => { setImportUrl(e.target.value); setImportErr(null); }}
            onKeyDown={e => { if (e.key === 'Enter' && importUrl.trim()) doImport(); }}
            style={{ width: '100%' }}
            autoFocus
          />
          {importErr && (
            <div style={{ marginTop: 10, padding: '8px 10px', background: 'var(--color-danger-soft)',
                          border: '1px solid var(--color-danger)', borderRadius: 4,
                          color: 'var(--color-danger)', fontSize: 12 }}>
              {importErr}
            </div>
          )}
        </Dialog>
      )}
    </div>
  );
}
