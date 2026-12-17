/**
 * BrandTab — read-only view of the active project's brand tokens.
 * "Set as canvas bg" applies the background color to an open infographic.
 * Full editing still happens in the sidebar BrandPanel.
 */

import { useCallback } from 'react';
import { Copy, Check } from '../../icons.jsx';
import { useState } from 'react';
import useStore from '../../store/index.js';
import { DEFAULT_BRAND } from '../Sidebar/BrandPanel.jsx';

const TOKEN_ROWS = [
  { key: 'background', label: 'Background' },
  { key: 'primary',    label: 'Primary'    },
  { key: 'secondary',  label: 'Secondary'  },
  { key: 'accent',     label: 'Accent'     },
  { key: 'surface',    label: 'Surface'    },
  { key: 'border',     label: 'Border'     },
  { key: 'text',       label: 'Text'       },
];

function CopyableHex({ hex }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(hex).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }, [hex]);

  return (
    <button className="brand-tab-hex" onClick={handleCopy} title="Copy hex">
      {hex}
      {copied ? <Check size={10} /> : <Copy size={10} />}
    </button>
  );
}

export default function BrandTab() {
  const projects        = useStore(s => s.projects);
  const activeProjectId = useStore(s => s.activeProjectId);
  const activeFileId    = useStore(s => s.activeFileId);
  const openFiles       = useStore(s => s.openFiles);
  const updateFileContent = useStore(s => s.updateFileContent);
  const saveFile        = useStore(s => s.saveFile);

  const project = projects.find(p => p.id === activeProjectId);
  const brand   = project?.brand ?? DEFAULT_BRAND;

  const activeFile    = openFiles.find(f => f.id === activeFileId);
  const isInfographic = activeFile?.name?.endsWith('.infographic');

  const applyBgToCanvas = useCallback(() => {
    if (!isInfographic || !activeFileId) return;
    try {
      const doc = JSON.parse(activeFile.content);
      doc.background = brand.background;
      updateFileContent(activeFileId, JSON.stringify(doc, null, 2) + '\n');
      saveFile(activeFileId);
    } catch {}
  }, [isInfographic, activeFileId, activeFile, brand, updateFileContent, saveFile]);

  if (!activeProjectId) {
    return (
      <div className="asset-tab-empty">
        <span>No project open</span>
      </div>
    );
  }

  return (
    <div className="brand-tab">
      {!project?.brand && (
        <div className="asset-tab-hint asset-tab-hint-banner">
          No brand configured. Set one in the Brand section of the sidebar.
        </div>
      )}

      <div className="brand-tab-preview" style={{ background: brand.background }}>
        <span style={{ color: brand.primary,   fontWeight: 700, fontSize: 12 }}>Primary</span>
        <span style={{ color: brand.secondary, fontSize: 12 }}>Secondary</span>
        <span style={{ color: brand.accent,    fontSize: 12 }}>Accent</span>
        <span style={{ color: brand.text,      fontSize: 12 }}>Text</span>
      </div>

      <div className="brand-tab-rows">
        {TOKEN_ROWS.map(({ key, label }) => (
          <div key={key} className="brand-tab-row">
            <div
              className="brand-tab-swatch"
              style={{ background: brand[key] }}
              title={brand[key]}
            />
            <span className="brand-tab-label">{label}</span>
            <CopyableHex hex={brand[key]} />
          </div>
        ))}
      </div>

      <div className="brand-tab-font-row">
        <span className="brand-tab-label">Font</span>
        <span className="brand-tab-font-val">{brand.font || 'sans-serif'}</span>
      </div>

      {isInfographic && (
        <button className="asset-action-btn" onClick={applyBgToCanvas}>
          Apply brand background to canvas
        </button>
      )}
    </div>
  );
}
