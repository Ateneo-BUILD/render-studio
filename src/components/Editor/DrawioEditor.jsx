import { useEffect, useRef, useCallback } from 'react';
import useStore from '../../store/index.js';
import { useDebounce } from './editorTheme.js';

const EMBED_URL = 'https://embed.diagrams.net/?embed=1&spin=1&libraries=1&proto=json&noSaveBtn=0&noExitBtn=1';

export default function DrawioEditor({ fileId }) {
  const content    = useStore(s => s.openFiles.find(f => f.id === fileId)?.content ?? '');
  const isDirty    = useStore(s => s.openFiles.find(f => f.id === fileId)?.isDirty ?? false);
  const theme      = useStore(s => s.theme);
  const updateFile = useStore(s => s.updateFileContent);
  const saveFile   = useStore(s => s.saveFile);

  const iframeRef  = useRef(null);
  const ready      = useRef(false);
  const contentRef = useRef(content);
  contentRef.current = content;

  const debouncedSave = useDebounce((id) => saveFile(id), 1000);

  const sendToFrame = useCallback((msg) => {
    iframeRef.current?.contentWindow?.postMessage(JSON.stringify(msg), '*');
  }, []);

  const loadDiagram = useCallback(() => {
    const xml = contentRef.current?.trim() || '<mxfile><diagram></diagram></mxfile>';
    sendToFrame({ action: 'load', xml, autosave: 1 });
  }, [sendToFrame]);

  // Handle messages from the embed iframe
  useEffect(() => {
    const handler = (e) => {
      if (e.source !== iframeRef.current?.contentWindow) return;
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }

      if (msg.event === 'init') {
        ready.current = true;
        loadDiagram();
        // Pass current theme
        sendToFrame({ action: 'theme', dark: theme !== 'light' });
      } else if (msg.event === 'autosave' || msg.event === 'save') {
        if (msg.xml) {
          updateFile(fileId, msg.xml);
          debouncedSave(fileId);
        }
        if (msg.event === 'save') saveFile(fileId);
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [fileId, loadDiagram, sendToFrame, updateFile, saveFile, debouncedSave, theme]);

  // Re-send theme when it changes
  useEffect(() => {
    if (ready.current) {
      sendToFrame({ action: 'theme', dark: theme !== 'light' });
    }
  }, [theme, sendToFrame]);

  // ⌘S / Ctrl+S → immediate save
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        saveFile(fileId);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [fileId, saveFile]);

  const embedSrc = theme === 'light'
    ? EMBED_URL
    : EMBED_URL + '&dark=1';

  return (
    <div className="drawio-editor-wrap">
      <div className="editor-toolbar">
        <span className="file-badge" style={{ background: '#22d3ee', color: '#0f172a' }}>.drawio</span>
        <span className="editor-filename">
          {useStore.getState().openFiles.find(f => f.id === fileId)?.name ?? ''}
        </span>
        <span className="save-indicator">{isDirty ? '● unsaved' : '✓ saved'}</span>
      </div>
      <div className="drawio-canvas-wrap">
        <iframe
          ref={iframeRef}
          key={`${fileId}-${theme}`}
          src={embedSrc}
          title="Draw.io editor"
          className="drawio-iframe"
          onLoad={() => {
            // init message from the frame triggers loadDiagram
          }}
        />
      </div>
    </div>
  );
}
