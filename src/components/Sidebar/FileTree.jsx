import { useState, useCallback } from 'react';
import {
  FileText, GitBranch, Network, Clock, QrCode,
  Pencil as PencilIcon, Share2, Plus, Trash2, Play,
  File, BookOpen, Clapperboard, BarChart2, Layers, Image as ImageIcon, Presentation, Globe, Database,
} from 'lucide-react';
import useStore from '../../store/index.js';
import Dialog from '../common/Dialog.jsx';
import ContextMenu from '../common/ContextMenu.jsx';

// File type → icon mapping
const FILE_TYPE_ICONS = {
  md:         (p) => <FileText size={13} className="file-icon md" />,
  tex:        (p) => <BookOpen size={13} className="file-icon tex" />,
  mermaid:    (p) => <GitBranch size={13} className="file-icon mermaid" />,
  mindmap:    (p) => <Network size={13} className="file-icon mindmap" />,
  timeline:   (p) => <Clock size={13} className="file-icon timeline" />,
  excalidraw: (p) => <PencilIcon size={13} className="file-icon excalidraw-file" />,
  reveal:     (p) => <Play size={13} className="file-icon reveal" />,
  drawio:     (p) => <Share2 size={13} className="file-icon drawio" />,
  qr:         (p) => <QrCode size={13} className="file-icon qr" />,
  manim:      (p) => <Clapperboard size={13} className="file-icon manim" />,
  chart:      (p) => <BarChart2 size={13} className="file-icon chart" />,
  notebook:   (p) => <Layers   size={13} className="file-icon notebook" />,
  image:      (p) => <ImageIcon size={13} className="file-icon image" />,
  rslides:    (p) => <Presentation size={13} className="file-icon rslides" />,
  mapvideo:   (p) => <Globe size={13} className="file-icon mapvideo" />,
  lottie:     (p) => <Play size={13} className="file-icon reveal" />,
  theatre:    (p) => <Clapperboard size={13} className="file-icon manim" />,
  infographic: (p) => <Layers   size={13} className="file-icon notebook" />,
  datasource:  (p) => <Database size={13} className="file-icon chart" />,
  png:        (p) => <ImageIcon size={13} className="file-icon image" />,
  jpg:        (p) => <ImageIcon size={13} className="file-icon image" />,
  jpeg:       (p) => <ImageIcon size={13} className="file-icon image" />,
  webp:       (p) => <ImageIcon size={13} className="file-icon image" />,
  gif:        (p) => <ImageIcon size={13} className="file-icon image" />,
};

function fileIcon(type) {
  return FILE_TYPE_ICONS[type]?.() ?? <File size={13} className="file-icon" />;
}

const FILE_TYPES = [
  { ext: 'infographic', label: 'Infographic' },
  { ext: 'rslides',    label: 'Slides' },
  { ext: 'chart',      label: 'Chart' },
  { ext: 'mapvideo',   label: 'Map Video' },
  { ext: 'md',         label: 'Markdown' },
  { ext: 'notebook',   label: 'Notebook' },
  { ext: 'timeline',   label: 'Timeline' },
  { ext: 'mermaid',    label: 'Mermaid' },
  { ext: 'mindmap',    label: 'Mindmap' },
  { ext: 'excalidraw', label: 'Whiteboard' },
  { ext: 'reveal',     label: 'Reveal' },
  { ext: 'drawio',     label: 'Draw.io' },
  { ext: 'qr',         label: 'QR Code' },
  { ext: 'theatre',    label: 'Animation' },
  { ext: 'lottie',    label: 'Lottie' },
  { ext: 'manim',      label: 'Manim' },
  { ext: 'image',      label: 'Image Asset' },
  { ext: 'tex',        label: 'LaTeX' },
];

