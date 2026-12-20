import { ImageDown, Database } from '../../icons.jsx';
import ProjectList from './ProjectList.jsx';
import BrandPanel from './BrandPanel.jsx';
import useStore from '../../store/index.js';

export default function Sidebar() {
  const activeTool  = useStore(s => s.activeTool);
  const setActiveTool = useStore(s => s.setActiveTool);

  return (
    <aside className="sidebar">
      <ProjectList />
      <BrandPanel />

      {/* ── Tools ───────────────────────────────────────────────── */}
      <div className="sidebar-header" style={{ marginTop: 8 }}>
        <span className="sidebar-title">Tools</span>
      </div>
      <div style={{ padding: '2px 8px 8px' }}>
        <button
          className={`sidebar-tool-btn sidebar-tool-primary${activeTool === 'data' ? ' active' : ''}`}
          onClick={() => setActiveTool(activeTool === 'data' ? null : 'data')}
          title="ATLAS (formerly PH Data Commons), live feeds and your own data in one place"
        >
          <Database size={13} />
          Data library
        </button>
        <button
          className={`sidebar-tool-btn${activeTool === 'image-processor' ? ' active' : ''}`}
          onClick={() => setActiveTool(activeTool === 'image-processor' ? null : 'image-processor')}
          title="Batch resize images to web / thumbnail / OG sizes"
        >
          <ImageDown size={13} />
          Image Processor
        </button>
      </div>
    </aside>
  );
}
