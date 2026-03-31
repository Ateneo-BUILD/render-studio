import { useCallback, useEffect } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { json } from '@codemirror/lang-json';
import { dracula } from '@uiw/codemirror-theme-dracula';
import useStore from '../../store/index.js';
import { studioTheme, baseKeymap, lineWrap, useDebounce } from './editorTheme.js';

export default function LottieEditor({ fileId }) {
  const openFiles     = useStore(s => s.openFiles);
  const updateContent = useStore(s => s.updateFileContent);
  const saveFile      = useStore(s => s.saveFile);
  const appTheme      = useStore(s => s.theme);

  const file    = openFiles.find(f => f.id === fileId);
  const content = file?.content ?? '';
  const isDirty = file?.isDirty ?? false;

  const debouncedSave = useDebounce(() => saveFile(fileId), 1500);

  const onChange = useCallback((val) => {
    updateContent(fileId, val);
    debouncedSave();
  }, [fileId, updateContent, debouncedSave]);

  // ⌘S / Ctrl+S → immediate save
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        saveFile(fileId);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [fileId, saveFile]);

  const handleImportUrl = useCallback(async () => {
    const url = window.prompt('Paste a Lottie JSON URL (e.g. from LottieFiles CDN):');
    if (!url?.trim()) return;
    try {
      const res = await fetch(url.trim());
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      // Validate it's at least parseable JSON
      JSON.parse(text);
      updateContent(fileId, text);
      saveFile(fileId);
    } catch (e) {
      alert(`Failed to import: ${e.message}`);
    }
  }, [fileId, updateContent, saveFile]);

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
          onClick={handleImportUrl}
          title="Fetch Lottie JSON from a URL"
        >
          ⬇ From URL
        </button>

        <span className="md-toolbar-sep" />

        <a
          className="editor-template-btn"
          href="https://lottiefiles.com/free-animations"
          target="_blank"
          rel="noreferrer"
          title="Browse free Lottie animations"
          style={{ textDecoration: 'none' }}
        >
          LottieFiles ↗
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
    </div>
  );
}
