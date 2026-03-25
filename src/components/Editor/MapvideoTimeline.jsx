/**
 * MapvideoTimeline — Scene list sidebar for .mapvideo editor.
 *
 * Vertical list of scene cards. Click to select, drag to reorder,
 * add/duplicate/delete scenes.
 */

import { useState, useCallback } from 'react';

const SCENE_ICONS = {
  show_map: '\u{1F5FA}', zoom: '\u{1F50D}', highlight: '\u{1F3A8}', label: '\u{1F3F7}',
  arrow: '\u27A1', marker: '\u{1F4CD}', pause: '\u23F8', fade_out: '\u{1F311}',
};

const TRANSPORT_ICONS = { arrow: '\u27A1', airplane: '\u2708', car: '\u{1F697}', boat: '\u{1F6A2}', rocket: '\u{1F680}' };
const MARKER_TYPE_ICONS = { circle: '\u{1F4CD}', pin: '\u{1F4CC}', star: '\u2B50', flag: '\u{1F6A9}', diamond: '\u25C6' };

function getSceneIcon(scene) {
  if (scene.type === 'arrow') return TRANSPORT_ICONS[scene.transport] || TRANSPORT_ICONS.arrow;
  if (scene.type === 'marker') return MARKER_TYPE_ICONS[scene.icon] || MARKER_TYPE_ICONS.circle;
  return SCENE_ICONS[scene.type] || '?';
}

const SCENE_TYPES = ['show_map', 'zoom', 'highlight', 'label', 'arrow', 'marker', 'pause', 'fade_out'];

function sceneSummary(scene) {
  switch (scene.type) {
    case 'zoom': return `Zoom ${scene.target ? `(${scene.target.lat?.toFixed?.(0) ?? 0}, ${scene.target.lng?.toFixed?.(0) ?? 0})` : ''}`;
    case 'highlight': return `${(scene.regions || []).slice(0, 3).join(', ')}${(scene.regions || []).length > 3 ? '...' : ''}`;
    case 'label': return `"${(scene.text || '').slice(0, 15)}"`;
    case 'arrow': {
      const name = { arrow: 'Arrow', airplane: 'Flight', car: 'Drive', boat: 'Voyage', rocket: 'Launch' }[scene.transport] || 'Arrow';
      return `${name} path`;
    }
    case 'marker': return scene.label ? `"${scene.label.slice(0, 12)}"` : (scene.icon || 'circle');
    case 'show_map': return 'Show Map';
    case 'pause': return `Pause ${scene.duration}s`;
    case 'fade_out': return 'Fade Out';
    default: return scene.type;
  }
}

export default function MapvideoTimeline({ scenes, activeIdx, onSelect, onAdd, onDuplicate, onDelete, onReorder }) {
  const [dragIdx, setDragIdx] = useState(null);
  const [dropIdx, setDropIdx] = useState(null);
  const [addOpen, setAddOpen] = useState(false);

  const handleDragStart = useCallback((e, idx) => {
    setDragIdx(idx);
    e.dataTransfer.effectAllowed = 'move';
  }, []);

  const handleDragOver = useCallback((e, idx) => {
    e.preventDefault();
    setDropIdx(idx);
  }, []);

  const handleDrop = useCallback((e, idx) => {
    e.preventDefault();
    if (dragIdx !== null && dragIdx !== idx) {
      onReorder(dragIdx, idx);
    }
    setDragIdx(null);
    setDropIdx(null);
  }, [dragIdx, onReorder]);

  const handleDragEnd = useCallback(() => {
    setDragIdx(null);
    setDropIdx(null);
  }, []);

  const totalDuration = scenes.reduce((sum, s) => sum + (s.duration || 0), 0);

  return (
    <div className="mapvideo-timeline">
      <div className="mapvideo-timeline-header">
        Scenes ({scenes.length})
      </div>

      <div className="mapvideo-timeline-list">
        {scenes.map((scene, idx) => (
          <div
            key={idx}
            className={`mapvideo-scene-card${idx === activeIdx ? ' active' : ''}${idx === dropIdx && dragIdx !== null ? ' drop-target' : ''}`}
            onClick={() => onSelect(idx)}
            draggable
            onDragStart={(e) => handleDragStart(e, idx)}
            onDragOver={(e) => handleDragOver(e, idx)}
            onDrop={(e) => handleDrop(e, idx)}
            onDragEnd={handleDragEnd}
          >
            <span className="mapvideo-scene-icon">{getSceneIcon(scene)}</span>
            <div className="mapvideo-scene-info">
              <span className="mapvideo-scene-type">{scene.type.replace(/_/g, ' ')}</span>
              <span className="mapvideo-scene-summary">{sceneSummary(scene)}</span>
            </div>
            <span className="mapvideo-scene-dur">{scene.duration || 0}s</span>

            {/* Hover actions */}
            <div className="mapvideo-scene-actions">
              <button title="Duplicate" onClick={(e) => { e.stopPropagation(); onDuplicate(idx); }}>⧉</button>
              {scenes.length > 1 && (
                <button title="Delete" onClick={(e) => { e.stopPropagation(); onDelete(idx); }}>✕</button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Add scene */}
      <div className="mapvideo-timeline-footer">
        <div style={{ position: 'relative' }}>
          <button
            className="slides-insert-btn"
            style={{ width: '100%', justifyContent: 'center' }}
            onClick={() => setAddOpen(o => !o)}
          >
            + Add Scene
          </button>
          {addOpen && (
            <div className="mapvideo-add-dropdown">
              {SCENE_TYPES.map(t => (
                <button
                  key={t}
                  className="mapvideo-add-item"
                  onClick={() => { onAdd(t); setAddOpen(false); }}
                >
                  {SCENE_ICONS[t]} {t.replace(/_/g, ' ')}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="mapvideo-timeline-total">
          Total: {totalDuration.toFixed(1)}s
        </div>
      </div>
    </div>
  );
}
