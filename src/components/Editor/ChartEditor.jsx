import { useCallback, useEffect, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { json } from '@codemirror/lang-json';
import { dracula } from '@uiw/codemirror-theme-dracula';
import { Share2 } from 'lucide-react';
import useStore from '../../store/index.js';
import ShareDialog from '../Share/ShareDialog.jsx';
import { studioTheme, baseKeymap, lineWrap, useDebounce } from './editorTheme.js';
import AIGeneratePanel from './AIGeneratePanel.jsx';
import { useProjectAiContext } from './useProjectAiContext.js';
import TemplateDropdown from './TemplateDropdown.jsx';
import ReelExport from './ReelExport.jsx';
import DataBindDialog from './DataBindDialog.jsx';

// ── Chart templates ──────────────────────────────────────────────────────────

const CHART_TEMPLATES = {
  'Bar – Monthly Revenue': JSON.stringify({
    type: 'bar',
    title: 'Monthly Revenue ($)',
    data: [
      { label: 'Jan', value: 42000, color: '#4299e1' },
      { label: 'Feb', value: 55000, color: '#48bb78' },
      { label: 'Mar', value: 38000, color: '#ed8936' },
      { label: 'Apr', value: 67000, color: '#9f7aea' },
      { label: 'May', value: 71000, color: '#f56565' },
      { label: 'Jun', value: 83000, color: '#38b2ac' },
    ],
  }, null, 2),

  'Bar – Team Scores': JSON.stringify({
    type: 'bar',
    title: 'Team Performance Scores',
    data: [
      { label: 'Engineering', value: 92 },
      { label: 'Design', value: 87 },
      { label: 'Marketing', value: 74 },
      { label: 'Sales', value: 81 },
      { label: 'Support', value: 95 },
    ],
  }, null, 2),

  'Bar – Survey Results': JSON.stringify({
    type: 'bar',
    title: 'Feature Satisfaction Survey',
    data: [
      { label: 'Performance', value: 78, color: '#6ee7b7' },
      { label: 'UI Design',   value: 91, color: '#93c5fd' },
      { label: 'Reliability', value: 85, color: '#fca5a5' },
      { label: 'Docs',        value: 62, color: '#fde68a' },
      { label: 'Support',     value: 88, color: '#c4b5fd' },
    ],
  }, null, 2),

  'Racing Bar – World Cities': JSON.stringify({
    type: 'racingbar',
    title: "World's Largest Cities (millions)",
    topN: 5,
    fps: 1.5,
    frames: [
      { year: 2000, data: [
        { label: 'Tokyo',       value: 34.5 },
        { label: 'Mexico City', value: 18.1 },
        { label: 'New York',    value: 17.8 },
        { label: 'Mumbai',      value: 16.1 },
        { label: 'São Paulo',   value: 15.5 },
      ]},
      { year: 2010, data: [
        { label: 'Tokyo',       value: 36.9 },
        { label: 'Delhi',       value: 21.9 },
        { label: 'Mexico City', value: 20.1 },
        { label: 'New York',    value: 18.4 },
        { label: 'São Paulo',   value: 17.7 },
      ]},
      { year: 2020, data: [
        { label: 'Tokyo',       value: 37.4 },
        { label: 'Delhi',       value: 30.3 },
        { label: 'Shanghai',    value: 27.1 },
        { label: 'São Paulo',   value: 22.0 },
        { label: 'Mexico City', value: 21.7 },
      ]},
    ],
  }, null, 2),

  'Racing Bar – GitHub Stars (K)': JSON.stringify({
    type: 'racingbar',
    title: 'Frontend Framework GitHub Stars (K)',
    topN: 6,
    fps: 1.5,
    frames: [
      { year: 2018, data: [
        { label: 'React',   value: 110 },
        { label: 'Vue',     value: 112 },
        { label: 'Angular', value: 45  },
        { label: 'Svelte',  value: 8   },
        { label: 'Next.js', value: 24  },
      ]},
      { year: 2020, data: [
        { label: 'React',   value: 160 },
        { label: 'Vue',     value: 178 },
        { label: 'Angular', value: 68  },
        { label: 'Svelte',  value: 38  },
        { label: 'Next.js', value: 55  },
      ]},
      { year: 2022, data: [
        { label: 'React',   value: 200 },
        { label: 'Vue',     value: 203 },
        { label: 'Angular', value: 84  },
        { label: 'Svelte',  value: 65  },
        { label: 'Next.js', value: 100 },
      ]},
      { year: 2024, data: [
        { label: 'React',   value: 222 },
        { label: 'Vue',     value: 208 },
        { label: 'Angular', value: 93  },
        { label: 'Svelte',  value: 78  },
        { label: 'Next.js', value: 126 },
      ]},
    ],
  }, null, 2),

  'Racing Bar – Market Share': JSON.stringify({
    type: 'racingbar',
    title: 'Browser Market Share (%)',
    topN: 5,
    fps: 2,
    frames: [
      { year: 2012, data: [
        { label: 'Chrome',  value: 31.7 },
        { label: 'IE',      value: 32.1 },
        { label: 'Firefox', value: 25.1 },
        { label: 'Safari',  value: 7.2  },
        { label: 'Opera',   value: 2.0  },
      ]},
      { year: 2016, data: [
        { label: 'Chrome',  value: 58.1 },
        { label: 'IE',      value: 16.2 },
        { label: 'Firefox', value: 12.8 },
        { label: 'Safari',  value: 9.7  },
        { label: 'Edge',    value: 2.5  },
      ]},
      { year: 2020, data: [
        { label: 'Chrome',  value: 65.9 },
        { label: 'Safari',  value: 18.8 },
        { label: 'Firefox', value: 4.2  },
        { label: 'Edge',    value: 4.0  },
        { label: 'IE',      value: 2.6  },
      ]},
      { year: 2024, data: [
        { label: 'Chrome',  value: 65.3 },
        { label: 'Safari',  value: 19.0 },
        { label: 'Edge',    value: 5.2  },
        { label: 'Firefox', value: 3.9  },
        { label: 'Samsung', value: 2.8  },
      ]},
    ],
  }, null, 2),

  'Voronoi – Standard': JSON.stringify({
    type: 'voronoi',
    title: 'Dynamic Voronoi',
    points: 30,
    speed: 1.0,
  }, null, 2),

  'Voronoi – Dense & Slow': JSON.stringify({
    type: 'voronoi',
    title: 'Dense Voronoi',
    points: 60,
    speed: 0.4,
  }, null, 2),

  'Voronoi – Fast Chaos': JSON.stringify({
    type: 'voronoi',
    title: 'Chaotic Voronoi',
    points: 20,
    speed: 3.5,
  }, null, 2),
};


const AI_SYSTEM_HINT = `You are generating a JSON chart specification for Render Studio.
The output must be a single valid JSON object. Do NOT wrap it in markdown code fences.
Do NOT add any explanation text — output ONLY the JSON.

Supported chart types:

1. Bar chart:
{ "type": "bar", "title": "...", "data": [{ "label": "...", "value": N, "color": "#hex" }] }

2. Racing bar chart:
{ "type": "racingbar", "title": "...", "topN": 8, "fps": 2,
  "frames": [{ "year": N, "data": [{ "label": "...", "value": N }] }] }

3. Voronoi tessellation:
{ "type": "voronoi", "title": "...", "points": 30, "speed": 1.0 }`;

// ── Component ────────────────────────────────────────────────────────────────

// Map brand tokens → chart bar colors (primary, secondary, accent as first 3 bars)
function brandToChartColors(brand, doc) {
  try {
    const parsed = JSON.parse(doc);
    if (parsed.type === 'bar' && Array.isArray(parsed.data)) {
      const palette = [brand.primary, brand.secondary, brand.accent, brand.surface, brand.border];
      const data = parsed.data.map((item, i) => ({
        ...item,
        color: palette[i % palette.length],
      }));
      return JSON.stringify({ ...parsed, data }, null, 2);
    }
    if (parsed.type === 'racingbar') {
      // Apply palette to labels across all frames
      const labels = [...new Set(
        (parsed.frames || []).flatMap(f => (f.data || []).map(d => d.label))
      )];
      const palette = [brand.primary, brand.secondary, brand.accent, brand.surface, brand.border];
      const colorMap = Object.fromEntries(labels.map((l, i) => [l, palette[i % palette.length]]));
      const frames = (parsed.frames || []).map(frame => ({
        ...frame,
        data: (frame.data || []).map(d => ({ ...d, color: colorMap[d.label] })),
      }));
      return JSON.stringify({ ...parsed, frames }, null, 2);
    }
    if (parsed.type === 'voronoi') {
      return JSON.stringify({ ...parsed, color: brand.primary, bgColor: brand.background }, null, 2);
    }
  } catch { /* invalid JSON — leave unchanged */ }
  return doc;
}

export default function ChartEditor({ fileId }) {
  const openFiles       = useStore(s => s.openFiles);
  const updateContent   = useStore(s => s.updateFileContent);
  const saveFile        = useStore(s => s.saveFile);
  const appTheme        = useStore(s => s.theme);
  const projects        = useStore(s => s.projects);
  const activeProjectId = useStore(s => s.activeProjectId);

  const file    = openFiles.find(f => f.id === fileId);
  const content = file?.content ?? '';
  const isDirty = file?.isDirty ?? false;

  const projectBrand = projects.find(p => p.id === activeProjectId)?.brand ?? null;

  const [aiOpen,       setAiOpen]       = useState(false);
  const [reelOpen,     setReelOpen]     = useState(false);
  const [bindOpen,     setBindOpen]     = useState(false);
  const [shareOpen,    setShareOpen]    = useState(false);
  const projectFiles = useStore(s => s.projectFiles);
  const dsFiles = projectFiles.filter(f => f.name.endsWith('.datasource'));
  const extraContext = useProjectAiContext(fileId, aiOpen);

  const debouncedSave = useDebounce(() => saveFile(fileId), 1500);

  const onChange = useCallback((val) => {
    updateContent(fileId, val);
    debouncedSave();
  }, [fileId, updateContent, debouncedSave]);

  // ⌘S / Ctrl+S → immediate save
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        saveFile(fileId);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [fileId, saveFile]);

  const handleAiApply = (generated) => {
    updateContent(fileId, generated);
    saveFile(fileId);
    setAiOpen(false);
  };

  const handleApplyBrand = useCallback(() => {
    if (!projectBrand) return;
    const branded = brandToChartColors(projectBrand, content);
    updateContent(fileId, branded);
    saveFile(fileId);
  }, [projectBrand, content, fileId, updateContent, saveFile]);

  // Detect racingbar type for Reel button
  let parsedSpec = null;
  try { parsedSpec = JSON.parse(content); } catch {}
  const isRacingBar = parsedSpec?.type === 'racingbar';

  if (!file) return null;

  return (
    <div className="md-editor-wrap">
      {/* Toolbar */}
      <div className="md-editor-toolbar">
        <span className="editor-badge">
          <span className="badge-dot" style={{ background: '#f59e0b' }} />
          .chart
        </span>

        <span className="md-toolbar-sep" />

        {/* Templates dropdown */}
        <TemplateDropdown
          templates={CHART_TEMPLATES}
          onApply={(content) => { updateContent(fileId, content); saveFile(fileId); }}
        />

        <span className="md-toolbar-sep" />

        {/* AI generate button */}
        <button
          className={`editor-template-btn${aiOpen ? ' active' : ''}`}
          onClick={() => setAiOpen(v => !v)}
          title="Generate chart with AI (Gemini)"
        >
          ✨ AI
        </button>

        {isRacingBar && (
          <>
            <span className="md-toolbar-sep" />
            <button
              className={`editor-template-btn${reelOpen ? ' active' : ''}`}
              onClick={() => setReelOpen(v => !v)}
              title="Export as animated reel (FB Reels, Instagram, TikTok)"
            >
              🎬 Reel
            </button>
          </>
        )}

        {projectBrand && (
          <>
            <span className="md-toolbar-sep" />
            <button
              className="editor-template-btn brand-apply-btn"
              onClick={handleApplyBrand}
              title="Apply project brand colors to this chart"
            >
              <span className="brand-apply-dot" style={{ background: projectBrand.primary }} />
              Brand
            </button>
          </>
        )}

        <span className="md-toolbar-sep" />
        <button
          className="editor-template-btn"
          onClick={() => setBindOpen(true)}
          title="Import data from a CSV datasource"
        >
          ⬆ Data
        </button>

        <span className="md-toolbar-sep" />
        <span className={`md-save-indicator${isDirty ? ' dirty' : ''}`}>
          {isDirty ? '● unsaved' : '✓ saved'}
        </span>
        <span className="md-toolbar-spacer" />
        <button
          className="editor-template-btn"
          onClick={() => setShareOpen(true)}
          title="Share this file"
          style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
        >
          <Share2 size={11} /> Share
        </button>
        <span style={{ fontSize: '11px', color: 'var(--color-dim)', marginLeft: 6 }}>{file.name}</span>
      </div>

      {shareOpen && <ShareDialog fileId={fileId} onClose={() => setShareOpen(false)} />}

      {/* Data bind dialog */}
      {bindOpen && (
        <DataBindDialog
          fileType="bar"
          projectId={activeProjectId}
          dsFiles={dsFiles}
          currentTitle={parsedSpec?.title ?? ''}
          onApply={(json) => { updateContent(fileId, json); saveFile(fileId); }}
          onClose={() => setBindOpen(false)}
        />
      )}

      {/* AI panel */}
      {aiOpen && (
        <AIGeneratePanel
          docType="chart"
          systemHint={AI_SYSTEM_HINT}
          currentContent={content}
          extraContext={extraContext}
          onApply={handleAiApply}
          onClose={() => setAiOpen(false)}
        />
      )}

      {/* CodeMirror */}
      <div className="md-codemirror">
        <CodeMirror
          value={content}
          onChange={onChange}
          theme={appTheme === 'light' ? 'light' : dracula}
          extensions={[json(), studioTheme, baseKeymap, lineWrap]}
          basicSetup={{ tabSize: 2 }}
        />
      </div>

      {/* Reel export modal */}
      {reelOpen && parsedSpec && (
        <ReelExport spec={parsedSpec} onClose={() => setReelOpen(false)} />
      )}
    </div>
  );
}
