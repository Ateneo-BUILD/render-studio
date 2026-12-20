import { useState, useCallback, useMemo } from 'react';
import {
  FileText, GitBranch, Network, Clock, QrCode,
  Pencil as PencilIcon, Share2, Plus, Trash2, Play,
  File, BookOpen, Clapperboard, BarChart2, Layers, Image as ImageIcon, Presentation, Globe, Database,
  Folder, FolderOpen, ChevronRight, ChevronDown, RefreshCw, Film,
} from '../../icons.jsx';
import useStore from '../../store/index.js';
import Dialog from '../common/Dialog.jsx';
import ContextMenu from '../common/ContextMenu.jsx';

// File type → icon mapping
const FILE_TYPE_ICONS = {
  md:         () => <FileText size={13} className="file-icon md" />,
  tex:        () => <BookOpen size={13} className="file-icon tex" />,
  mermaid:    () => <GitBranch size={13} className="file-icon mermaid" />,
  mindmap:    () => <Network size={13} className="file-icon mindmap" />,
  timeline:   () => <Clock size={13} className="file-icon timeline" />,
  excalidraw: () => <PencilIcon size={13} className="file-icon excalidraw-file" />,
  reveal:     () => <Play size={13} className="file-icon reveal" />,
  drawio:     () => <Share2 size={13} className="file-icon drawio" />,
  qr:         () => <QrCode size={13} className="file-icon qr" />,
  manim:      () => <Clapperboard size={13} className="file-icon manim" />,
  chart:      () => <BarChart2 size={13} className="file-icon chart" />,
  story:      () => <Film size={13} className="file-icon chart" />,
  notebook:   () => <Layers   size={13} className="file-icon notebook" />,
  image:      () => <ImageIcon size={13} className="file-icon image" />,
  rslides:    () => <Presentation size={13} className="file-icon rslides" />,
  mapvideo:   () => <Globe size={13} className="file-icon mapvideo" />,
  lottie:     () => <Play size={13} className="file-icon reveal" />,
  theatre:    () => <Clapperboard size={13} className="file-icon manim" />,
  vidboard:   () => <Film size={13} className="file-icon manim" />,
  mp4:        () => <Film size={13} className="file-icon image" />,
  infographic: () => <Layers   size={13} className="file-icon notebook" />,
  datasource:  () => <Database size={13} className="file-icon chart" />,
  png:        () => <ImageIcon size={13} className="file-icon image" />,
  jpg:        () => <ImageIcon size={13} className="file-icon image" />,
  jpeg:       () => <ImageIcon size={13} className="file-icon image" />,
  webp:       () => <ImageIcon size={13} className="file-icon image" />,
  gif:        () => <ImageIcon size={13} className="file-icon image" />,
};

function fileIcon(type) {
  return FILE_TYPE_ICONS[type]?.() ?? <File size={13} className="file-icon" />;
}

