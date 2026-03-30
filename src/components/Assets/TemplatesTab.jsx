/**
 * TemplatesTab — click to create a new file from a gallery template.
 * Mirrors GalleryHome but in panel form.
 */

import { useState, useCallback } from 'react';
import useStore from '../../store/index.js';
import { GALLERY_ITEMS, applyBrandToContent } from '../../utils/galleryItems.js';

const CATEGORY_ORDER = ['Infographic', 'Map Video', 'Chart', 'Diagram', 'Notebook', 'Timeline'];

function groupByCategory(items) {
  const groups = {};
  for (const item of items) {
    if (!groups[item.category]) groups[item.category] = [];
    groups[item.category].push(item);
  }
  return CATEGORY_ORDER
    .filter(c => groups[c])
    .map(c => ({ category: c, items: groups[c] }));
}

export default function TemplatesTab() {
  const [creating, setCreating] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const activeProjectId   = useStore(s => s.activeProjectId);
  const projects          = useStore(s => s.projects);
  const createProject     = useStore(s => s.createProject);
  const createFile        = useStore(s => s.createFile);
  const updateFileContent = useStore(s => s.updateFileContent);
  const saveFile          = useStore(s => s.saveFile);
  const openProject       = useStore(s => s.openProject);

  const projectBrand = projects.find(p => p.id === activeProjectId)?.brand ?? null;

  const handleUseTemplate = useCallback(async (item) => {
    setCreating(item.id);
    setErrorMsg('');
    try {
      let projectId = activeProjectId;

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

      await createFile(projectId, item.filename);

      const fileId = `${projectId}/${item.filename}`;
      const brand  = useStore.getState().projects.find(p => p.id === projectId)?.brand ?? null;
      const finalContent = applyBrandToContent(item, brand);
      updateFileContent(fileId, finalContent);
      saveFile(fileId);
    } catch (e) {
      setErrorMsg(e.message || 'Failed to create file.');
    } finally {
      setCreating(null);
    }
  }, [activeProjectId, projects, createProject, createFile, updateFileContent, saveFile, openProject]);

  const groups = groupByCategory(GALLERY_ITEMS);

  return (
    <div className="templates-tab">
      {projectBrand && (
        <div className="asset-tab-hint asset-tab-hint-banner">
          Brand active — templates use your project colors.
        </div>
      )}

      {errorMsg && (
        <div className="asset-tab-error">{errorMsg}</div>
      )}

      {groups.map(({ category, items }) => (
        <div key={category} className="templates-tab-group">
          <div className="templates-tab-category">{category}</div>
          {items.map(item => (
            <button
              key={item.id}
              className="templates-tab-item"
              onClick={() => handleUseTemplate(item)}
              disabled={creating !== null}
            >
              <span className="templates-tab-icon">{item.icon}</span>
              <div className="templates-tab-info">
                <span className="templates-tab-title">{item.title}</span>
                <span className="templates-tab-desc">{item.desc}</span>
              </div>
              {creating === item.id && (
                <span className="templates-tab-creating">Creating…</span>
              )}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
