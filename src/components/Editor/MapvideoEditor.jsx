/**
 * MapvideoEditor — JSON scene editor for .mapvideo files.
 *
 * Same pattern as ChartEditor/ManimEditor: CodeMirror JSON editor with
 * template dropdown, AI generation panel, and save indicator.
 */

import { useCallback, useEffect, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { json } from '@codemirror/lang-json';
import { dracula } from '@uiw/codemirror-theme-dracula';
import useStore from '../../store/index.js';
import { studioTheme, baseKeymap, lineWrap, useDebounce } from './editorTheme.js';
import AIGeneratePanel from './AIGeneratePanel.jsx';
import { useProjectAiContext } from './useProjectAiContext.js';
import TemplateDropdown from './TemplateDropdown.jsx';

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
- arrow: animated arrow. { type: "arrow", from: { lat, lng }, to: { lat, lng }, curved: true, duration: 1.5 }
- marker: place a dot. { type: "marker", position: { lat, lng }, duration: 0.3 }
- pause: hold view. { type: "pause", duration: 2 }
- fade_out: fade everything. { type: "fade_out", duration: 1 }

Use ISO 3166-1 alpha-2 codes for countries (PH, JP, US, CN, etc.).
Available maps: world (all countries), philippines (provinces), asean (SE Asia), asia, europe.
Scale: 1.0 = full view, 0.3 = zoomed in, 0.1 = very zoomed in.`;

// ── Templates ─────────────────────────────────────────────────────────────────

const TEMPLATES = {
  'Philippines Province Tour': JSON.stringify({
    version: 1,
    title: 'Philippines Province Tour',
    map: 'philippines',
    style: { bgColor: '#0f172a', landColor: '#6b9080', borderColor: '#a7c4b5', highlightColor: '#f6ad55', labelColor: '#ffffff' },
    scenes: [
      { type: 'show_map', duration: 1 },
      { type: 'zoom', target: { lat: 14.6, lng: 121.0 }, scale: 0.4, duration: 1 },
      { type: 'highlight', regions: ['NCR'], color: '#f6ad55', duration: 0.5 },
      { type: 'label', text: 'Metro Manila', position: { lat: 14.7, lng: 121.2 }, duration: 0.5 },
      { type: 'zoom', target: { lat: 10.3, lng: 123.9 }, scale: 0.4, duration: 1.5 },
      { type: 'highlight', regions: ['CEB'], color: '#68d391', duration: 0.5 },
      { type: 'label', text: 'Cebu', position: { lat: 10.5, lng: 124.1 }, duration: 0.5 },
      { type: 'zoom', target: { lat: 12, lng: 122 }, scale: 1, duration: 1 },
      { type: 'pause', duration: 2 },
    ],
  }, null, 2),

  'Global Flight Route': JSON.stringify({
    version: 1,
    title: 'Manila to Tokyo Flight',
    map: 'world',
    style: { bgColor: '#0f172a', landColor: '#5b8a72', borderColor: '#8fbca7', highlightColor: '#e94560', labelColor: '#ffffff' },
    scenes: [
      { type: 'show_map', duration: 1 },
      { type: 'zoom', target: { lat: 25, lng: 130 }, scale: 0.3, duration: 1.5 },
      { type: 'highlight', regions: ['PH'], color: '#e94560', duration: 0.5 },
      { type: 'label', text: 'Manila', position: { lat: 14.6, lng: 121.0 }, duration: 0.5 },
      { type: 'arrow', from: { lat: 14.6, lng: 121.0 }, to: { lat: 35.7, lng: 139.7 }, curved: true, duration: 1.5 },
      { type: 'highlight', regions: ['JP'], color: '#4cc9f0', duration: 0.5 },
      { type: 'label', text: 'Tokyo', position: { lat: 35.7, lng: 139.7 }, duration: 0.5 },
      { type: 'pause', duration: 2 },
    ],
  }, null, 2),

  'ASEAN Trade Overview': JSON.stringify({
    version: 1,
    title: 'ASEAN Member States',
    map: 'asean',
    style: { bgColor: '#0f172a', landColor: '#64748b', borderColor: '#94a3b8', highlightColor: '#58a6ff', labelColor: '#f0f6fc' },
    scenes: [
      { type: 'show_map', duration: 1 },
      { type: 'highlight', regions: ['ID'], color: '#f97583', duration: 0.3 },
      { type: 'label', text: 'Indonesia', position: { lat: -2, lng: 118 }, duration: 0.3 },
      { type: 'highlight', regions: ['MY'], color: '#79c0ff', duration: 0.3 },
      { type: 'label', text: 'Malaysia', position: { lat: 4, lng: 109 }, duration: 0.3 },
      { type: 'highlight', regions: ['PH'], color: '#56d364', duration: 0.3 },
      { type: 'label', text: 'Philippines', position: { lat: 13, lng: 122 }, duration: 0.3 },
      { type: 'highlight', regions: ['TH'], color: '#d2a8ff', duration: 0.3 },
      { type: 'label', text: 'Thailand', position: { lat: 15, lng: 101 }, duration: 0.3 },
      { type: 'highlight', regions: ['VN'], color: '#ffa657', duration: 0.3 },
      { type: 'label', text: 'Vietnam', position: { lat: 16, lng: 108 }, duration: 0.3 },
      { type: 'pause', duration: 2 },
    ],
  }, null, 2),

  'Supply Chain Map': JSON.stringify({
    version: 1,
    title: 'Global Supply Chain',
    map: 'world',
    style: { bgColor: '#0f172a', landColor: '#5b8a72', borderColor: '#8fbca7', highlightColor: '#ffd60a', labelColor: '#ffffff' },
    scenes: [
      { type: 'show_map', duration: 1 },
      { type: 'marker', position: { lat: 31.2, lng: 121.5 }, duration: 0.3 },
      { type: 'label', text: 'Shanghai', position: { lat: 33, lng: 123 }, duration: 0.3 },
      { type: 'arrow', from: { lat: 31.2, lng: 121.5 }, to: { lat: 1.3, lng: 103.8 }, curved: true, duration: 1 },
      { type: 'label', text: 'Singapore', position: { lat: 3, lng: 105 }, duration: 0.3 },
      { type: 'arrow', from: { lat: 1.3, lng: 103.8 }, to: { lat: 51.5, lng: -0.1 }, curved: true, duration: 1.5 },
      { type: 'label', text: 'London', position: { lat: 53, lng: 1 }, duration: 0.3 },
      { type: 'arrow', from: { lat: 51.5, lng: -0.1 }, to: { lat: 40.7, lng: -74.0 }, curved: true, duration: 1.5 },
      { type: 'label', text: 'New York', position: { lat: 42, lng: -72 }, duration: 0.3 },
      { type: 'pause', duration: 2 },
    ],
  }, null, 2),

  'Regional Comparison': JSON.stringify({
    version: 1,
    title: 'EU vs ASEAN',
    map: 'world',
    style: { bgColor: '#0f172a', landColor: '#64748b', borderColor: '#94a3b8', highlightColor: '#00d4aa', labelColor: '#ffffff' },
    scenes: [
      { type: 'show_map', duration: 1 },
      { type: 'zoom', target: { lat: 48, lng: 15 }, scale: 0.35, duration: 1 },
      { type: 'highlight', regions: ['DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'PL'], color: '#4cc9f0', duration: 0.5 },
      { type: 'label', text: 'European Union', position: { lat: 52, lng: 10 }, duration: 0.5 },
      { type: 'zoom', target: { lat: 5, lng: 115 }, scale: 0.35, duration: 1.5 },
      { type: 'highlight', regions: ['ID', 'TH', 'VN', 'PH', 'MY', 'SG'], color: '#f72585', duration: 0.5 },
      { type: 'label', text: 'ASEAN', position: { lat: 8, lng: 120 }, duration: 0.5 },
      { type: 'zoom', target: { lat: 25, lng: 60 }, scale: 1, duration: 1 },
      { type: 'pause', duration: 2 },
    ],
  }, null, 2),
};

// ── Component ─────────────────────────────────────────────────────────────────

export default function MapvideoEditor({ fileId }) {
  const openFiles     = useStore(s => s.openFiles);
  const updateContent = useStore(s => s.updateFileContent);
  const saveFile      = useStore(s => s.saveFile);

  const file    = openFiles.find(f => f.id === fileId);
  const content = file?.content ?? '';

  const [aiOpen, setAiOpen] = useState(false);
  const extraContext = useProjectAiContext(fileId, aiOpen);

  // Auto-save on change (1.5s debounce)
  const debouncedSave = useDebounce(() => {
    if (file?.isDirty) saveFile(fileId);
  }, 1500);

  useEffect(() => { debouncedSave(); }, [content, debouncedSave]);

  const handleChange = useCallback((val) => {
    updateContent(fileId, val);
  }, [fileId, updateContent]);

  const handleAiApply = useCallback((generated) => {
    updateContent(fileId, generated);
  }, [fileId, updateContent]);

  const handleTemplateApply = useCallback((templateContent) => {
    updateContent(fileId, templateContent);
  }, [fileId, updateContent]);

  // Extract title from JSON for display
  let title = 'Map Video';
  try { title = JSON.parse(content)?.title || title; } catch { /* ignore */ }

  if (!file) return null;

  return (
    <div className="md-editor-wrap">
      <div className="md-editor-toolbar">
        <span className="editor-badge">
          <span className="badge-dot" style={{ background: '#06b6d4' }} />
          .mapvideo
        </span>

        <span className="md-toolbar-sep" />

        <TemplateDropdown
          templates={TEMPLATES}
          onApply={handleTemplateApply}
        />

        <span className="md-toolbar-sep" />

        <button
          className={`editor-template-btn${aiOpen ? ' active' : ''}`}
          onClick={() => setAiOpen(o => !o)}
          title="Generate map video spec with AI"
        >
          AI
        </button>

        <div style={{ flex: 1 }} />

        <span className="save-indicator">
          {file?.isDirty ? 'Unsaved' : 'Saved'}
        </span>
      </div>

      <div className="md-editor-body" style={{ display: 'flex' }}>
        <div style={{ flex: 1, overflow: 'auto' }}>
          <CodeMirror
            value={content}
            onChange={handleChange}
            extensions={[json(), studioTheme, baseKeymap, lineWrap]}
            theme={dracula}
            height="100%"
            style={{ height: '100%' }}
          />
        </div>

        {aiOpen && (
          <AIGeneratePanel
            docType="mapvideo"
            systemHint={AI_SYSTEM_HINT}
            currentContent={content}
            extraContext={extraContext}
            onApply={handleAiApply}
            onClose={() => setAiOpen(false)}
          />
        )}
      </div>
    </div>
  );
}
