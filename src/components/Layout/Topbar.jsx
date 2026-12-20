import { useCallback, useEffect, useRef, useState } from 'react';
import { Database, Sun, Moon, Save, Image as ImageIcon, LogOut, Upload, User, LayoutGrid, Home, Share2, Download, Play, FileInput } from '../../icons.jsx';
import useStore from '../../store/index.js';
import Dialog from '../common/Dialog.jsx';
import ShareDialog from '../Share/ShareDialog.jsx';
import { getImageGenStatus, migrateLocalProjects } from '../../api.js';

export default function Topbar() {
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const rightPanelMode = useStore((s) => s.rightPanelMode);
  const setRightPanelMode = useStore((s) => s.setRightPanelMode);
  const activeProjectId = useStore((s) => s.activeProjectId);
  const projects = useStore((s) => s.projects);
  const activeFileId = useStore((s) => s.activeFileId);
  const openFiles = useStore((s) => s.openFiles);
  const saveFile = useStore((s) => s.saveFile);
  const user = useStore((s) => s.user);
  const storeLogout = useStore((s) => s.logout);
  const activeTool = useStore((s) => s.activeTool);
  const setActiveTool = useStore((s) => s.setActiveTool);

  const createFile = useStore((s) => s.createFile);

  const [shareOpen, setShareOpen] = useState(false);
  const [imagesOpen, setImagesOpen] = useState(false);
  const [imageStatus, setImageStatus] = useState({ configured: false, provider: 'gemini', model: '' });
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [migrateOpen, setMigrateOpen] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [migrateResults, setMigrateResults] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importStatus, setImportStatus] = useState('idle'); // idle | loading | error
  const [importError, setImportError] = useState('');
  const importFileRef = useRef(null);

  const userMenuRef = useRef(null);

  const activeProject = projects.find((p) => p.id === activeProjectId);
  const activeFile = openFiles.find((f) => f.id === activeFileId);
  const isDirty = activeFile?.isDirty;

  const activeExt = activeFile?.name?.split('.').pop()?.toLowerCase();
  const isRenderable = ['manim', 'mapvideo'].includes(activeExt);
  const isExportable = ['md', 'mermaid', 'chart', 'qr', 'timeline', 'reveal', 'rslides', 'notebook', 'lottie', 'infographic'].includes(activeExt);
  const showExportBtn = activeFile && (isRenderable || isExportable);

  const loadImageStatus = useCallback(async () => {
    try {
      setImageStatus(await getImageGenStatus());
    } catch {
      setImageStatus({ configured: false, provider: 'gemini', model: '' });
    }
  }, []);

  useEffect(() => {
    loadImageStatus();
  }, [loadImageStatus]);

  // Close user menu when clicking outside
  useEffect(() => {
    if (!userMenuOpen) return;
    function handleClickOutside(e) {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [userMenuOpen]);

  const handleMigrate = async () => {
    setMigrating(true);
    setMigrateResults(null);
    try {
      const result = await migrateLocalProjects();
      setMigrateResults(result);
    } catch (e) {
      setMigrateResults({ error: e.message });
    } finally {
      setMigrating(false);
    }
  };

  const goHome = useCallback(() => {
    useStore.setState({ activeProjectId: null, activeFileId: null, projectFiles: [] });
  }, []);

  const handleImportFile = useCallback(async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!activeProjectId) {
      setImportStatus('error');
      setImportError('Open a project first before importing.');
      return;
    }

    setImportStatus('loading');
    setImportError('');

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/import/pptx', {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        body: formData,
      });
      const data = await res.json();

      if (!res.ok || data.error) {
        throw new Error(data.error || `Server error ${res.status}`);
      }

      // Derive a .rslides filename from the uploaded file name
      const baseName = file.name.replace(/\.pptx$/i, '');
      const rsName   = `${baseName}.rslides`;

      await createFile(activeProjectId, rsName, JSON.stringify(data, null, 2) + '\n');
      setImportOpen(false);
      setImportStatus('idle');
    } catch (err) {
      setImportError(err.message);
      setImportStatus('error');
    }

    // Reset file input so the same file can be re-selected if needed
    if (importFileRef.current) importFileRef.current.value = '';
  }, [activeProjectId, createFile]);

  return (
    <header className="topbar">
      <div className="topbar-logo">
        <span className="topbar-logo-mark" aria-hidden="true" />
        Render Studio
      </div>

      <button
        className="topbar-icon-btn"
        onClick={goHome}
        title="Home"
        style={{ marginLeft: 4 }}
      >
        <Home size={15} />
      </button>

      {activeProject && (
        <nav className="topbar-breadcrumb">
          <span className="sep">/</span>
          <strong>{activeProject.name}</strong>
          {activeFile && (
            <>
              <span className="sep">/</span>
              <span>{activeFile.name}</span>
            </>
          )}
        </nav>
      )}

      <span className="topbar-spacer" />

      <button
        className={`topbar-btn${activeTool === 'data' ? ' primary' : ''}`}
        onClick={() => setActiveTool(activeTool === 'data' ? null : 'data')}
        title="ATLAS (formerly PH Data Commons), live feeds and your own data"
      >
        <Database size={13} />
        Data
      </button>

      {isDirty && (
        <button
          className="topbar-btn"
          onClick={() => saveFile(activeFileId)}
          title="Save (⌘S)"
        >
          <Save size={13} />
          Save
        </button>
      )}

      {showExportBtn && (
        <button
          className={`topbar-btn${isRenderable ? ' render' : ''}`}
          onClick={() => setRightPanelMode('preview')}
          title={isRenderable ? 'Open render panel' : 'Open export panel'}
        >
          {isRenderable
            ? <Play size={12} fill="currentColor" />
            : <Download size={12} />
          }
          {isRenderable ? 'Render' : 'Export'}
        </button>
      )}

      <button
        className="topbar-btn"
        onClick={() => { setImportOpen(true); setImportStatus('idle'); setImportError(''); }}
        title="Import a .pptx file as an editable slide deck"
      >
        <FileInput size={13} />
        Import
      </button>

      {activeFile && (
        <button
          className="topbar-btn"
          onClick={() => setShareOpen(true)}
          title="Share file"
        >
          <Share2 size={13} />
          Share
        </button>
      )}

      <button
        className={`topbar-icon-btn${rightPanelMode === 'assets' ? ' active' : ''}`}
        onClick={() => setRightPanelMode(rightPanelMode === 'assets' ? 'preview' : 'assets')}
        title="Asset Panel"
      >
        <LayoutGrid size={15} />
      </button>

      <button
        className="topbar-btn"
        onClick={() => { setImagesOpen(true); loadImageStatus(); }}
        title="Native image generation"
      >
        <ImageIcon size={13} />
        Images
      </button>

      <button
        className="topbar-btn"
        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
        {theme === 'dark' ? 'Light' : 'Dark'}
      </button>

      {/* User avatar + dropdown */}
      {user && (
        <div className="topbar-user" ref={userMenuRef}>
          <button
            className="topbar-avatar-btn"
            onClick={() => setUserMenuOpen((v) => !v)}
            title={user.email}
          >
            {user.picture
              ? <img src={user.picture} alt={user.name} className="topbar-avatar" referrerPolicy="no-referrer" />
              : <User size={16} />
            }
          </button>

          {userMenuOpen && (
            <div className="topbar-user-menu">
              <div className="topbar-user-info">
                <strong>{user.name}</strong>
                <span>{user.email}</span>
              </div>
              <hr className="topbar-menu-divider" />
              <button
                className="topbar-menu-item"
                onClick={() => { setUserMenuOpen(false); setMigrateOpen(true); setMigrateResults(null); }}
              >
                <Upload size={13} />
                Migrate Local Projects
              </button>
              <button
                className="topbar-menu-item danger"
                onClick={storeLogout}
              >
                <LogOut size={13} />
                Sign Out
              </button>
            </div>
          )}
        </div>
      )}

      {/* PPTX Import dialog */}
      {importOpen && (
        <Dialog
          title="Import PowerPoint"
          onClose={() => { setImportOpen(false); setImportStatus('idle'); setImportError(''); }}
          footer={(
            <button
              className="topbar-btn"
              onClick={() => { setImportOpen(false); setImportStatus('idle'); setImportError(''); }}
            >
              Close
            </button>
          )}
        >
          <div style={{ display: 'grid', gap: '16px', minWidth: '380px', maxWidth: '460px' }}>
            <p style={{ fontSize: '13px', color: 'var(--color-muted)', margin: 0, lineHeight: 1.55 }}>
              Upload a <code>.pptx</code> file to import it as an editable slide deck.
              Text, colors, shapes, images, and layout are fully preserved. Animations, gradients, charts, and SmartArt are stripped — everything else is editable.
            </p>

            {importStatus !== 'loading' && (
              <label
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  gap: 8, padding: '28px 20px', border: '2px dashed var(--color-border)',
                  borderRadius: 'var(--r-md)', cursor: 'pointer',
                  background: 'var(--color-surface)', transition: 'border-color 0.15s',
                }}
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f && /\.pptx$/i.test(f.name)) {
                    handleImportFile({ target: { files: [f] } });
                  }
                }}
              >
                <FileInput size={28} strokeWidth={1.4} style={{ color: 'var(--color-dim)' }} />
                <span style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                  Click to choose or drop a <strong>.pptx</strong> file
                </span>
                <input
                  ref={importFileRef}
                  type="file"
                  accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                  style={{ display: 'none' }}
                  onChange={handleImportFile}
                />
              </label>
            )}

            {importStatus === 'loading' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '20px 0', color: 'var(--color-muted)', fontSize: 13 }}>
                <span style={{ animation: 'spin 1s linear infinite', display: 'inline-block' }}>⟳</span>
                Converting… this takes a few seconds
              </div>
            )}

            {importStatus === 'error' && (
              <div style={{ fontSize: 12, color: 'var(--color-danger)', background: 'var(--color-danger-soft)', padding: '10px 12px', borderRadius: 'var(--r-sm)' }}>
                {importError}
              </div>
            )}
          </div>
        </Dialog>
      )}

      {/* Share dialog */}
      {shareOpen && activeFileId && (
        <ShareDialog fileId={activeFileId} onClose={() => setShareOpen(false)} />
      )}

      {/* Image generation info dialog */}
      {imagesOpen && (
        <Dialog
          title="Image Generation"
          onClose={() => setImagesOpen(false)}
          footer={(
            <button className="topbar-btn" onClick={loadImageStatus} type="button">
              Refresh
            </button>
          )}
        >
          <div style={{ display: 'grid', gap: '12px', minWidth: '420px' }}>
            <div style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
              Create a new <code>.image</code> file, write a prompt, and Render Studio will save generated images directly into the project.
            </div>
            <div style={{ fontSize: '12px', color: 'var(--color-dim)' }}>
              Status: {imageStatus.configured ? 'Ready' : 'Server key missing'}
            </div>
            {!imageStatus.configured ? (
              <div style={{ display: 'grid', gap: '8px', fontSize: '12px', color: 'var(--color-muted)' }}>
                <div>Set <code>GEMINI_API_KEY</code> on the Render Studio server process.</div>
                <div>After that, create a new <code>.image</code> file and click Generate.</div>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '8px', fontSize: '12px', color: 'var(--color-muted)' }}>
                <div>Provider: <strong>{imageStatus.provider || 'gemini'}</strong></div>
                <div>Model: <strong>{imageStatus.model || 'Unknown'}</strong></div>
                <div>The generated output is saved as a normal project image file you can open and reuse.</div>
              </div>
            )}
          </div>
        </Dialog>
      )}

      {/* Migration dialog */}
      {migrateOpen && (
        <Dialog
          title="Migrate Local Projects to Google Drive"
          onClose={() => { setMigrateOpen(false); setMigrateResults(null); }}
          footer={(
            <>
              <button className="topbar-btn" onClick={() => { setMigrateOpen(false); setMigrateResults(null); }}>
                Close
              </button>
              {!migrateResults && (
                <button
                  className="topbar-btn primary"
                  disabled={migrating}
                  onClick={handleMigrate}
                >
                  {migrating ? 'Uploading…' : 'Upload All to Drive'}
                </button>
              )}
            </>
          )}
        >
          <div style={{ display: 'grid', gap: '12px', minWidth: '400px' }}>
            {!migrateResults && !migrating && (
              <p style={{ fontSize: '13px', color: 'var(--color-muted)', margin: 0 }}>
                This will upload all projects from <code>~/.render-studio/projects/</code> to your
                Google Drive under <strong>Render Studio/</strong>. The local files will not be deleted.
              </p>
            )}
            {migrating && (
              <p style={{ fontSize: '13px', color: 'var(--color-muted)', margin: 0 }}>
                Uploading… this may take a while for large projects.
              </p>
            )}
            {migrateResults && !migrateResults.error && (
              <div style={{ display: 'grid', gap: '6px' }}>
                <p style={{ fontSize: '13px', color: 'var(--color-muted)', margin: 0 }}>
                  Migrated {migrateResults.migrated?.filter((r) => r.ok).length ?? 0} of {migrateResults.total ?? 0} projects.
                </p>
                {migrateResults.migrated?.map((r) => (
                  <div key={r.localId} style={{ fontSize: '12px', display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span style={{ color: r.ok ? 'var(--green)' : 'var(--color-danger)' }}>
                      {r.ok ? '✓' : '✗'}
                    </span>
                    <span style={{ color: 'var(--color-text)' }}>{r.name}</span>
                    {!r.ok && <span style={{ color: 'var(--color-danger)', fontSize: '11px' }}>{r.error}</span>}
                  </div>
                ))}
              </div>
            )}
            {migrateResults?.error && (
              <p style={{ fontSize: '13px', color: 'var(--color-danger)', margin: 0 }}>
                Migration failed: {migrateResults.error}
              </p>
            )}
          </div>
        </Dialog>
      )}
    </header>
  );
}
