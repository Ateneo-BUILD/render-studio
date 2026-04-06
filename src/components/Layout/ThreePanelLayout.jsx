import { useState, useCallback, useEffect } from 'react';
import Topbar from './Topbar.jsx';
import Sidebar from '../Sidebar/Sidebar.jsx';
import EditorArea from '../Editor/EditorArea.jsx';
import PreviewPanel from '../Preview/PreviewPanel.jsx';
import useStore from '../../store/index.js';

const SIDEBAR_MIN = 160;
const SIDEBAR_MAX = 500;
const PREVIEW_MIN = 280;
const PREVIEW_MAX = 960;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
// v2 keys reset defaults for all users (wider preview)
function loadPref(key, def) {
  const v = localStorage.getItem(key);
  return v ? parseInt(v, 10) : def;
}

export default function ThreePanelLayout() {
  const [sidebarW, setSidebarW] = useState(() => loadPref('rs-sidebar-w-v2', 200));
  const [previewW, setPreviewW] = useState(() => loadPref('rs-preview-w-v2', 480));

  // ── Global Cmd/Ctrl+S handler ───────────────────────────────────────────────
  // Single source of truth. Reads activeFileId from the store at fire time
  // (NOT from a closure) so it always saves the file the user is looking at,
  // even after switching tabs. Editors should NOT register their own ⌘S
  // listeners — they would stack and the closure-captured fileId would point
  // at the first-mounted file, not the active one.
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        const { activeFileId, saveFile } = useStore.getState();
        if (activeFileId) saveFile(activeFileId);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const startDrag = useCallback((e, which) => {
    e.preventDefault();
    const startX  = e.clientX;
    const startW  = which === 'sidebar' ? sidebarW : previewW;

    const onMove = (ev) => {
      const delta = ev.clientX - startX;
      if (which === 'sidebar') {
        const w = clamp(startW + delta, SIDEBAR_MIN, SIDEBAR_MAX);
        setSidebarW(w);
        localStorage.setItem('rs-sidebar-w-v2', w);
      } else {
        // preview is on the right — dragging right shrinks it
        const w = clamp(startW - delta, PREVIEW_MIN, PREVIEW_MAX);
        setPreviewW(w);
        localStorage.setItem('rs-preview-w-v2', w);
      }
    };

    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.body.style.cursor    = '';
      document.body.style.userSelect = '';
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    document.body.style.cursor    = 'col-resize';
    document.body.style.userSelect = 'none';
  }, [sidebarW, previewW]);

  return (
    <div className="app-shell">
      <Topbar />
      <div
        className="main-content"
        style={{ '--sidebar-w': `${sidebarW}px`, '--panel-w': `${previewW}px` }}
      >
        <Sidebar />
        <div className="panel-gutter" onMouseDown={(e) => startDrag(e, 'sidebar')} />
        <EditorArea />
        <div className="panel-gutter" onMouseDown={(e) => startDrag(e, 'preview')} />
        <PreviewPanel />
      </div>
    </div>
  );
}
