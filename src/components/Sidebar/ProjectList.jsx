import { useState, useCallback } from 'react';
import { ChevronRight, Plus, Pencil, Trash2, FolderOpen, LayoutGrid, Download } from '../../icons.jsx';
import useStore from '../../store/index.js';
import Dialog from '../common/Dialog.jsx';
import ContextMenu from '../common/ContextMenu.jsx';
import FileTree from './FileTree.jsx';

export default function ProjectList() {
  const projects = useStore(s => s.projects);
  const projectsStatus = useStore(s => s.projectsStatus);
  const activeProjectId = useStore(s => s.activeProjectId);
  const createProject = useStore(s => s.createProject);
  const renameProject = useStore(s => s.renameProject);
  const deleteProject = useStore(s => s.deleteProject);
  const openProject = useStore(s => s.openProject);
  const goHome      = useCallback(() => useStore.setState({ activeProjectId: null, activeFileId: null, projectFiles: [] }), []);

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState(null); // { id, currentName }
  const [renameName, setRenameName] = useState('');
  const [ctxMenu, setCtxMenu] = useState(null); // { x, y, projectId }
  const [confirmDelete, setConfirmDelete] = useState(null); // projectId

  const handleCreate = useCallback(async () => {
    if (!newName.trim()) return;
    await createProject(newName.trim());
    setNewName('');
    setShowCreate(false);
  }, [newName, createProject]);

  const handleRename = useCallback(async () => {
    if (!renameName.trim() || !renaming) return;
    await renameProject(renaming.id, renameName.trim());
    setRenaming(null);
  }, [renameName, renaming, renameProject]);

  const handleDelete = useCallback(async () => {
    if (!confirmDelete) return;
    await deleteProject(confirmDelete);
    setConfirmDelete(null);
  }, [confirmDelete, deleteProject]);

  const openCtxMenu = useCallback((e, id) => {
    e.preventDefault();
    e.stopPropagation();
    setCtxMenu({ x: e.clientX, y: e.clientY, projectId: id });
  }, []);

  return (
    <>
      {/* ── Section header ───────────────────────────────────────────── */}
      <div className="sidebar-header">
        <span className="sidebar-title">Projects</span>
        {activeProjectId && (
          <button
            className="sidebar-icon-btn"
            title="Back to gallery"
            onClick={goHome}
          >
            <LayoutGrid size={13} />
          </button>
        )}
        <button
          className="sidebar-icon-btn"
          title="New project"
          onClick={() => { setNewName(''); setShowCreate(true); }}
        >
          <Plus size={13} />
        </button>
      </div>

      {/* ── List ────────────────────────────────────────────────────── */}
      <div className="sidebar-scroll">
        {projectsStatus === 'loading' && projects.length === 0 && (
          <p style={{ padding: '12px', fontSize: '12px', color: 'var(--color-dim)' }}>
            Loading…
          </p>
        )}

        {projectsStatus === 'idle' && projects.length === 0 && (
          <div className="empty-state" style={{ padding: '20px 14px' }}>
            <FolderOpen size={28} strokeWidth={1.5} />
            <h3>No projects yet</h3>
            <p>Click <strong>+</strong> to create your first project.</p>
          </div>
        )}

        {projects.map(project => {
          const isActive = project.id === activeProjectId;
          return (
            <div key={project.id}>
              <div
                className={`project-row${isActive ? ' active' : ''}`}
                onClick={() => isActive ? goHome() : openProject(project.id, false)}
                onContextMenu={(e) => openCtxMenu(e, project.id)}
              >
                <span className={`project-chevron${isActive ? ' open' : ''}`}>
                  <ChevronRight size={11} />
                </span>
                <span className="project-dot" />
                <span className="project-name" title={project.name}>{project.name}</span>
                <span className="project-actions">
                  <button
                    className="sidebar-icon-btn"
                    title="Rename"
                    onClick={(e) => { e.stopPropagation(); setRenameName(project.name); setRenaming({ id: project.id }); }}
                  >
                    <Pencil size={11} />
                  </button>
                </span>
              </div>

              {/* Inline file tree when project is active */}
              {isActive && <FileTree projectId={project.id} />}
            </div>
          );
        })}
      </div>

      {/* ── Context menu ────────────────────────────────────────────── */}
      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          onClose={() => setCtxMenu(null)}
          items={[
            {
              label: 'Open',
              icon: <FolderOpen size={13} />,
              onClick: () => openProject(ctxMenu.projectId, false),
            },
            {
              label: 'Rename',
              icon: <Pencil size={13} />,
              onClick: () => {
                const p = projects.find(x => x.id === ctxMenu.projectId);
                setRenameName(p?.name ?? '');
                setRenaming({ id: ctxMenu.projectId });
              },
            },
            {
              label: 'Download as .zip',
              icon: <Download size={13} />,
              onClick: () => { window.location.href = `/api/projects/${encodeURIComponent(ctxMenu.projectId)}/export.zip`; },
            },
            { separator: true },
            {
              label: 'Delete project',
              icon: <Trash2 size={13} />,
              danger: true,
              onClick: () => setConfirmDelete(ctxMenu.projectId),
            },
          ]}
        />
      )}

      {/* ── Create dialog ────────────────────────────────────────────── */}
      {showCreate && (
        <Dialog
          title="New project"
          onClose={() => setShowCreate(false)}
          footer={
            <>
              <button className="btn" onClick={() => setShowCreate(false)}>Cancel</button>
              <button className="btn primary" onClick={handleCreate} disabled={!newName.trim()}>Create</button>
            </>
          }
        >
          <input
            className="dialog-input"
            placeholder="Project name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleCreate(); }}
            autoFocus
          />
        </Dialog>
      )}

      {/* ── Rename dialog ────────────────────────────────────────────── */}
      {renaming && (
        <Dialog
          title="Rename project"
          onClose={() => setRenaming(null)}
          footer={
            <>
              <button className="btn" onClick={() => setRenaming(null)}>Cancel</button>
              <button className="btn primary" onClick={handleRename} disabled={!renameName.trim()}>Rename</button>
            </>
          }
        >
          <input
            className="dialog-input"
            value={renameName}
            onChange={(e) => setRenameName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleRename(); }}
            autoFocus
          />
        </Dialog>
      )}

      {/* ── Delete confirmation ──────────────────────────────────────── */}
      {confirmDelete && (
        <Dialog
          title="Delete project?"
          onClose={() => setConfirmDelete(null)}
          footer={
            <>
              <button className="btn" onClick={() => setConfirmDelete(null)}>Cancel</button>
              <button className="btn danger" onClick={handleDelete}>Delete</button>
            </>
          }
        >
          <p style={{ color: 'var(--color-muted)', fontSize: '13px', lineHeight: 1.6 }}>
            This will permanently delete the project and all its files. This cannot be undone.
          </p>
        </Dialog>
      )}
    </>
  );
}
