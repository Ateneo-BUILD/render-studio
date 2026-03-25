import { Layers } from 'lucide-react';
import useStore from '../../store/index.js';
import FileTabs from './FileTabs.jsx';
import MarkdownEditor from './MarkdownEditor.jsx';
import MermaidEditor from './MermaidEditor.jsx';
import ManimEditor from './ManimEditor.jsx';
import ChartEditor from './ChartEditor.jsx';
import QrEditor from './QrEditor.jsx';
import ExcalidrawEditor from './ExcalidrawEditor.jsx';
import DrawioEditor from './DrawioEditor.jsx';
import TimelineEditor from './TimelineEditor.jsx';
import RevealEditor from './RevealEditor.jsx';
import NotebookEditor from './NotebookEditor.jsx';
import ImageAssetEditor from './ImageAssetEditor.jsx';
import SlideEditor from './SlideEditor.jsx';
import MapvideoEditor from './MapvideoEditor.jsx';

/**
 * Returns the appropriate editor component for a given file.
 */
function EditorFor({ file }) {
  const ext = file.name.split('.').pop()?.toLowerCase();

  if (ext === 'md')          return <MarkdownEditor   fileId={file.id} />;
  if (ext === 'mermaid')     return <MermaidEditor    fileId={file.id} />;
  if (ext === 'manim')       return <ManimEditor      fileId={file.id} />;
  if (ext === 'chart')       return <ChartEditor      fileId={file.id} />;
  if (ext === 'qr')          return <QrEditor         fileId={file.id} />;
  if (ext === 'excalidraw')  return <ExcalidrawEditor fileId={file.id} />;
  if (ext === 'drawio')      return <DrawioEditor      fileId={file.id} />;
  if (ext === 'timeline')    return <TimelineEditor    fileId={file.id} />;
  if (ext === 'reveal')      return <RevealEditor      fileId={file.id} />;
  if (ext === 'notebook')    return <NotebookEditor    fileId={file.id} />;
  if (ext === 'image')       return <ImageAssetEditor  fileId={file.id} />;
  if (ext === 'rslides')     return <SlideEditor       fileId={file.id} />;
  if (ext === 'mapvideo')    return <MapvideoEditor    fileId={file.id} />;

  // Legacy renderers for types not yet integrated inline
  const rendererPaths = {
    mindmap:  `/apps/mindmap/`,
    maxgraph: `/apps/maxgraph/`,
    tex:      null, // Phase 2 — BusyTeX
  };

  const rendererUrl = rendererPaths[ext];

  return (
    <div className="editor-placeholder">
      <Layers size={36} strokeWidth={1.2} style={{ color: 'var(--color-dim)' }} />
      <h2 style={{ fontSize: '16px' }}>{file.name}</h2>
      {rendererUrl ? (
        <>
          <p>
            This file type (<code>.{ext}</code>) opens in its dedicated renderer.<br />
            Inline editing coming in a future phase.
          </p>
          <a
            href={rendererUrl}
            target="_blank"
            rel="noreferrer"
            className="btn primary"
          >
            Open {ext} renderer ↗
          </a>
        </>
      ) : ext === 'tex' ? (
        <p>
          LaTeX editor (BusyTeX + CodeMirror 6) is coming in Phase 2.
        </p>
      ) : ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext) ? (
        <p>
          This image file opens in the preview panel on the right.
        </p>
      ) : (
        <p>No editor available for <code>.{ext}</code> files yet.</p>
      )}
    </div>
  );
}

export default function EditorArea() {
  const openFiles    = useStore(s => s.openFiles);
  const activeFileId = useStore(s => s.activeFileId);
  const projects     = useStore(s => s.projects);
  const activeProjectId = useStore(s => s.activeProjectId);

  const activeFile = openFiles.find(f => f.id === activeFileId);
  const hasProjects = projects.length > 0;

  return (
    <div className="editor-area">
      <FileTabs />

      <div className="editor-host">
        {!activeFile ? (
          <div className="editor-placeholder">
            <Layers size={48} strokeWidth={1} style={{ color: 'var(--color-dim)' }} />
            <h2>Render Studio</h2>
            {!hasProjects ? (
              <p>
                Create your first project using the <strong>+</strong> button in the sidebar,
                then add files to start working.
              </p>
            ) : !activeProjectId ? (
              <p>Select a project from the sidebar to browse its files.</p>
            ) : (
              <p>
                Open a file from the project panel, or create a new one with the <strong>+</strong> button.
              </p>
            )}
          </div>
        ) : (
          <EditorFor file={activeFile} />
        )}
      </div>
    </div>
  );
}
