/**
 * MapvideoSceneProps — Properties panel for .mapvideo editor.
 *
 * Shows type-specific fields for the selected scene, plus global style
 * settings and map selector.
 */

import { useState, useCallback } from 'react';
import { SCENE_DEFAULTS } from './MapvideoEditor.jsx';

const SCENE_TYPES = ['show_map', 'zoom', 'highlight', 'label', 'arrow', 'marker', 'pause', 'fade_out'];
const MAP_OPTIONS = ['world', 'philippines', 'asean', 'asia', 'europe'];

const TRANSPORT_TYPES = [
  { value: 'arrow', label: 'Arrow', icon: '➡' },
  { value: 'airplane', label: 'Airplane', icon: '✈' },
  { value: 'car', label: 'Car', icon: '🚗' },
  { value: 'boat', label: 'Boat/Ship', icon: '🚢' },
  { value: 'rocket', label: 'Rocket', icon: '🚀' },
];

const DASH_STYLES = [
  { value: 'solid',  label: '─────  Solid' },
  { value: 'dashed', label: '- - -  Dashed' },
  { value: 'dotted', label: '· · ·  Dotted' },
];

const MARKER_ICONS = [
  { value: 'circle', label: 'Circle', icon: '●' },
  { value: 'pin', label: 'Pin', icon: '📍' },
  { value: 'star', label: 'Star', icon: '⭐' },
  { value: 'flag', label: 'Flag', icon: '🚩' },
  { value: 'diamond', label: 'Diamond', icon: '◆' },
];

function PropRow({ label, children }) {
  return (
    <div className="slides-prop-row">
      <span className="slides-prop-label-inline">{label}</span>
      {children}
    </div>
  );
}

