/**
 * AssetPanel — right-panel replacement when LayoutGrid is active.
 * Three tabs: Images | Brand | Templates
 */

import { useState } from 'react';
import { X } from 'lucide-react';
import useStore from '../../store/index.js';
import ImagesTab    from './ImagesTab.jsx';
import BrandTab     from './BrandTab.jsx';
import TemplatesTab from './TemplatesTab.jsx';
import DataTab      from './DataTab.jsx';

const TABS = ['Images', 'Brand', 'Templates', 'Data'];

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
        {activeTab === 'Data'      && <DataTab />}
      </div>
    </aside>
  );
}
