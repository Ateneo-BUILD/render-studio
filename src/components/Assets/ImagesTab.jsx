/**
 * ImagesTab — shows project image assets as a 2-col grid.
 * Click to insert into an open infographic.
 */

import { useEffect } from 'react';
import { ImageOff, RefreshCw } from '../../icons.jsx';
import useStore from '../../store/index.js';

export default function ImagesTab() {
  const activeProjectId  = useStore(s => s.activeProjectId);
  const activeFileId     = useStore(s => s.activeFileId);
  const openFiles        = useStore(s => s.openFiles);
  const projectAssets    = useStore(s => s.projectAssets);
  const projectAssetsStatus = useStore(s => s.projectAssetsStatus);
  const loadProjectAssets = useStore(s => s.loadProjectAssets);
  const insertImageAsset = useStore(s => s.insertImageAsset);

  const activeFile = openFiles.find(f => f.id === activeFileId);
  const isInfographic = activeFile?.name?.endsWith('.infographic');

  useEffect(() => {
    if (activeProjectId) loadProjectAssets(activeProjectId);
  }, [activeProjectId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!activeProjectId) {
    return (
      <div className="asset-tab-empty">
        <ImageOff size={24} />
        <span>No project open</span>
      </div>
    );
  }

  if (projectAssetsStatus === 'loading') {
    return (
      <div className="asset-images-grid">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="asset-image-card shimmer" />
        ))}
      </div>
    );
  }

  if (projectAssets.length === 0) {
    return (
      <div className="asset-tab-empty">
        <ImageOff size={24} />
        <span>No images in this project</span>
        <span className="asset-tab-hint">
          Add .png, .jpg, .webp, or .gif files to your project via the file tree.
        </span>
        <button
          className="asset-refresh-btn"
          onClick={() => loadProjectAssets(activeProjectId)}
        >
          <RefreshCw size={12} /> Refresh
        </button>
      </div>
    );
  }

  return (
    <div>
      {!isInfographic && (
        <div className="asset-tab-hint asset-tab-hint-banner">
          Open an infographic to insert images
        </div>
      )}

      <div className="asset-images-grid">
        {projectAssets.map(asset => (
          <button
            key={asset.name}
            className={`asset-image-card${isInfographic ? ' clickable' : ''}`}
            onClick={() => isInfographic && insertImageAsset(activeProjectId, asset.name)}
            title={isInfographic ? `Insert "${asset.displayName}" into infographic` : asset.name}
            disabled={!isInfographic}
          >
            <img
              src={asset.url}
              alt={asset.displayName}
              className="asset-image-thumb"
              loading="lazy"
            />
            <span className="asset-image-name">{asset.displayName}</span>
          </button>
        ))}
      </div>

      <div className="asset-tab-footer">
        <button
          className="asset-refresh-btn"
          onClick={() => loadProjectAssets(activeProjectId)}
        >
          <RefreshCw size={12} /> Refresh
        </button>
      </div>
    </div>
  );
}
