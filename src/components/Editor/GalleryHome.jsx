/**
 * GalleryHome — shown when no file is open.
 * Displays use-case cards that create pre-populated template files.
 */

import { useState, useCallback } from 'react';
import {
  Plane, Truck, Globe, Map, BarChart2, GitBranch, BookOpen,
  LayoutDashboard, Clock, Rocket, TrendingUp, Clapperboard,
} from 'lucide-react';
import useStore from '../../store/index.js';
import { GALLERY_ITEMS, applyBrandToContent } from '../../utils/galleryItems.js';

const GALLERY_ICONS = {
  Plane, Truck, Globe, Map, BarChart2, GitBranch, BookOpen,
  LayoutDashboard, Clock, Rocket, TrendingUp, Clapperboard,
};

// ── Component ─────────────────────────────────────────────────────────────────

export default function GalleryHome() {
  const [creating, setCreating] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const activeProjectId = useStore(s => s.activeProjectId);
  const projects        = useStore(s => s.projects);
  const createProject   = useStore(s => s.createProject);
  const createFile      = useStore(s => s.createFile);
  const updateFileContent = useStore(s => s.updateFileContent);
  const saveFile        = useStore(s => s.saveFile);
  const openProject     = useStore(s => s.openProject);

  const projectBrand = projects.find(p => p.id === activeProjectId)?.brand ?? null;

  const handleUseTemplate = useCallback(async (item) => {
    setCreating(item.id);
    setErrorMsg('');
    try {
      let projectId = activeProjectId;

      // Ensure we have a project to put the file in
      if (!projectId) {
        if (projects.length > 0) {
          projectId = projects[0].id;
          await openProject(projectId, false);
        } else {
          await createProject('My Projects');
          projectId = useStore.getState().activeProjectId || useStore.getState().projects[0]?.id;
        }
      }
      if (!projectId) throw new Error('Could not find or create a project.');

      // Create file with gallery template content so it's available on first read
      const finalContent = applyBrandToContent(item, useStore.getState().projects.find(p => p.id === projectId)?.brand ?? null);
      await createFile(projectId, item.filename, finalContent);
    } catch (e) {
      setErrorMsg(e.message || 'Failed to create file.');
    } finally {
      setCreating(null);
    }
  }, [activeProjectId, projects, createProject, createFile, updateFileContent, saveFile, openProject]);

  const mapItems   = GALLERY_ITEMS.filter(i => i.category === 'Map Video');
  const slideItems = GALLERY_ITEMS.filter(i => i.category === 'Animated Slides');
  const otherItems = GALLERY_ITEMS.filter(i => i.category !== 'Map Video' && i.category !== 'Animated Slides');

  return (
    <div className="gallery-home">
      {/* Header */}
      <div className="gallery-header">
        <div className="gallery-logo-mark">
          <svg width="44" height="44" viewBox="0 0 32 32" fill="none">
            <circle cx="16" cy="16" r="14" stroke="url(#gl1)" strokeWidth="2.5"/>
            <path d="M7 16 Q10 9 16 16 Q22 23 25 16" stroke="url(#gl1)" strokeWidth="2.5"
                  strokeLinecap="round" fill="none"/>
            <defs>
              <linearGradient id="gl1" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
                <stop stopColor="#2563eb"/>
                <stop offset="1" stopColor="#06b6d4"/>
              </linearGradient>
            </defs>
          </svg>
        </div>
        <div>
          <h1 className="gallery-title">Render Studio</h1>
          <p className="gallery-tagline">Turn data and diagrams into animated video — without writing a line of script.</p>
        </div>
      </div>

      {errorMsg && <div className="gallery-error">{errorMsg}</div>}

      {/* Animated Maps section */}
      <div className="gallery-section">
        <div className="gallery-section-header">
          <span className="gallery-section-label" style={{ color: '#06b6d4' }}>Animated Maps</span>
          <span className="gallery-section-hint">Renders to GIF or MP4 via Manim</span>
        </div>
        <div className="gallery-grid">
          {mapItems.map(item => (
            <GalleryCard
              key={item.id}
              item={item}
              creating={creating}
              onUse={handleUseTemplate}
            />
          ))}
        </div>
      </div>

      {/* Animated Slides section */}
      <div className="gallery-section">
        <div className="gallery-section-header">
          <span className="gallery-section-label" style={{ color: 'var(--cyan)' }}>Animated Slides</span>
          <span className="gallery-section-hint">Click-to-reveal entrance animations · Present in browser</span>
        </div>
        <div className="gallery-grid">
          {slideItems.map(item => (
            <GalleryCard
              key={item.id}
              item={item}
              creating={creating}
              onUse={handleUseTemplate}
            />
          ))}
        </div>
      </div>

      {/* Charts, Diagrams, Notebooks section */}
      <div className="gallery-section">
        <div className="gallery-section-header">
          <span className="gallery-section-label" style={{ color: 'var(--color-muted)' }}>Charts, Diagrams & Notebooks</span>
        </div>
        <div className="gallery-grid">
          {otherItems.map(item => (
            <GalleryCard
              key={item.id}
              item={item}
              creating={creating}
              onUse={handleUseTemplate}
            />
          ))}
        </div>
      </div>

      <div className="gallery-footer">
        {activeProjectId
          ? projectBrand
            ? '✦ Brand active — templates will use your project colors automatically.'
            : 'Open a file from the sidebar, or use a template above to get started.'
          : 'No project selected — templates will create one automatically, or use + in the sidebar.'}
      </div>
    </div>
  );
}

function GalleryCard({ item, creating, onUse }) {
  const isCreating = creating === item.id;
  const IconComponent = GALLERY_ICONS[item.icon];
  return (
    <button
      className={`gallery-card${isCreating ? ' creating' : ''}`}
      onClick={() => onUse(item)}
      disabled={creating !== null}
      style={{ '--accent': item.accent, textAlign: 'left' }}
    >
      <div className="gallery-card-top">
        <span className="gallery-card-icon">
          {IconComponent && <IconComponent size={28} color={item.accent} strokeWidth={1.75} />}
        </span>
        <span className="gallery-card-category" style={{ color: item.accent }}>{item.category}</span>
      </div>
      <h4 className="gallery-card-title">{item.title}</h4>
      <p className="gallery-card-desc">{item.desc}</p>
      <span className="gallery-card-cta">
        {isCreating ? 'Creating…' : 'Use template →'}
      </span>
    </button>
  );
}
