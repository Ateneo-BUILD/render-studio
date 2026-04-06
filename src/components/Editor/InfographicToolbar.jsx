/**
 * InfographicToolbar — add element, undo/redo, export, copy.
 */

import {
  Download, Undo2, Redo2, Trash2, Clipboard, Check, Loader,
  Map as MapIcon, BarChart2, Type as TypeIcon, Tag,
} from 'lucide-react';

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

  const exportLabel = exporting === 'exporting' ? 'Saving…'
                    : exporting === 'done'       ? '✓ Saved'
                    : 'PNG';

  const copyLabel   = exporting === 'copying'    ? 'Copying…'
                    : exporting === 'copied'     ? '✓ Copied!'
                    : 'Copy';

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
          className="editor-template-btn"
          onClick={() => onAdd(type)}
          title={`Add ${label}`}
          style={{ gap: 4, display: 'flex', alignItems: 'center' }}
        >
          <Icon size={12} /> {label}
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
                  style={{ color: 'var(--color-danger)' }}>
            <Trash2 size={12} />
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
        className={`editor-template-btn${exporting === 'copied' ? ' active' : ''}`}
        onClick={onCopy}
        disabled={busy}
        title="Copy image to clipboard (paste into LinkedIn / Facebook)"
        style={{ gap: 4, display: 'flex', alignItems: 'center' }}
      >
        {exporting === 'copying'
          ? <Loader size={11} style={{ animation: 'spin 1s linear infinite' }} />
          : exporting === 'copied'
          ? <Check size={11} />
          : <Clipboard size={11} />}
        {copyLabel}
      </button>

      {/* Export / download PNG */}
      <button
        className={`editor-template-btn${exporting === 'done' ? ' active' : ''}`}
        onClick={onExport}
        disabled={busy}
        title="Download PNG file"
        style={{ gap: 4, display: 'flex', alignItems: 'center' }}
      >
        {exporting === 'exporting'
          ? <Loader size={11} style={{ animation: 'spin 1s linear infinite' }} />
          : exporting === 'done'
          ? <Check size={11} />
          : <Download size={11} />}
        {exportLabel}
      </button>
    </div>
  );
}