export default function MapvideoSceneProps({
  scene, sceneIdx, doc, regionIds,
  onUpdateScene, onUpdateStyle, onUpdateMap, onSetClickMode, clickMode,
}) {
  const [regionSearch, setRegionSearch] = useState('');
  const style = doc?.style || {};

  const update = useCallback((patch) => {
    if (sceneIdx != null) onUpdateScene(sceneIdx, patch);
  }, [sceneIdx, onUpdateScene]);

  if (!scene) {
    return (
      <div className="slides-props-panel">
        <div style={{ fontSize: 11, color: 'var(--color-dim)', marginTop: 12 }}>
          Select a scene to edit
        </div>
      </div>
    );
  }

  const filteredRegions = regionSearch
    ? regionIds.filter(r => r.toLowerCase().includes(regionSearch.toLowerCase()))
    : regionIds;
  const selectedRegions = new Set(scene.regions || []);

  const toggleRegion = (id) => {
    const current = new Set(scene.regions || []);
    if (current.has(id)) current.delete(id);
    else current.add(id);
    update({ regions: [...current] });
  };

  return (
    <div className="slides-props-panel" style={{ overflowY: 'auto' }}>
      {/* Scene type + duration */}
      <div className="slides-prop-group">
        <div className="slides-prop-label">Scene</div>
        <PropRow label="Type">
          <select
            className="slides-prop-input"
            value={scene.type}
            onChange={(e) => {
              const defaults = JSON.parse(JSON.stringify(SCENE_DEFAULTS[e.target.value] || {}));
              defaults.duration = scene.duration || defaults.duration;
              update(defaults);
            }}
          >
            {SCENE_TYPES.map(t => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
          </select>
        </PropRow>
        <PropRow label="Duration">
          <input
            type="number"
            className="slides-prop-input"
            value={scene.duration || 0}
            min={0.1} max={30} step={0.1}
            onChange={(e) => update({ duration: parseFloat(e.target.value) || 0.5 })}
          />
        </PropRow>
      </div>

      {/* ── Zoom props ──────────────────────────────────────────────────────── */}
      {scene.type === 'zoom' && (
        <div className="slides-prop-group">
          <div className="slides-prop-label">Zoom Target</div>
          <PropRow label="Lat">
            <input type="number" className="slides-prop-input" step={0.1}
              value={scene.target?.lat ?? 0}
              onChange={(e) => update({ target: { ...scene.target, lat: parseFloat(e.target.value) || 0 } })}
            />
          </PropRow>
          <PropRow label="Lng">
            <input type="number" className="slides-prop-input" step={0.1}
              value={scene.target?.lng ?? 0}
              onChange={(e) => update({ target: { ...scene.target, lng: parseFloat(e.target.value) || 0 } })}
            />
          </PropRow>
          <PropRow label="Scale">
            <input type="range" min={0.05} max={1} step={0.05}
              value={scene.scale ?? 0.5}
              onChange={(e) => update({ scale: parseFloat(e.target.value) })}
              style={{ flex: 1 }}
            />
            <span style={{ fontSize: 11, width: 30, textAlign: 'right' }}>{(scene.scale ?? 0.5).toFixed(2)}</span>
          </PropRow>
          <button
            className={`slides-insert-btn${clickMode === 'target' ? ' active' : ''}`}
            style={{ width: '100%', justifyContent: 'center', marginTop: 4 }}
            onClick={() => onSetClickMode(clickMode === 'target' ? null : 'target')}
          >
            {clickMode === 'target' ? 'Click map now...' : 'Set on map'}
          </button>
        </div>
      )}

      {/* ── Highlight props ─────────────────────────────────────────────────── */}
      {scene.type === 'highlight' && (
        <div className="slides-prop-group">
          <div className="slides-prop-label">Regions</div>
          <PropRow label="Color">
            <input type="color" className="slides-color-input"
              value={scene.color || '#e94560'}
              onChange={(e) => update({ color: e.target.value })}
            />
          </PropRow>
          <input
            type="text"
            className="slides-prop-input"
            placeholder="Search regions..."
            value={regionSearch}
            onChange={(e) => setRegionSearch(e.target.value)}
            style={{ marginTop: 4, marginBottom: 4 }}
          />
          <div className="mapvideo-region-list">
            {filteredRegions.map(id => (
              <label key={id} className="mapvideo-region-item">
                <input
                  type="checkbox"
                  checked={selectedRegions.has(id)}
                  onChange={() => toggleRegion(id)}
                />
                {id}
              </label>
            ))}
          </div>
        </div>
      )}

      {/* ── Label props ─────────────────────────────────────────────────────── */}
      {scene.type === 'label' && (
        <div className="slides-prop-group">
          <div className="slides-prop-label">Label</div>
          <PropRow label="Text">
            <input type="text" className="slides-prop-input"
              value={scene.text || ''}
              onChange={(e) => update({ text: e.target.value })}
            />
          </PropRow>
          <PropRow label="Lat">
            <input type="number" className="slides-prop-input" step={0.1}
              value={scene.position?.lat ?? 0}
              onChange={(e) => update({ position: { ...scene.position, lat: parseFloat(e.target.value) || 0 } })}
            />
          </PropRow>
          <PropRow label="Lng">
            <input type="number" className="slides-prop-input" step={0.1}
              value={scene.position?.lng ?? 0}
              onChange={(e) => update({ position: { ...scene.position, lng: parseFloat(e.target.value) || 0 } })}
            />
          </PropRow>
          <PropRow label="Color">
            <input type="color" className="slides-color-input"
              value={scene.color || '#ffffff'}
              onChange={(e) => update({ color: e.target.value })}
            />
          </PropRow>
          <PropRow label="Size">
            <input type="number" className="slides-prop-input"
              value={scene.fontSize || 18} min={8} max={48} step={1}
              onChange={(e) => update({ fontSize: parseInt(e.target.value) || 18 })}
            />
          </PropRow>
          <button
            className={`slides-insert-btn${clickMode === 'position' ? ' active' : ''}`}
            style={{ width: '100%', justifyContent: 'center', marginTop: 4 }}
            onClick={() => onSetClickMode(clickMode === 'position' ? null : 'position')}
          >
            {clickMode === 'position' ? 'Click map now...' : 'Set on map'}
          </button>
        </div>
      )}

      {/* ── Arrow props ─────────────────────────────────────────────────────── */}
      {scene.type === 'arrow' && (
        <div className="slides-prop-group">
          <div className="slides-prop-label">Arrow</div>
          <PropRow label="Transport">
            <select className="slides-prop-input"
              value={scene.transport || 'arrow'}
              onChange={(e) => update({ transport: e.target.value })}
            >
              {TRANSPORT_TYPES.map(t => <option key={t.value} value={t.value}>{t.icon} {t.label}</option>)}
            </select>
          </PropRow>
          <PropRow label="From Lat">
            <input type="number" className="slides-prop-input" step={0.1}
              value={scene.from?.lat ?? 0}
              onChange={(e) => update({ from: { ...scene.from, lat: parseFloat(e.target.value) || 0 } })}
            />
          </PropRow>
          <PropRow label="From Lng">
            <input type="number" className="slides-prop-input" step={0.1}
              value={scene.from?.lng ?? 0}
              onChange={(e) => update({ from: { ...scene.from, lng: parseFloat(e.target.value) || 0 } })}
            />
          </PropRow>
          <button
            className={`slides-insert-btn${clickMode === 'from' ? ' active' : ''}`}
            style={{ width: '100%', justifyContent: 'center', marginTop: 2, marginBottom: 6 }}
            onClick={() => onSetClickMode(clickMode === 'from' ? null : 'from')}
          >
            {clickMode === 'from' ? 'Click map now...' : 'Set "from" on map'}
          </button>
          <PropRow label="To Lat">
            <input type="number" className="slides-prop-input" step={0.1}
              value={scene.to?.lat ?? 0}
              onChange={(e) => update({ to: { ...scene.to, lat: parseFloat(e.target.value) || 0 } })}
            />
          </PropRow>
          <PropRow label="To Lng">
            <input type="number" className="slides-prop-input" step={0.1}
              value={scene.to?.lng ?? 0}
              onChange={(e) => update({ to: { ...scene.to, lng: parseFloat(e.target.value) || 0 } })}
            />
          </PropRow>
          <button
            className={`slides-insert-btn${clickMode === 'to' ? ' active' : ''}`}
            style={{ width: '100%', justifyContent: 'center', marginTop: 2 }}
            onClick={() => onSetClickMode(clickMode === 'to' ? null : 'to')}
          >
            {clickMode === 'to' ? 'Click map now...' : 'Set "to" on map'}
          </button>
          <PropRow label="Curved">
            <input type="checkbox" checked={scene.curved ?? true}
              onChange={(e) => update({ curved: e.target.checked })}
            />
          </PropRow>
          <PropRow label="Line">
            <select className="slides-prop-input"
              value={scene.dashStyle || 'solid'}
              onChange={(e) => update({ dashStyle: e.target.value })}
            >
              {DASH_STYLES.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          </PropRow>
          <PropRow label="Color">
            <input type="color" className="slides-color-input"
              value={scene.color || '#e94560'}
              onChange={(e) => update({ color: e.target.value })}
            />
          </PropRow>
        </div>
      )}

      {/* ── Marker props ────────────────────────────────────────────────────── */}
      {scene.type === 'marker' && (
        <div className="slides-prop-group">
          <div className="slides-prop-label">Marker</div>
          <PropRow label="Icon">
            <select className="slides-prop-input"
              value={scene.icon || 'circle'}
              onChange={(e) => update({ icon: e.target.value })}
            >
              {MARKER_ICONS.map(m => <option key={m.value} value={m.value}>{m.icon} {m.label}</option>)}
            </select>
          </PropRow>
          <PropRow label="Label">
            <input type="text" className="slides-prop-input"
              value={scene.label || ''}
              placeholder="Optional label..."
              onChange={(e) => update({ label: e.target.value })}
            />
          </PropRow>
          <PropRow label="Lat">
            <input type="number" className="slides-prop-input" step={0.1}
              value={scene.position?.lat ?? 0}
              onChange={(e) => update({ position: { ...scene.position, lat: parseFloat(e.target.value) || 0 } })}
            />
          </PropRow>
          <PropRow label="Lng">
            <input type="number" className="slides-prop-input" step={0.1}
              value={scene.position?.lng ?? 0}
              onChange={(e) => update({ position: { ...scene.position, lng: parseFloat(e.target.value) || 0 } })}
            />
          </PropRow>
          <PropRow label="Color">
            <input type="color" className="slides-color-input"
              value={scene.color || '#e94560'}
              onChange={(e) => update({ color: e.target.value })}
            />
          </PropRow>
          <button
            className={`slides-insert-btn${clickMode === 'position' ? ' active' : ''}`}
            style={{ width: '100%', justifyContent: 'center', marginTop: 4 }}
            onClick={() => onSetClickMode(clickMode === 'position' ? null : 'position')}
          >
            {clickMode === 'position' ? 'Click map now...' : 'Set on map'}
          </button>
        </div>
      )}

      {/* ── Style section ───────────────────────────────────────────────────── */}
      <div className="slides-prop-group">
        <div className="slides-prop-label">Style</div>
        <PropRow label="BG">
          <input type="color" className="slides-color-input"
            value={style.bgColor || '#0f172a'}
            onChange={(e) => onUpdateStyle({ bgColor: e.target.value })}
          />
        </PropRow>
        <PropRow label="Land">
          <input type="color" className="slides-color-input"
            value={style.landColor || '#5b8a72'}
            onChange={(e) => onUpdateStyle({ landColor: e.target.value })}
          />
        </PropRow>
        <PropRow label="Border">
          <input type="color" className="slides-color-input"
            value={style.borderColor || '#8fbca7'}
            onChange={(e) => onUpdateStyle({ borderColor: e.target.value })}
          />
        </PropRow>
        <PropRow label="Highlight">
          <input type="color" className="slides-color-input"
            value={style.highlightColor || '#e94560'}
            onChange={(e) => onUpdateStyle({ highlightColor: e.target.value })}
          />
        </PropRow>
        <PropRow label="Labels">
          <input type="color" className="slides-color-input"
            value={style.labelColor || '#ffffff'}
            onChange={(e) => onUpdateStyle({ labelColor: e.target.value })}
          />
        </PropRow>
        <PropRow label="Font">
          <select className="slides-prop-input"
            value={style.font || 'sans-serif'}
            onChange={(e) => onUpdateStyle({ font: e.target.value })}
          >
            <option value="sans-serif">Sans Serif</option>
            <option value="Helvetica">Helvetica</option>
            <option value="Arial">Arial</option>
            <option value="Georgia">Georgia</option>
            <option value="Times New Roman">Times New Roman</option>
            <option value="Courier New">Courier New</option>
          </select>
        </PropRow>
      </div>

      {/* ── Map selector ────────────────────────────────────────────────────── */}
      <div className="slides-prop-group">
        <div className="slides-prop-label">Map</div>
        <PropRow label="Region">
          <select className="slides-prop-input"
            value={doc.map || 'world'}
            onChange={(e) => onUpdateMap(e.target.value)}
          >
            {MAP_OPTIONS.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        </PropRow>
      </div>
    </div>
  );
}
