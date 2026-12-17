import { X } from '../../icons.jsx';
import useStore from '../../store/index.js';

export default function FileTabs() {
  const openFiles    = useStore(s => s.openFiles);
  const activeFileId = useStore(s => s.activeFileId);
  const closeFile    = useStore(s => s.closeFile);
  const openFile     = useStore(s => s.openFile);

  if (openFiles.length === 0) return null;

  return (
    <div className="file-tabs" role="tablist">
      {openFiles.map(f => {
        const isActive = f.id === activeFileId;
        return (
          <div
            key={f.id}
            className={`file-tab${isActive ? ' active' : ''}`}
            role="tab"
            aria-selected={isActive}
            onClick={() => openFile(f.projectId, f.name)}
            title={f.id}
          >
            <span className="file-tab-name">{f.name}</span>
            {f.isDirty ? (
              <span className="file-tab-dirty" title="Unsaved" />
            ) : (
              <button
                className="file-tab-close"
                title="Close tab"
                onClick={(e) => { e.stopPropagation(); closeFile(f.id); }}
              >
                <X size={11} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
