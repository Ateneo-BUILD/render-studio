/**
 * InfographicToolbar — add element, undo/redo, export, copy.
 */

import {
  Download, Undo2, Redo2, Trash2, Clipboard, Check, Loader,
  Map as MapIcon, BarChart2, Type as TypeIcon, Tag,
} from '../../icons.jsx';

const ADD_TYPES = [
  { type: 'map',    Icon: MapIcon,  label: 'Map' },
  { type: 'chart',  Icon: BarChart2, label: 'Chart' },
  { type: 'text',   Icon: TypeIcon,  label: 'Text' },
  { type: 'legend', Icon: Tag,       label: 'Legend' },
];

export default function InfographicToolbar({
  doc, isDirty, selectedId, exporting,
  onAdd, onDelete, onUndo, onRedo, onExport, onCopy,
  canUndo, canRedo,
}) {
  const busy = exporting === 'exporting' || exporting === 'copying';

  const exportTip = exporting === 'exporting' ? 'Exporting…'
                  : exporting === 'done'      ? 'Saved!'
                  : 'Download as PNG';

  const copyTip   = exporting === 'copying'   ? 'Copying…'
                  : exporting === 'copied'    ? 'Copied!'
                  : 'Copy image to clipboard';

  return (
    <div className="ig-toolbar">
      {/* File badge */}
      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-dim)',
                     fontFamily: 'var(--font-mono)', flexShrink: 0 }}>
        .infographic
      </span>
      <span className="md-toolbar-sep" />

      {/* Add element buttons */}
      {ADD_TYPES.map(({ type, Icon, label }) => (
        <button
          key={type}
          className="editor-icon-btn"
          onClick={() => onAdd(type)}
          title={`Add ${label}`}
        >
          <Icon size={14} />
        </button>
      ))}

      <span className="md-toolbar-sep" />

      {/* Undo / Redo */}
      <button className="editor-icon-btn" onClick={onUndo} disabled={!canUndo} title="Undo (⌘Z)">
        <Undo2 size={14} />
      </button>
      <button className="editor-icon-btn" onClick={onRedo} disabled={!canRedo} title="Redo (⌘⇧Z)">
        <Redo2 size={14} />
      </button>

      {/* Delete selected */}
      {selectedId && (
        <>
          <span className="md-toolbar-sep" />
          <button className="editor-icon-btn" onClick={onDelete}
                  title="Delete selected element"
                  style={{ color: 'var(--color-danger)' }}>
            <Trash2 size={14} />
          </button>
        </>
      )}

      <span className="md-toolbar-sep" />
      <span className={`md-save-indicator${isDirty ? ' dirty' : ''}`}>
        {isDirty ? '● unsaved' : '✓ saved'}
      </span>

      <span className="md-toolbar-spacer" />

      {/* Dimensions hint */}
      <span style={{ fontSize: 10, color: 'var(--color-dim)', fontFamily: 'var(--font-mono)' }}>
        {doc?.width}×{doc?.height}
      </span>

      <span className="md-toolbar-sep" />

      {/* Copy image to clipboard */}
      <button
        className={`editor-icon-btn${exporting === 'copied' ? ' active' : ''}`}
        onClick={onCopy}
        disabled={busy}
        title={copyTip}
      >
        {exporting === 'copying'
          ? <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} />
          : exporting === 'copied'
          ? <Check size={14} />
          : <Clipboard size={14} />}
      </button>

      {/* Export / download PNG */}
      <button
        className={`editor-icon-btn${exporting === 'done' ? ' active' : ''}`}
        onClick={onExport}
        disabled={busy}
        title={exportTip}
      >
        {exporting === 'exporting'
          ? <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} />
          : exporting === 'done'
          ? <Check size={14} />
          : <Download size={14} />}
      </button>
    </div>
  );
}