const FILE_TYPES = [
  { ext: 'story',      label: 'Story (explainer)' },
  { ext: 'vidboard',   label: 'Video Board (AI clips)' },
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

/** Group projectFiles into { '': [...rootFiles], 'folder': [...], 'a/b': [...] } */
function groupByFolder(files) {
  const groups = {};
  for (const file of files) {
    const parts = file.name.split('/');
    const folder = parts.length > 1 ? parts.slice(0, -1).join('/') : '';
    if (!groups[folder]) groups[folder] = [];
    groups[folder].push(file);
  }
  return groups;
}

/** Render a single file row */
function FileRow({ file, projectId, activeFileId, openFiles, onOpen, onDelete, onCtx, indent = 0 }) {
  const fileId = `${projectId}/${file.name}`;
  const isActive = activeFileId === fileId;
  const isDirty = openFiles.find(f => f.id === fileId)?.isDirty;
  const baseName = file.name.split('/').pop();

  return (
    <div
      className={`file-row${isActive ? ' active' : ''}`}
      style={{ paddingLeft: `${22 + indent * 12}px` }}
      onClick={() => onOpen(projectId, file.name)}
      onContextMenu={(e) => onCtx(e, file.name)}
    >
      {fileIcon(file.type)}
      <span className="file-name" title={file.name}>{baseName}</span>
      {isDirty && <span className="file-dirty" title="Unsaved changes" />}
      <span className="file-actions">
        <button
          className="sidebar-icon-btn"
          style={{ padding: '2px' }}
          title="Delete file"
          onClick={(e) => { e.stopPropagation(); onDelete(file.name); }}
        >
          <Trash2 size={10} />
        </button>
      </span>
    </div>
  );
}

export default function FileTree({ projectId }) {
  const projectFiles = useStore(s => s.projectFiles);
  const openFiles    = useStore(s => s.openFiles);
  const activeFileId = useStore(s => s.activeFileId);
  const openFile            = useStore(s => s.openFile);
  const createFile          = useStore(s => s.createFile);
  const deleteFile          = useStore(s => s.deleteFile);
  const refreshProjectFiles = useStore(s => s.refreshProjectFiles);

  const [showNew, setShowNew]         = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [newFileType, setNewFileType] = useState('md');
  const [ctxMenu, setCtxMenu]         = useState(null);
  const [confirmDel, setConfirmDel]   = useState(null);
  const [refreshing, setRefreshing]   = useState(false);
  // Track collapsed folders: Set of folder paths
  const [collapsed, setCollapsed]     = useState(new Set());

  const handleCreate = useCallback(async () => {
    let name = newFileName.trim();
    if (!name) return;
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

  const toggleFolder = useCallback((folder) => {
    setCollapsed(prev => {
      const next = new Set(prev);
      next.has(folder) ? next.delete(folder) : next.add(folder);
      return next;
    });
  }, []);

  const grouped = useMemo(() => groupByFolder(projectFiles), [projectFiles]);

  // Render order: root files first, then folders sorted alphabetically
  const rootFiles = grouped[''] ?? [];
  const folders = Object.keys(grouped).filter(k => k !== '').sort();

  return (
    <>
      {/* ── File list header ─────────────────────────────────────────── */}
      <div className="sidebar-header" style={{ paddingLeft: '22px' }}>
        <span className="sidebar-title" style={{ opacity: 0.6 }}>Files</span>
        <button
          className="sidebar-icon-btn"
          title="Rescan Drive for new files in subfolders"
          disabled={refreshing}
          onClick={async () => {
            setRefreshing(true);
            await refreshProjectFiles(projectId);
            setRefreshing(false);
          }}
          style={{ opacity: refreshing ? 0.4 : undefined }}
        >
          <RefreshCw size={11} style={refreshing ? { animation: 'spin 1s linear infinite' } : undefined} />
        </button>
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
        <>
          {/* Root-level files */}
          {rootFiles.map(file => (
            <FileRow
              key={file.name}
              file={file}
              projectId={projectId}
              activeFileId={activeFileId}
              openFiles={openFiles}
              onOpen={openFile}
              onDelete={setConfirmDel}
              onCtx={openCtx}
              indent={0}
            />
          ))}

          {/* Subfolders */}
          {folders.map(folder => {
            const isCollapsed = collapsed.has(folder);
            const folderLabel = folder.split('/').pop();
            const depth = folder.split('/').length - 1;
            return (
              <div key={folder}>
                {/* Folder header row */}
                <div
                  className="file-row folder-row"
                  style={{ paddingLeft: `${22 + depth * 12}px`, cursor: 'pointer', opacity: 0.85 }}
                  onClick={() => toggleFolder(folder)}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 1, minWidth: 0 }}>
                    {isCollapsed
                      ? <ChevronRight size={11} style={{ flexShrink: 0 }} />
                      : <ChevronDown  size={11} style={{ flexShrink: 0 }} />
                    }
                    {isCollapsed
                      ? <Folder     size={13} className="file-icon" style={{ flexShrink: 0 }} />
                      : <FolderOpen size={13} className="file-icon" style={{ flexShrink: 0 }} />
                    }
                    <span className="file-name" style={{ fontStyle: 'italic' }}>{folderLabel}</span>
                  </span>
                </div>

                {/* Files inside folder */}
                {!isCollapsed && grouped[folder].map(file => (
                  <FileRow
                    key={file.name}
                    file={file}
                    projectId={projectId}
                    activeFileId={activeFileId}
                    openFiles={openFiles}
                    onOpen={openFile}
                    onDelete={setConfirmDel}
                    onCtx={openCtx}
                    indent={depth + 1}
                  />
                ))}
              </div>
            );
          })}
        </>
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
            placeholder="Filename or path (e.g. sketches/notes)"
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
            Include a <code>/</code> to create in a subfolder (e.g. <code>sketches/drawing</code>).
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
