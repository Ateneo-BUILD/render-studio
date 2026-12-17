import { useState, useMemo } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import useStore from '../../store/index.js';
import AssetPanel from '../Assets/AssetPanel.jsx';
import EmbeddedInfographic from '../Editor/EmbeddedInfographic.jsx';
import MermaidPreview from './MermaidPreview.jsx';
import ManimPreview from './ManimPreview.jsx';
import StoryPreview from './StoryPreview.jsx';
import ChartPreview from './ChartPreview.jsx';
import QrPreview from './QrPreview.jsx';
import TimelinePreview from './TimelinePreview.jsx';
import RevealPreview from './RevealPreview.jsx';
import MapvideoPreview from './MapvideoPreview.jsx';
import LottiePreview from './LottiePreview.jsx';
import ExportMenu from './ExportMenu.jsx';
import { getProjectFileUrl } from '../../api.js';
import { getLatestGeneratedImage, parseImageAsset } from '../../utils/imageAssets.js';

// Configure marked for safety + GFM
marked.setOptions({ gfm: true, breaks: false });

/** Extract headings from Markdown text for the Outline tab */
function extractOutline(md) {
  const lines = md.split('\n');
  const headings = [];
  for (const line of lines) {
    const m = line.match(/^(#{1,6})\s+(.+)/);
    if (m) {
      headings.push({ level: m[1].length, text: m[2].trim() });
    }
  }
  return headings;
}

function OutlineView({ content }) {
  const headings = useMemo(() => extractOutline(content || ''), [content]);

  if (headings.length === 0) {
    return (
      <div style={{ padding: '20px 0', textAlign: 'center', color: 'var(--color-dim)', fontSize: '12px' }}>
        No headings found
      </div>
    );
  }

  return (
    <nav>
      {headings.map((h, i) => (
        <div key={i} className={`outline-item h${h.level}`}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--color-dim)', flexShrink: 0 }}>
            {'#'.repeat(h.level)}
          </span>
          <span>{h.text}</span>
        </div>
      ))}
    </nav>
  );
}

/**
 * Split markdown into alternating text and infographic segments.
 *
 * Detects fenced blocks:
 *   ```infographic
 *   filename.infographic
 *   ```
 */
function splitMarkdown(content) {
  const segments = [];
  const RE = /^```infographic\n([\s\S]*?)\n```/gm;
  let last = 0;
  let match;
  while ((match = RE.exec(content)) !== null) {
    if (match.index > last) {
      segments.push({ type: 'md', text: content.slice(last, match.index) });
    }
    segments.push({ type: 'infographic', filename: match[1].trim() });
    last = match.index + match[0].length;
  }
  if (last < content.length) {
    segments.push({ type: 'md', text: content.slice(last) });
  }
  return segments;
}

function MarkdownPreview({ content, projectId }) {
  const segments = useMemo(() => splitMarkdown(content || ''), [content]);

  return (
    <div className="md-preview">
      {segments.map((seg, i) => {
        if (seg.type === 'infographic') {
          return (
            <EmbeddedInfographic
              key={i}
              filename={seg.filename}
              projectId={projectId}
            />
          );
        }
        const html = DOMPurify.sanitize(marked.parse(seg.text));
        // eslint-disable-next-line react/no-danger
        return <div key={i} dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </div>
  );
}

function ImagePreview({ src, alt }) {
  return (
    <div className="generated-image-preview">
      <img src={src} alt={alt} className="generated-image-preview-img" />
    </div>
  );
}

export default function PreviewPanel() {
  const [tab, setTab] = useState('preview'); // 'preview' | 'outline'

  const rightPanelMode = useStore(s => s.rightPanelMode);
  const openFiles    = useStore(s => s.openFiles);
  const activeFileId = useStore(s => s.activeFileId);

  const activeFile    = openFiles.find(f => f.id === activeFileId);
  const ext           = activeFile?.name?.split('.').pop()?.toLowerCase();
  const isMarkdown    = ext === 'md';
  const isMermaid     = ext === 'mermaid';
  const isManim       = ext === 'manim';
  const isChart       = ext === 'chart';
  const isStory       = ext === 'story';
  const isQr          = ext === 'qr';
  const isExcalidraw  = ext === 'excalidraw';
  const isDrawio      = ext === 'drawio';
  const isRslides     = ext === 'rslides';
  const isLottie      = ext === 'lottie';
  const isMapvideo    = ext === 'mapvideo';
  const isTimeline    = ext === 'timeline';
  const isReveal      = ext === 'reveal';
  const isImageAsset  = ext === 'image';
  const isBinaryImage = ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext);
  const content       = activeFile?.content ?? '';
  const imageAsset    = isImageAsset ? parseImageAsset(content, activeFile?.name) : null;
  const latestImage   = getLatestGeneratedImage(imageAsset);
  const previewSrc    = isBinaryImage && activeFile
    ? getProjectFileUrl(activeFile.projectId, activeFile.name)
    : latestImage && activeFile
      ? getProjectFileUrl(activeFile.projectId, latestImage.name)
      : null;

  // Panel title & tab controls vary by file type
  const panelTitle = isMarkdown    ? 'Preview'
    : isMermaid    ? 'Diagram'
    : isManim      ? 'Animation'
    : isChart      ? 'Chart'
    : isStory      ? 'Story'
    : isQr         ? 'QR Code'
    : isExcalidraw ? 'Canvas'
    : isDrawio     ? 'Diagram'
    : isTimeline   ? 'Timeline'
    : isMapvideo   ? 'Map Animation'
    : isRslides    ? 'Slides'
    : isReveal     ? 'Slides'
    : isLottie     ? 'Animation'
    : isImageAsset || isBinaryImage ? 'Image'
    : 'Panel';

  if (rightPanelMode === 'assets') {
    return <AssetPanel />;
  }

  return (
    <aside className="preview-panel">
      <div className="preview-header">
        <span className="preview-title">{panelTitle}</span>

        {/* Markdown gets Render + Outline tabs */}
        {isMarkdown && (
          <div className="preview-tabs">
            <button
              className={`preview-tab-btn${tab === 'preview' ? ' active' : ''}`}
              onClick={() => setTab('preview')}
            >
              Render
            </button>
            <button
              className={`preview-tab-btn${tab === 'outline' ? ' active' : ''}`}
              onClick={() => setTab('outline')}
            >
              Outline
            </button>
          </div>
        )}

        {/* Export menu — shown whenever a file is open */}
        {activeFile && ext && !isStory && (
          <ExportMenu
            ext={ext}
            content={content}
            filename={activeFile.name}
            projectId={activeFile.projectId}
          />
        )}
      </div>

      <div className="preview-body">
        {!activeFile ? (
          <div style={{ color: 'var(--color-dim)', fontSize: '12px', paddingTop: '20px', textAlign: 'center' }}>
            Open a file to see its preview
          </div>

        ) : isMermaid ? (
          <MermaidPreview content={content} />

        ) : isMapvideo ? (
          <MapvideoPreview content={content} />

        ) : isManim ? (
          <ManimPreview content={content} />

        ) : isChart ? (
          <ChartPreview content={content} />

        ) : isStory ? (
          <StoryPreview content={content} />

        ) : isQr ? (
          <QrPreview content={content} />

        ) : isTimeline ? (
          <TimelinePreview content={content} />

        ) : isReveal ? (
          <RevealPreview content={content} />

        ) : isLottie ? (
          <LottiePreview content={content} />

        ) : isRslides ? (
          <div style={{ color: 'var(--color-dim)', fontSize: '12px', paddingTop: '20px', textAlign: 'center' }}>
            Editing in the slide canvas on the left.<br />Use the export menu above to download as PDF, PowerPoint, or PNG.
          </div>

        ) : ext === 'infographic' ? (
          <div style={{ color: 'var(--color-dim)', fontSize: '12px', paddingTop: '20px', textAlign: 'center', lineHeight: 1.6 }}>
            Editing in the canvas on the left.<br />Use the export menu above to download as PNG.
          </div>

        ) : isExcalidraw ? (
          <div style={{ color: 'var(--color-dim)', fontSize: '12px', paddingTop: '20px', textAlign: 'center' }}>
            Editing in the canvas on the left.
          </div>

        ) : isDrawio ? (
          <div style={{ color: 'var(--color-dim)', fontSize: '12px', paddingTop: '20px', textAlign: 'center' }}>
            Editing in the diagram on the left.
          </div>

        ) : isMarkdown ? (
          tab === 'outline'
            ? <OutlineView content={content} />
            : <MarkdownPreview content={content} projectId={activeFile.projectId} />

        ) : (isImageAsset || isBinaryImage) && previewSrc ? (
          <ImagePreview
            src={previewSrc}
            alt={activeFile?.name || 'Generated image'}
          />

        ) : (
          <div style={{ color: 'var(--color-dim)', fontSize: '12px', paddingTop: '20px', textAlign: 'center' }}>
            No preview for <code>.{ext}</code> files yet.
          </div>
        )}
      </div>
    </aside>
  );
}
