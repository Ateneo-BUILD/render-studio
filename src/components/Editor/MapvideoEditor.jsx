/**
 * MapvideoEditor — Visual storyboard editor for .mapvideo files.
 *
 * 3-panel layout: Timeline (left) | Interactive Map (center) | Properties (right)
 * Toolbar with title, templates, AI, undo/redo.
 * Underlying JSON format unchanged — compiles to Manim via backend.
 */

import { useCallback, useEffect, useState, useRef } from 'react';
import useStore from '../../store/index.js';
import { useDebounce } from './editorTheme.js';
import AIGeneratePanel from './AIGeneratePanel.jsx';
import { useProjectAiContext } from './useProjectAiContext.js';
import TemplateDropdown from './TemplateDropdown.jsx';
import MapvideoTimeline from './MapvideoTimeline.jsx';
import MapvideoCanvas from './MapvideoCanvas.jsx';
import MapvideoSceneProps from './MapvideoSceneProps.jsx';

// ── AI hint ───────────────────────────────────────────────────────────────────
const AI_SYSTEM_HINT = `You are generating a .mapvideo JSON spec for an animated map explainer video.
Output ONLY valid JSON — no explanations, no markdown fences.
The JSON must have: version (1), title, map (one of: world, philippines, asean, asia, europe),
style (bgColor, landColor, borderColor, highlightColor, labelColor),
and scenes (array of scene steps).

Scene types:
- show_map: fade in the map. { type: "show_map", duration: 1 }
- zoom: camera zoom. { type: "zoom", target: { lat, lng }, scale: 0.3, duration: 1.5 }
- highlight: highlight countries by ISO code. { type: "highlight", regions: ["PH", "JP"], color: "#e94560", duration: 0.5 }
- label: add text at position. { type: "label", text: "Manila", position: { lat, lng }, duration: 0.5 }
- arrow: animated arrow/route. { type: "arrow", from: { lat, lng }, to: { lat, lng }, curved: true, transport: "arrow"|"airplane"|"car"|"boat"|"rocket", duration: 1.5 }
- marker: place an icon. { type: "marker", position: { lat, lng }, icon: "circle"|"pin"|"star"|"flag"|"diamond", label: "optional text", duration: 0.3 }
- pause: hold view. { type: "pause", duration: 2 }
- fade_out: fade everything. { type: "fade_out", duration: 1 }

Use ISO 3166-1 alpha-2 codes for countries (PH, JP, US, CN, etc.).
Available maps: world (all countries), philippines (provinces), asean (SE Asia), asia, europe.
Scale: 1.0 = full view, 0.3 = zoomed in, 0.1 = very zoomed in.`;