export default function FileTree({ projectId }) {
  const projectFiles = useStore(s => s.projectFiles);
  const openFiles    = useStore(s => s.openFiles);
  const activeFileId = useStore(s => s.activeFileId);
  const openFile     = useStore(s => s.openFile);
  const createFile   = useStore(s => s.createFile);
  const deleteFile   = useStore(s => s.deleteFile);

  const [showNew, setShowNew]         = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [newFileType, setNewFileType] = useState('md');
  const [ctxMenu, setCtxMenu]         = useState(null); // { x, y, name }
  const [confirmDel, setConfirmDel]   = useState(null); // filename

  const handleCreate = useCallback(async () => {
    let name = newFileName.trim();
    if (!name) return;
    // Auto-append extension if missing
    if (!name.includes('.')) name = `${name}.${newFileType}`;
    await createFile(projectId, name);
    setShowNew(false);
    setNewFileName('');
    setNewFileType('md');
  }, [newFileName, newFileType, projectId, createFile]);

  const handleDelete = useCallback(async () => {
    if (!confirmDel) return;
    await deleteFile(projectId, confirmDel);
    setConfirmDel(null);
  }, [confirmDel, projectId, deleteFile]);

  const openCtx = useCallback((e, name) => {
    e.preventDefault();
    e.stopPropagation();
    setCtxMenu({ x: e.clientX, y: e.clientY, name });
  }, []);

  const isDirtyFile = (name) =>
    openFiles.find(f => f.id === `${projectId}/${name}`)?.isDirty;

  return (
    <>
      {/* ── File list header ─────────────────────────────────────────── */}
      <div className="sidebar-header" style={{ paddingLeft: '22px' }}>
        <span className="sidebar-title" style={{ opacity: 0.6 }}>Files</span>
        <button
          className="sidebar-icon-btn"
          title="New file"
          onClick={() => { setNewFileName(''); setNewFileType('md'); setShowNew(true); }}
        >
          <Plus size={12} />
        </button>
      </div>

      {/* ── Files ───────────────────────────────────────────────────── */}
      {projectFiles.length === 0 ? (
        <p style={{ padding: '8px 22px', fontSize: '11px', color: 'var(--color-dim)' }}>
          No files yet
        </p>
      ) : (
        projectFiles.map(file => {
          const fileId = `${projectId}/${file.name}`;
          const isActive = activeFileId === fileId;
          const dirty = isDirtyFile(file.name);
          return (
            <div
              key={file.name}
              className={`file-row${isActive ? ' active' : ''}`}
              onClick={() => openFile(projectId, file.name)}
              onContextMenu={(e) => openCtx(e, file.name)}
            >
              {fileIcon(file.type)}
              <span className="file-name" title={file.name}>{file.name}</span>
              {dirty && <span className="file-dirty" title="Unsaved changes" />}
              <span className="file-actions">
                <button
                  className="sidebar-icon-btn"
                  style={{ padding: '2px' }}
                  title="Delete file"
                  onClick={(e) => { e.stopPropagation(); setConfirmDel(file.name); }}
                >
                  <Trash2 size={10} />
                </button>
              </span>
            </div>
          );
        })
      )}

      {/* ── Context menu ────────────────────────────────────────────── */}
      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          onClose={() => setCtxMenu(null)}
          items={[
            {
              label: 'Open',
              icon: <FileText size={13} />,
              onClick: () => openFile(projectId, ctxMenu.name),
            },
            { separator: true },
            {
              label: 'Delete',
              icon: <Trash2 size={13} />,
              danger: true,
              onClick: () => setConfirmDel(ctxMenu.name),
            },
          ]}
        />
      )}

      {/* ── New file dialog ──────────────────────────────────────────── */}
      {showNew && (
        <Dialog
          title="New file"
          onClose={() => setShowNew(false)}
          footer={
            <>
              <button className="btn" onClick={() => setShowNew(false)}>Cancel</button>
              <button className="btn primary" onClick={handleCreate} disabled={!newFileName.trim()}>Create</button>
            </>
          }
        >
          <input
            className="dialog-input"
            placeholder="Filename (e.g. notes)"
            value={newFileName}
            onChange={(e) => setNewFileName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleCreate(); }}
            autoFocus
          />
          <div className="type-grid">
            {FILE_TYPES.map(({ ext, label }) => (
              <button
                key={ext}
                className={`type-chip${newFileType === ext ? ' active' : ''}`}
                onClick={() => setNewFileType(ext)}
              >
                .{ext}
                <br />
                <span style={{ fontWeight: 400, opacity: 0.8 }}>{label}</span>
              </button>
            ))}
          </div>
          <p style={{ fontSize: '11px', color: 'var(--color-dim)' }}>
            Extension <code>.{newFileType}</code> will be added automatically if omitted.
          </p>
        </Dialog>
      )}

      {/* ── Delete confirmation ──────────────────────────────────────── */}
      {confirmDel && (
        <Dialog
          title="Delete file?"
          onClose={() => setConfirmDel(null)}
          footer={
            <>
              <button className="btn" onClick={() => setConfirmDel(null)}>Cancel</button>
              <button className="btn danger" onClick={handleDelete}>Delete</button>
            </>
          }
        >
          <p style={{ color: 'var(--color-muted)', fontSize: '13px', lineHeight: 1.6 }}>
            Delete <strong>{confirmDel}</strong>? This cannot be undone.
          </p>
        </Dialog>
      )}
    </>
  );
}
