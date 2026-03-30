/**
 * InfographicToolbar — add element, undo/redo, export, templates.
 */

import { Download, Undo2, Redo2, Trash2 } from 'lucide-react';

const ADD_TYPES = [
  { type: 'map',    icon: '🗺️', label: 'Map' },
  { type: 'chart',  icon: '📊', label: 'Chart' },
  { type: 'text',   icon: 'T',  label: 'Text' },
  { type: 'legend', icon: '▇',  label: 'Legend' },
];

export default function InfographicToolbar({
  doc, isDirty, selectedId,
  onAdd, onDelete, onUndo, onRedo, onExport,
  canUndo, canRedo,
}) {
  return (
    <div className="ig-toolbar">
      {/* File badge */}
      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-dim)',
                     fontFamily: 'var(--font-mono)', flexShrink: 0 }}>
        .infographic
      </span>
      <span className="md-toolbar-sep" />

      {/* Add element buttons */}
      {ADD_TYPES.map(({ type, icon, label }) => (
        <button
          key={type}
          className="editor-template-btn"
          onClick={() => onAdd(type)}
          title={`Add ${label}`}
        >
          <span style={{ fontSize: 12 }}>{icon}</span> {label}
        </button>
      ))}

      <span className="md-toolbar-sep" />

      {/* Undo / Redo */}
      <button className="editor-template-btn" onClick={onUndo} disabled={!canUndo} title="Undo">
        <Undo2 size={12} />
      </button>
      <button className="editor-template-btn" onClick={onRedo} disabled={!canRedo} title="Redo">
        <Redo2 size={12} />
      </button>

      {/* Delete selected */}
      {selectedId && (
        <>
          <span className="md-toolbar-sep" />
          <button className="editor-template-btn" onClick={onDelete}
                  title="Delete selected element"
                  style={{ color: '#ef4444' }}>
            <Trash2 size={12} />
          </button>
        </>
      )}

      <span className="md-toolbar-sep" />
      <span className={`md-save-indicator${isDirty ? ' dirty' : ''}`}>
        {isDirty ? '● unsaved' : '✓ saved'}
      </span>

      <span className="md-toolbar-spacer" />

      {/* Title */}
      <span style={{ fontSize: 11, color: 'var(--color-dim)', fontFamily: 'var(--font-mono)',
                     maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {doc?.title || 'Untitled'}
      </span>

      <span className="md-toolbar-sep" />

      {/* Export PNG */}
      <button className="editor-template-btn" onClick={onExport} title="Export as PNG">
        <Download size={12} /> PNG
      </button>
    </div>
  );
}
