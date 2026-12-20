/**
 * AssetPanel — right-panel replacement when LayoutGrid is active.
 * Three tabs: Images | Brand | Templates
 */

import { useState } from 'react';
import { X } from '../../icons.jsx';
import useStore from '../../store/index.js';
import ImagesTab    from './ImagesTab.jsx';
import BrandTab     from './BrandTab.jsx';
import TemplatesTab from './TemplatesTab.jsx';

function DataShortcut() {
  const setActiveTool = useStore(s => s.setActiveTool);
  return (
    <div className="asset-data-shortcut">
      <p>Data now lives in one place: Ateneo BUILD Database, live feeds such as the Metro Manila air sensors, and your own CSV, Sheets and API sources.</p>
      <button className="dl-btn dl-btn-primary" onClick={() => setActiveTool('data')}>Open Data library</button>
    </div>
  );
}

const TABS = ['Images', 'Brand', 'Templates', 'Data'];  // Data = shortcut into the Data library

export default function AssetPanel() {
  const [activeTab, setActiveTab] = useState('Images');
  const setRightPanelMode = useStore(s => s.setRightPanelMode);

  return (
    <aside className="asset-panel">
      <div className="asset-panel-header">
        <div className="asset-panel-tabs">
          {TABS.map(tab => (
            <button
              key={tab}
              className={`asset-panel-tab${activeTab === tab ? ' active' : ''}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
        <button
          className="asset-panel-close"
          onClick={() => setRightPanelMode('preview')}
          title="Close asset panel"
        >
          <X size={13} />
        </button>
      </div>

      <div className="asset-panel-body">
        {activeTab === 'Images'    && <ImagesTab />}
        {activeTab === 'Brand'     && <BrandTab />}
        {activeTab === 'Templates' && <TemplatesTab />}
        {activeTab === 'Data'      && <DataShortcut />}
      </div>
    </aside>
  );
}
