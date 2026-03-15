import { useCallback, useEffect } from 'react';
import { EditorView, basicSetup } from 'codemirror';
import useStore from '../../store/index.js';
import { studioTheme, baseKeymap, useDebounce } from './editorTheme.js';

export default function QrEditor({ fileId }) {
  const content    = useStore(s => s.openFiles.find(f => f.id === fileId)?.content ?? '');
  const savedFlag  = useStore(s => s.openFiles.find(f => f.id === fileId)?._saved ?? true);
  const updateFile = useStore(s => s.updateFileContent);
  const saveFile   = useStore(s => s.saveFile);

  const debouncedSave = useDebounce((id) => saveFile(id), 800);

  const editorRef = useCallback((host) => {
    if (!host || host._view) return;
    const view = new EditorView({
      doc: content,
      extensions: [
        basicSetup,
        studioTheme,
        baseKeymap,
        EditorView.lineWrapping,
        EditorView.updateListener.of((u) => {
          if (u.docChanged) {
            const val = u.state.doc.toString();
            updateFile(fileId, val);
            debouncedSave(fileId);
          }
        }),
      ],
      parent: host,
    });
    host._view = view;
    return () => view.destroy();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync external content changes into the editor
  useEffect(() => {
    // nothing — content flows through debounce; external resets handled by key
  }, []);

  return (
    <div className="editor-inner">
      <div className="editor-toolbar">
        <span className="file-badge" style={{ background: '#0ea5e9' }}>.qr</span>
        <span className="editor-filename">
          {useStore.getState().openFiles.find(f => f.id === fileId)?.name ?? ''}
        </span>
        <span className="save-indicator">{savedFlag ? '✓ saved' : '● unsaved'}</span>
      </div>
      <div className="cm-host" ref={editorRef} />
    </div>
  );
}