// ── Templates ─────────────────────────────────────────────────────────────────
const TEMPLATES = {
  'Philippines Province Tour': JSON.stringify({
    version: 1, title: 'Philippines Province Tour', map: 'philippines',
    style: { bgColor: '#0f172a', landColor: '#6b9080', borderColor: '#a7c4b5', highlightColor: '#f6ad55', labelColor: '#ffffff' },
    scenes: [
      { type: 'show_map', duration: 1 },
      { type: 'zoom', target: { lat: 14.6, lng: 121.0 }, scale: 0.4, duration: 1 },
      { type: 'highlight', regions: ['NCR'], color: '#f6ad55', duration: 0.5 },
      { type: 'marker', position: { lat: 14.6, lng: 121.0 }, icon: 'star', label: 'Metro Manila', color: '#f6ad55', duration: 0.3 },
      { type: 'arrow', from: { lat: 14.6, lng: 121.0 }, to: { lat: 10.3, lng: 123.9 }, curved: true, transport: 'airplane', color: '#68d391', duration: 1 },
      { type: 'zoom', target: { lat: 10.3, lng: 123.9 }, scale: 0.4, duration: 1.5 },
      { type: 'highlight', regions: ['CEB'], color: '#68d391', duration: 0.5 },
      { type: 'marker', position: { lat: 10.3, lng: 123.9 }, icon: 'star', label: 'Cebu', color: '#68d391', duration: 0.3 },
      { type: 'zoom', target: { lat: 12, lng: 122 }, scale: 1, duration: 1 },
      { type: 'pause', duration: 2 },
    ],
  }, null, 2),
  'Global Flight Route': JSON.stringify({
    version: 1, title: 'Manila to Tokyo Flight', map: 'world',
    style: { bgColor: '#0f172a', landColor: '#5b8a72', borderColor: '#8fbca7', highlightColor: '#e94560', labelColor: '#ffffff' },
    scenes: [
      { type: 'show_map', duration: 1 },
      { type: 'zoom', target: { lat: 25, lng: 130 }, scale: 0.3, duration: 1.5 },
      { type: 'highlight', regions: ['PH'], color: '#e94560', duration: 0.5 },
      { type: 'marker', position: { lat: 14.6, lng: 121.0 }, icon: 'pin', label: 'Manila', color: '#e94560', duration: 0.3 },
      { type: 'arrow', from: { lat: 14.6, lng: 121.0 }, to: { lat: 35.7, lng: 139.7 }, curved: true, transport: 'airplane', duration: 1.5 },
      { type: 'highlight', regions: ['JP'], color: '#4cc9f0', duration: 0.5 },
      { type: 'marker', position: { lat: 35.7, lng: 139.7 }, icon: 'pin', label: 'Tokyo', color: '#4cc9f0', duration: 0.3 },
      { type: 'pause', duration: 2 },
    ],
  }, null, 2),
  'ASEAN Trade Overview': JSON.stringify({
    version: 1, title: 'ASEAN Member States', map: 'asean',
    style: { bgColor: '#0f172a', landColor: '#64748b', borderColor: '#94a3b8', highlightColor: '#58a6ff', labelColor: '#f0f6fc' },
    scenes: [
      { type: 'show_map', duration: 1 },
      { type: 'highlight', regions: ['ID'], color: '#f97583', duration: 0.3 },
      { type: 'marker', position: { lat: -2, lng: 118 }, icon: 'flag', label: 'Indonesia', color: '#f97583', duration: 0.3 },
      { type: 'highlight', regions: ['PH'], color: '#56d364', duration: 0.3 },
      { type: 'marker', position: { lat: 13, lng: 122 }, icon: 'flag', label: 'Philippines', color: '#56d364', duration: 0.3 },
      { type: 'highlight', regions: ['TH'], color: '#d2a8ff', duration: 0.3 },
      { type: 'marker', position: { lat: 13.5, lng: 101 }, icon: 'flag', label: 'Thailand', color: '#d2a8ff', duration: 0.3 },
      { type: 'highlight', regions: ['VN'], color: '#ffa657', duration: 0.3 },
      { type: 'marker', position: { lat: 16, lng: 108 }, icon: 'flag', label: 'Vietnam', color: '#ffa657', duration: 0.3 },
      { type: 'arrow', from: { lat: 1.3, lng: 103.8 }, to: { lat: -2, lng: 118 }, curved: true, transport: 'boat', color: '#58a6ff', duration: 1 },
      { type: 'arrow', from: { lat: -2, lng: 118 }, to: { lat: 13, lng: 122 }, curved: true, transport: 'boat', color: '#58a6ff', duration: 1 },
      { type: 'pause', duration: 2 },
    ],
  }, null, 2),
  'Supply Chain Map': JSON.stringify({
    version: 1, title: 'Global Supply Chain', map: 'world',
    style: { bgColor: '#0f172a', landColor: '#5b8a72', borderColor: '#8fbca7', highlightColor: '#ffd60a', labelColor: '#ffffff' },
    scenes: [
      { type: 'show_map', duration: 1 },
      { type: 'marker', position: { lat: 31.2, lng: 121.5 }, icon: 'pin', label: 'Shanghai', color: '#ffd60a', duration: 0.3 },
      { type: 'arrow', from: { lat: 31.2, lng: 121.5 }, to: { lat: 1.3, lng: 103.8 }, curved: true, transport: 'boat', color: '#ffd60a', duration: 1 },
      { type: 'marker', position: { lat: 1.3, lng: 103.8 }, icon: 'pin', label: 'Singapore', color: '#ffd60a', duration: 0.3 },
      { type: 'arrow', from: { lat: 1.3, lng: 103.8 }, to: { lat: 51.5, lng: -0.1 }, curved: true, transport: 'boat', color: '#ffd60a', duration: 1.5 },
      { type: 'marker', position: { lat: 51.5, lng: -0.1 }, icon: 'pin', label: 'London', color: '#ffd60a', duration: 0.3 },
      { type: 'arrow', from: { lat: 51.5, lng: -0.1 }, to: { lat: 40.7, lng: -74.0 }, curved: true, transport: 'airplane', color: '#e94560', duration: 1.5 },
      { type: 'marker', position: { lat: 40.7, lng: -74.0 }, icon: 'star', label: 'New York', color: '#e94560', duration: 0.3 },
      { type: 'pause', duration: 2 },
    ],
  }, null, 2),
  'Regional Comparison': JSON.stringify({
    version: 1, title: 'EU vs ASEAN', map: 'world',
    style: { bgColor: '#0f172a', landColor: '#64748b', borderColor: '#94a3b8', highlightColor: '#00d4aa', labelColor: '#ffffff' },
    scenes: [
      { type: 'show_map', duration: 1 },
      { type: 'zoom', target: { lat: 48, lng: 15 }, scale: 0.35, duration: 1 },
      { type: 'highlight', regions: ['DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'PL'], color: '#4cc9f0', duration: 0.5 },
      { type: 'marker', position: { lat: 48, lng: 15 }, icon: 'flag', label: 'European Union', color: '#4cc9f0', duration: 0.3 },
      { type: 'zoom', target: { lat: 5, lng: 115 }, scale: 0.35, duration: 1.5 },
      { type: 'highlight', regions: ['ID', 'TH', 'VN', 'PH', 'MY', 'SG'], color: '#f72585', duration: 0.5 },
      { type: 'marker', position: { lat: 5, lng: 115 }, icon: 'flag', label: 'ASEAN', color: '#f72585', duration: 0.3 },
      { type: 'zoom', target: { lat: 25, lng: 60 }, scale: 1, duration: 1 },
      { type: 'pause', duration: 2 },
    ],
  }, null, 2),
};

// ── Scene defaults ────────────────────────────────────────────────────────────
export const SCENE_DEFAULTS = {
  show_map:  { type: 'show_map', duration: 1 },
  zoom:      { type: 'zoom', target: { lat: 0, lng: 0 }, scale: 0.5, duration: 1.5 },
  highlight: { type: 'highlight', regions: [], color: '#e94560', duration: 0.5 },
  label:     { type: 'label', text: 'Label', position: { lat: 0, lng: 0 }, fontSize: 18, duration: 0.5 },
  arrow:     { type: 'arrow', from: { lat: 0, lng: 0 }, to: { lat: 10, lng: 10 }, curved: true, color: '#e94560', transport: 'arrow', dashStyle: 'solid', duration: 1.5 },
  marker:    { type: 'marker', position: { lat: 0, lng: 0 }, color: '#e94560', icon: 'circle', label: '', duration: 0.3 },
  pause:     { type: 'pause', duration: 2 },
  fade_out:  { type: 'fade_out', duration: 1 },
};

// ── Parse / serialize ─────────────────────────────────────────────────────────
function parseDoc(raw) {
  try {
    const doc = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (doc?.scenes?.length > 0) return doc;
  } catch { /* ignore */ }
  return {
    version: 1, title: 'Untitled', map: 'world',
    style: { bgColor: '#0f172a', landColor: '#5b8a72', borderColor: '#8fbca7', highlightColor: '#e94560', labelColor: '#ffffff' },
    scenes: [{ type: 'show_map', duration: 1 }],
  };
}

function serializeDoc(doc) { return JSON.stringify(doc, null, 2); }

// ── Is this a brand-new blank file? ──────────────────────────────────────────
// A "blank" mapvideo has only the two default scenes (show_map + pause) and title "Untitled"
function isBlankDoc(doc) {
  if (!doc) return false;
  if ((doc.title || '').toLowerCase() !== 'untitled' && doc.title !== '') return false;
  const scenes = doc.scenes || [];
  if (scenes.length !== 2) return false;
  return scenes[0]?.type === 'show_map' && scenes[1]?.type === 'pause';
}

// ── First-run overlay ─────────────────────────────────────────────────────────
function FirstRunOverlay({ onDismiss, onUseTemplate, templates }) {
  return (
    <div className="mapvideo-firstrun-overlay">
      <div className="mapvideo-firstrun-card">
        <div className="mapvideo-firstrun-icon">🗺</div>
        <h3>New Map Video</h3>
        <p>
          Build animated map explainers — zoom, highlight countries, draw routes, and export to GIF or MP4.
          Start with a template or build from scratch.
        </p>
        <div className="mapvideo-firstrun-templates">
          {Object.keys(templates).map(name => (
            <button
              key={name}
              className="mapvideo-firstrun-tpl-btn"
              onClick={() => onUseTemplate(templates[name])}
            >
              {name}
            </button>
          ))}
        </div>
        <button className="mapvideo-firstrun-scratch" onClick={onDismiss}>
          Start from scratch →
        </button>
      </div>
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────
// Map brand tokens → mapvideo style fields
function brandToMapvideoStyle(brand) {
  return {
    bgColor:        brand.background,
    landColor:      brand.surface,
    borderColor:    brand.border,
    highlightColor: brand.primary,
    labelColor:     brand.text,
  };
}

export default function MapvideoEditor({ fileId }) {
  const openFiles       = useStore(s => s.openFiles);
  const updateContent   = useStore(s => s.updateFileContent);
  const saveFile        = useStore(s => s.saveFile);
  const projects        = useStore(s => s.projects);
  const activeProjectId = useStore(s => s.activeProjectId);

  const file    = openFiles.find(f => f.id === fileId);
  const content = file?.content ?? '';

  const [doc, setDoc]                 = useState(() => parseDoc(content));
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [clickMode, setClickMode]     = useState(null); // null | 'target' | 'position' | 'from' | 'to'
  const [aiOpen, setAiOpen]           = useState(false);
  const [regionIds, setRegionIds]     = useState([]);
  const [showFirstRun, setShowFirstRun] = useState(() => isBlankDoc(parseDoc(content)));
  const [aqiHours, setAqiHours]         = useState(72);

  const undoStack = useRef([]);
  const redoStack = useRef([]);
  const extraContext = useProjectAiContext(fileId, aiOpen);

  // Auto-save
  const debouncedSave = useDebounce(() => {
    if (file?.isDirty) saveFile(fileId);
  }, 1500);
  useEffect(() => { debouncedSave(); }, [content, debouncedSave]);

  // Sync doc when content changes externally (e.g., AI apply, template)
  const lastSerializedRef = useRef(content);
  useEffect(() => {
    if (content !== lastSerializedRef.current) {
      lastSerializedRef.current = content;
      const parsed = parseDoc(content);
      setDoc(parsed);
      setActiveSceneIdx(idx => Math.min(idx, Math.max(0, parsed.scenes.length - 1)));
    }
  }, [content]);

  // ── Commit ──────────────────────────────────────────────────────────────────
  const commitDoc = useCallback((newDoc, { skipUndo } = {}) => {
    if (!skipUndo) {
      undoStack.current.push(serializeDoc(doc));
      if (undoStack.current.length > 50) undoStack.current.shift();
      redoStack.current = [];
    }
    setDoc(newDoc);
    const serialized = serializeDoc(newDoc);
    lastSerializedRef.current = serialized;
    updateContent(fileId, serialized);
  }, [doc, fileId, updateContent]);

  const undo = useCallback(() => {
    if (undoStack.current.length === 0) return;
    redoStack.current.push(serializeDoc(doc));
    const prev = parseDoc(undoStack.current.pop());
    setDoc(prev);
    const s = serializeDoc(prev);
    lastSerializedRef.current = s;
    updateContent(fileId, s);
    setActiveSceneIdx(idx => Math.min(idx, Math.max(0, prev.scenes.length - 1)));
  }, [doc, fileId, updateContent]);

  const redo = useCallback(() => {
    if (redoStack.current.length === 0) return;
    undoStack.current.push(serializeDoc(doc));
    const next = parseDoc(redoStack.current.pop());
    setDoc(next);
    const s = serializeDoc(next);
    lastSerializedRef.current = s;
    updateContent(fileId, s);
    setActiveSceneIdx(idx => Math.min(idx, Math.max(0, next.scenes.length - 1)));
  }, [doc, fileId, updateContent]);

  // ── Scene CRUD ──────────────────────────────────────────────────────────────
  const addScene = useCallback((type) => {
    const newScene = JSON.parse(JSON.stringify(SCENE_DEFAULTS[type] || SCENE_DEFAULTS.pause));

    // Inherit position from the last zoom target so new scenes appear in view
    const lastZoom = [...doc.scenes].reverse().find(s => s.type === 'zoom' && s.target);
    if (lastZoom?.target) {
      const { lat, lng } = lastZoom.target;
      if (newScene.target) newScene.target = { lat, lng };
      if (newScene.position) newScene.position = { lat, lng };
      if (newScene.from) { newScene.from = { lat, lng }; newScene.to = { lat: lat + 5, lng: lng + 5 }; }
    }

    const newDoc = { ...doc, scenes: [...doc.scenes, newScene] };
    commitDoc(newDoc);
    setActiveSceneIdx(newDoc.scenes.length - 1);
  }, [doc, commitDoc]);

  const duplicateScene = useCallback((idx) => {
    const copy = JSON.parse(JSON.stringify(doc.scenes[idx]));
    const scenes = [...doc.scenes];
    scenes.splice(idx + 1, 0, copy);
    commitDoc({ ...doc, scenes });
    setActiveSceneIdx(idx + 1);
  }, [doc, commitDoc]);

  const deleteScene = useCallback((idx) => {
    if (doc.scenes.length <= 1) return;
    const scenes = doc.scenes.filter((_, i) => i !== idx);
    commitDoc({ ...doc, scenes });
    setActiveSceneIdx(i => Math.min(i, scenes.length - 1));
  }, [doc, commitDoc]);

  const reorderScenes = useCallback((fromIdx, toIdx) => {
    if (fromIdx === toIdx) return;
    const scenes = [...doc.scenes];
    const [moved] = scenes.splice(fromIdx, 1);
    scenes.splice(toIdx, 0, moved);
    commitDoc({ ...doc, scenes });
    setActiveSceneIdx(toIdx);
  }, [doc, commitDoc]);

  const updateScene = useCallback((idx, patch) => {
    const current = doc.scenes[idx];
    let scenes = doc.scenes.map((s, i) => i === idx ? { ...s, ...patch } : s);

    // When a zoom target moves, shift all subsequent position-bearing scenes by the same delta
    if (current.type === 'zoom' && patch.target && current.target) {
      const dLat = patch.target.lat - current.target.lat;
      const dLng = patch.target.lng - current.target.lng;
      if (dLat !== 0 || dLng !== 0) {
        // Find the next zoom scene (if any) — only shift scenes between this zoom and the next
        let endIdx = scenes.length;
        for (let i = idx + 1; i < scenes.length; i++) {
          if (scenes[i].type === 'zoom') { endIdx = i; break; }
        }
        scenes = scenes.map((s, i) => {
          if (i <= idx || i >= endIdx) return s;
          const copy = { ...s };
          if (copy.position) copy.position = { lat: copy.position.lat + dLat, lng: copy.position.lng + dLng };
          if (copy.target) copy.target = { lat: copy.target.lat + dLat, lng: copy.target.lng + dLng };
          if (copy.from) copy.from = { lat: copy.from.lat + dLat, lng: copy.from.lng + dLng };
          if (copy.to) copy.to = { lat: copy.to.lat + dLat, lng: copy.to.lng + dLng };
          return copy;
        });
      }
    }

    commitDoc({ ...doc, scenes });
  }, [doc, commitDoc]);

  // ── Style / meta ────────────────────────────────────────────────────────────
  const updateStyle = useCallback((patch) => {
    commitDoc({ ...doc, style: { ...doc.style, ...patch } });
  }, [doc, commitDoc]);

  const updateTitle = useCallback((title) => {
    commitDoc({ ...doc, title });
  }, [doc, commitDoc]);

  const updateMap = useCallback((map) => {
    commitDoc({ ...doc, map });
  }, [doc, commitDoc]);

  // ── Click-to-place ──────────────────────────────────────────────────────────
  const handleMapClick = useCallback(({ lat, lng }) => {
    if (!clickMode) return;
    const scene = doc.scenes[activeSceneIdx];
    if (!scene) return;
    let patch = {};
    if (clickMode === 'target' && scene.type === 'zoom') {
      patch = { target: { lat, lng } };
    } else if (clickMode === 'position' && (scene.type === 'label' || scene.type === 'marker')) {
      patch = { position: { lat, lng } };
    } else if (clickMode === 'from' && scene.type === 'arrow') {
      patch = { from: { lat, lng } };
    } else if (clickMode === 'to' && scene.type === 'arrow') {
      patch = { to: { lat, lng } };
    }
    if (Object.keys(patch).length > 0) {
      updateScene(activeSceneIdx, patch);
    }
    setClickMode(null);
  }, [clickMode, doc, activeSceneIdx, updateScene]);

  // ── AI / Template handlers ──────────────────────────────────────────────────
  const handleAiApply = useCallback((generated) => {
    updateContent(fileId, generated);
  }, [fileId, updateContent]);

  const handleTemplateApply = useCallback((templateContent) => {
    updateContent(fileId, templateContent);
    setActiveSceneIdx(0);
    setShowFirstRun(false);
  }, [fileId, updateContent]);

  // ── Keyboard shortcuts ──────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e) => {
      if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      if (mod && e.key === 'z' && e.shiftKey)  { e.preventDefault(); redo(); }
      if (mod && e.key === 's') { e.preventDefault(); saveFile(fileId); }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [undo, redo, fileId, saveFile]);

  if (!file) return null;

  const activeScene = doc.scenes[activeSceneIdx] || null;
  const projectBrand = projects.find(p => p.id === activeProjectId)?.brand ?? null;

  return (
    <div className="slides-editor-wrap">
      {/* ── Toolbar ──────────────────────────────────────────────────────────── */}
      <div className="slides-toolbar">
        <span className="editor-badge">
          <span className="badge-dot" style={{ background: '#06b6d4' }} />
          .mapvideo
        </span>

        <input
          className="mapvideo-title-input"
          value={doc.title || ''}
          onChange={(e) => updateTitle(e.target.value)}
          placeholder="Untitled"
        />

        <span className="md-toolbar-sep" />

        <TemplateDropdown templates={TEMPLATES} onApply={handleTemplateApply} />

        <span className="md-toolbar-sep" />

        <button className="slides-insert-btn" onClick={undo} title="Undo (Cmd+Z)">↩</button>
        <button className="slides-insert-btn" onClick={redo} title="Redo (Cmd+Shift+Z)">↪</button>

        <span className="md-toolbar-sep" />

        <button
          className={`editor-template-btn${aiOpen ? ' active' : ''}`}
          onClick={() => setAiOpen(o => !o)}
          title="Generate with AI"
        >
          AI
        </button>

        <span className="md-toolbar-sep" />

        <button
          className="editor-template-btn"
          title="Fetch live Clarity AQI sensors and load as a Mapvideo"
          onClick={async () => {
            try {
              const r = await fetch('/api/aqi/live?lat=14.5995&lon=120.9842&nearby=50');
              const data = await r.json();
              if (!r.ok) throw new Error(data?.error || `HTTP ${r.status}`);
              handleTemplateApply(JSON.stringify(data.spec, null, 2));
            } catch (e) {
              alert(`Live AQI fetch failed: ${e.message}`);
            }
          }}
        >
          🌫 Live AQI
        </button>

        <label style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 12,
                         background: 'var(--bg-input, #1e1e2e)',
                         border: '1px solid var(--border, #555)', borderRadius: 4,
                         padding: '2px 6px', cursor: 'default', userSelect: 'none' }}
               title="History window in hours (1–72)">
          <span style={{ opacity: 0.7 }}>⏱</span>
          <input
            type="number"
            min="1"
            max="72"
            value={aqiHours}
            onChange={e => setAqiHours(Math.min(72, Math.max(1, parseInt(e.target.value) || 72)))}
            style={{ width: 36, padding: 0, fontSize: 12, textAlign: 'center',
                     background: 'transparent', color: 'inherit', border: 'none', outline: 'none' }}
          />
          <span style={{ opacity: 0.7 }}>h</span>
        </label>

        <button
          className="editor-template-btn"
          title={`Render ${aqiHours}h animated EPA AQI map (Clarity hourly history → animated GIF, ~20s)`}
          onClick={async (event) => {
            const btn = event.currentTarget;
            btn.disabled = true;
            btn.textContent = '⏳ Fetching…';
            try {
              const r = await fetch(`/api/aqi/render-gif?lat=14.5995&lon=120.9842&nearby=50&hours=${aqiHours}`);
              if (!r.ok) {
                const err = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
                throw new Error(err.error || `HTTP ${r.status}`);
              }
              btn.textContent = '⏳ Rendering…';
              const blob = await r.blob();
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `aqi-metro-manila-${aqiHours}h-${new Date().toISOString().slice(0,10)}.gif`;
              a.click();
              URL.revokeObjectURL(url);
            } catch (e) {
              alert(`AQI animation failed: ${e.message}`);
            } finally {
              btn.disabled = false;
              btn.textContent = '🎬 AQI';
            }
          }}
        >
          🎬 AQI
        </button>

        <button
          className="editor-template-btn"
          title={`Render ${aqiHours}h animated PHAQI map using DENR breakpoints (PM2.5 → Philippine AQI, ~20s)`}
          onClick={async (event) => {
            const btn = event.currentTarget;
            btn.disabled = true;
            btn.textContent = '⏳ Fetching…';
            try {
              const r = await fetch(`/api/aqi/render-gif-phaqi?lat=14.5995&lon=120.9842&nearby=50&hours=${aqiHours}`);
              if (!r.ok) {
                const err = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
                throw new Error(err.error || `HTTP ${r.status}`);
              }
              btn.textContent = '⏳ Rendering…';
              const blob = await r.blob();
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `phaqi-metro-manila-${aqiHours}h-${new Date().toISOString().slice(0,10)}.gif`;
              a.click();
              URL.revokeObjectURL(url);
            } catch (e) {
              alert(`PHAQI animation failed: ${e.message}`);
            } finally {
              btn.disabled = false;
              btn.textContent = '🇵🇭 PHAQI';
            }
          }}
        >
          🇵🇭 PHAQI
        </button>

        {projectBrand && (
          <>
            <span className="md-toolbar-sep" />
            <button
              className="editor-template-btn brand-apply-btn"
              onClick={() => updateStyle(brandToMapvideoStyle(projectBrand))}
              title="Apply project brand colors to this map"
            >
              <span
                className="brand-apply-dot"
                style={{ background: projectBrand.primary }}
              />
              Brand
            </button>
          </>
        )}

        <div style={{ flex: 1 }} />
        <span className="save-indicator">{file?.isDirty ? 'Unsaved' : 'Saved'}</span>
      </div>

      {/* ── Body ─────────────────────────────────────────────────────────────── */}
      <div className="slides-editor-body">
        <MapvideoTimeline
          scenes={doc.scenes}
          activeIdx={activeSceneIdx}
          onSelect={setActiveSceneIdx}
          onAdd={addScene}
          onDuplicate={duplicateScene}
          onDelete={deleteScene}
          onReorder={reorderScenes}
        />

        <MapvideoCanvas
          doc={doc}
          activeSceneIdx={activeSceneIdx}
          clickMode={clickMode}
          onMapClick={handleMapClick}
          onRegionIds={setRegionIds}
        />

        <MapvideoSceneProps
          scene={activeScene}
          sceneIdx={activeSceneIdx}
          doc={doc}
          regionIds={regionIds}
          onUpdateScene={updateScene}
          onUpdateStyle={updateStyle}
          onUpdateMap={updateMap}
          onSetClickMode={setClickMode}
          clickMode={clickMode}
        />
      </div>

      {/* ── First-run overlay ────────────────────────────────────────────────── */}
      {showFirstRun && (
        <FirstRunOverlay
          templates={TEMPLATES}
          onDismiss={() => setShowFirstRun(false)}
          onUseTemplate={handleTemplateApply}
        />
      )}

      {/* ── AI Panel (overlay) ───────────────────────────────────────────────── */}
      {aiOpen && (
        <div style={{ position: 'absolute', top: 40, right: 0, bottom: 0, width: 380, zIndex: 100 }}>
          <AIGeneratePanel
            docType="mapvideo"
            systemHint={AI_SYSTEM_HINT}
            currentContent={content}
            extraContext={extraContext}
            onApply={handleAiApply}
            onClose={() => setAiOpen(false)}
          />
        </div>
      )}
    </div>
  );
}
