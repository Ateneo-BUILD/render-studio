import { Layers } from '../../icons.jsx';
import useStore from '../../store/index.js';
import FileTabs from './FileTabs.jsx';
import GalleryHome from './GalleryHome.jsx';
import ImageProcessor from '../Tools/ImageProcessor.jsx';
import AirQuality from '../Tools/AirQuality.jsx';
import DataLibrary from '../Data/DataLibrary.jsx';
import MarkdownEditor from './MarkdownEditor.jsx';
import MermaidEditor from './MermaidEditor.jsx';
import ManimEditor from './ManimEditor.jsx';
import StoryEditor from './StoryEditor.jsx';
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
import InfographicEditor from './InfographicEditor.jsx';
import LottieEditor from './LottieEditor.jsx';
import TheatreEditor from './TheatreEditor.jsx';
import VideoBoardEditor from './VideoBoardEditor.jsx';

/**
 * Returns the appropriate editor component for a given file.
 */
function EditorFor({ file }) {
  const ext = file.name.split('.').pop()?.toLowerCase();

  if (ext === 'md')          return <MarkdownEditor   fileId={file.id} />;
  if (ext === 'mermaid')     return <MermaidEditor    fileId={file.id} />;
  if (ext === 'manim')       return <ManimEditor      fileId={file.id} />;
  if (ext === 'chart')       return <ChartEditor      fileId={file.id} />;
  if (ext === 'story')       return <StoryEditor      fileId={file.id} />;
  if (ext === 'qr')          return <QrEditor         fileId={file.id} />;
  if (ext === 'excalidraw')  return <ExcalidrawEditor fileId={file.id} />;
  if (ext === 'drawio')      return <DrawioEditor      fileId={file.id} />;
  if (ext === 'timeline')    return <TimelineEditor    fileId={file.id} />;
  if (ext === 'reveal')      return <RevealEditor      fileId={file.id} />;
  if (ext === 'notebook')    return <NotebookEditor    fileId={file.id} />;
  if (ext === 'image')       return <ImageAssetEditor  fileId={file.id} />;
  if (ext === 'rslides')     return <SlideEditor       fileId={file.id} />;
  if (ext === 'mapvideo')      return <MapvideoEditor      fileId={file.id} />;
  if (ext === 'infographic')   return <InfographicEditor   fileId={file.id} />;
  if (ext === 'lottie')        return <LottieEditor        fileId={file.id} />;
  if (ext === 'theatre')       return <TheatreEditor       fileId={file.id} />;
  if (ext === 'vidboard')      return <VideoBoardEditor    fileId={file.id} />;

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
      ) : ['mp4', 'webm'].includes(ext) ? (
        <video src={`/api/projects/${file.projectId}/files/${encodeURIComponent(file.name)}/raw`} controls style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: 8 }} />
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
  const activeTool   = useStore(s => s.activeTool);

  const activeFile = openFiles.find(f => f.id === activeFileId);

  // Tool view overrides file editor
  if (activeTool === 'image-processor') {
    return (
      <div className="editor-area">
        <FileTabs />
        <div className="editor-host">
          <ImageProcessor />
        </div>
      </div>
    );
  }

  if (activeTool === 'data') {
    return (
      <div className="editor-area">
        <FileTabs />
        <div className="editor-host">
          <DataLibrary />
        </div>
      </div>
    );
  }

  if (activeTool === 'air-quality') {
    return (
      <div className="editor-area">
        <FileTabs />
        <div className="editor-host">
          <AirQuality />
        </div>
      </div>
    );
  }

  return (
    <div className="editor-area">
      <FileTabs />

      <div className="editor-host">
        {!activeFile ? (
          <GalleryHome />
        ) : (
          <EditorFor key={activeFile.id} file={activeFile} />
        )}
      </div>
    </div>
  );
}
