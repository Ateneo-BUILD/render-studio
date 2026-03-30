/**
 * GalleryHome — shown when no file is open.
 * Displays use-case cards that create pre-populated template files.
 */

import { useState, useCallback } from 'react';
import useStore from '../../store/index.js';

// ── Template definitions ──────────────────────────────────────────────────────

const GALLERY_ITEMS = [
  {
    id: 'flight-route',
    icon: '✈️',
    title: 'Global Flight Route',
    desc: 'Animated arc from Manila to Tokyo with country highlights.',
    category: 'Map Video',
    accent: '#06b6d4',
    filename: 'flight-route.mapvideo',
    content: JSON.stringify({
      version: 1, title: 'Manila to Tokyo Flight', map: 'world',
      style: { bgColor: '#0f172a', landColor: '#5b8a72', borderColor: '#8fbca7', highlightColor: '#e94560', labelColor: '#ffffff' },
      scenes: [
        { type: 'show_map', duration: 1 },
        { type: 'zoom', target: { lat: 25, lng: 130 }, scale: 0.3, duration: 1.5 },
        { type: 'highlight', regions: ['PH'], color: '#e94560', duration: 0.5 },
        { type: 'marker', position: { lat: 14.6, lng: 121.0 }, icon: 'pin', label: 'Manila', color: '#e94560', duration: 0.3 },
        { type: 'arrow', from: { lat: 14.6, lng: 121.0 }, to: { lat: 35.7, lng: 139.7 }, curved: true, transport: 'airplane', color: '#4cc9f0', duration: 1.5 },
        { type: 'highlight', regions: ['JP'], color: '#4cc9f0', duration: 0.5 },
        { type: 'marker', position: { lat: 35.7, lng: 139.7 }, icon: 'pin', label: 'Tokyo', color: '#4cc9f0', duration: 0.3 },
        { type: 'pause', duration: 2 },
      ],
    }, null, 2),
  },
  {
    id: 'supply-chain',
    icon: '🏭',
    title: 'Global Supply Chain',
    desc: 'Trace a product\'s journey: Shanghai → Singapore → London → New York.',
    category: 'Map Video',
    accent: '#06b6d4',
    filename: 'supply-chain.mapvideo',
    content: JSON.stringify({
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
  },
  {
    id: 'asean-trade',
    icon: '🌏',
    title: 'ASEAN Member States',
    desc: 'Highlight each ASEAN nation with flags and regional shipping routes.',
    category: 'Map Video',
    accent: '#06b6d4',
    filename: 'asean-trade.mapvideo',
    content: JSON.stringify({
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
        { type: 'pause', duration: 2 },
      ],
    }, null, 2),
  },
  {
    id: 'eu-vs-asean',
    icon: '🌍',
    title: 'EU vs ASEAN Comparison',
    desc: 'Camera pans from Europe to Southeast Asia, highlighting both economic blocs.',
    category: 'Map Video',
    accent: '#06b6d4',
    filename: 'eu-vs-asean.mapvideo',
    content: JSON.stringify({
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
  },
  {
    id: 'bar-chart',
    icon: '📊',
    title: 'Animated Bar Chart',
    desc: 'Compare categories side-by-side with a clean, data-bound bar chart.',
    category: 'Chart',
    accent: '#f59e0b',
    filename: 'comparison.chart',
    content: JSON.stringify({
      type: 'bar',
      title: 'Category Comparison',
      data: [
        { label: 'Category A', value: 420 },
        { label: 'Category B', value: 380 },
        { label: 'Category C', value: 290 },
        { label: 'Category D', value: 510 },
        { label: 'Category E', value: 340 },
      ],
    }, null, 2),
  },
  {
    id: 'mermaid-flow',
    icon: '🔷',
    title: 'Process Flowchart',
    desc: 'Document a system or workflow with a Mermaid flowchart diagram.',
    category: 'Diagram',
    accent: '#8b5cf6',
    filename: 'process-flow.mermaid',
    content: `flowchart TD
    A([Start]) --> B{Input valid?}
    B -- Yes --> C[Process data]
    B -- No --> D[Show error]
    C --> E[Save result]
    E --> F([End])
    D --> A`,
  },
  {
    id: 'research-notebook',
    icon: '📓',
    title: 'Research Notebook',
    desc: 'Combine markdown notes, a chart, and a diagram in one multi-cell document.',
    category: 'Notebook',
    accent: '#22c55e',
    filename: 'research.notebook',
    content: JSON.stringify({
      version: 1,
      cells: [
        { id: 'c1', type: 'md', source: '# Research Report\n\nWrite your analysis here. This notebook combines multiple content types in a single document.' },
        { id: 'c2', type: 'chart', source: JSON.stringify({ type: 'bar', title: 'Key Metrics', data: [{ label: 'Q1', value: 120 }, { label: 'Q2', value: 185 }, { label: 'Q3', value: 210 }, { label: 'Q4', value: 170 }] }) },
        { id: 'c3', type: 'mermaid', source: 'graph LR\n  Data --> Analysis\n  Analysis --> Insights\n  Insights --> Report' },
        { id: 'c4', type: 'md', source: '## Conclusions\n\nSummarize your findings here.' },
      ],
    }, null, 2),
  },
  {
    id: 'asean-infographic',
    icon: '🗺️',
    title: 'ASEAN GDP Infographic',
    desc: 'Choropleth map + bar chart + legend — Visual Capitalist style. Populated with World Bank data.',
    category: 'Infographic',
    accent: '#6366f1',
    filename: 'asean-gdp.infographic',
    content: JSON.stringify({
      version: 1, title: 'ASEAN GDP 2022', width: 1200, height: 760,
      background: '#0f172a',
      elements: [
        { id: 'e1', type: 'text', x: 40, y: 24, w: 1120, h: 52,
          data: { content: 'ASEAN Economies by GDP', fontSize: 38, fontWeight: '700', color: '#f8fafc', align: 'left', fontFamily: 'system-ui' } },
        { id: 'e2', type: 'text', x: 40, y: 78, w: 700, h: 28,
          data: { content: 'Gross Domestic Product (USD billions), 2022', fontSize: 13, fontWeight: '400', color: '#94a3b8', align: 'left', fontFamily: 'system-ui' } },
        { id: 'e3', type: 'map', x: 40, y: 116, w: 600, h: 520,
          data: { map: 'asean', colorScale: 'greens', nullColor: '#1e293b', unit: 'USD bn',
                  values: { ID: 1319, PH: 404, VN: 409, TH: 495, MY: 399, SG: 466, MM: 65, KH: 28, LA: 15, BN: 14 },
                  dataSource: { type: 'worldbank', indicator: 'NY.GDP.MKTP.CD', year: 2022 } } },
        { id: 'e4', type: 'chart', x: 660, y: 116, w: 500, h: 440,
          data: { chartType: 'bar', title: 'GDP by Country (USD billions)', barColor: '#4ade80', labelColor: '#94a3b8',
                  data: [{ label: 'Indonesia', value: 1319, color: '#4ade80' }, { label: 'Thailand', value: 495, color: '#34d399' }, { label: 'Vietnam', value: 409, color: '#6ee7b7' }, { label: 'Philippines', value: 404, color: '#a7f3d0' }, { label: 'Malaysia', value: 399, color: '#bbf7d0' }, { label: 'Singapore', value: 466, color: '#d1fae5' }] } },
        { id: 'e5', type: 'legend', x: 40, y: 660, w: 300, h: 52,
          data: { style: 'gradient', title: 'GDP (USD billions)', colorRange: ['#bbf7d0', '#14532d'], minLabel: 'Smaller', maxLabel: 'Larger', labelColor: '#64748b' } },
        { id: 'e6', type: 'text', x: 40, y: 728, w: 800, h: 24,
          data: { content: 'Source: World Bank, 2022', fontSize: 11, fontWeight: '400', color: '#475569', align: 'left', fontFamily: 'system-ui' } },
      ],
    }, null, 2),
  },
  {
    id: 'event-timeline',
    icon: '⏱',
    title: 'Event Timeline',
    desc: 'Visualize a sequence of milestones in chronological order.',
    category: 'Timeline',
    accent: '#e94560',
    filename: 'events.timeline',
    content: JSON.stringify([
      { date: '2024-01-15', title: 'Project Kickoff', description: 'Initial planning and team formation' },
      { date: '2024-03-01', title: 'Phase 1 Complete', description: 'Core features shipped and tested' },
      { date: '2024-06-15', title: 'Beta Launch', description: 'Public beta with early adopters' },
      { date: '2024-09-01', title: 'v1.0 Release', description: 'Full public launch' },
      { date: '2025-01-01', title: 'Series A', description: 'Funding round completed' },
    ], null, 2),
  },
];

// ── Brand injection ───────────────────────────────────────────────────────────

function applyBrandToContent(item, brand) {
  if (!brand) return item.content;

  if (item.category === 'Map Video') {
    try {
      const doc = JSON.parse(item.content);
      doc.style = {
        bgColor: brand.background,
        landColor: brand.surface,
        borderColor: brand.border,
        highlightColor: brand.primary,
        labelColor: brand.text,
      };
      return JSON.stringify(doc, null, 2);
    } catch { return item.content; }
  }

  if (item.category === 'Chart') {
    try {
      const doc = JSON.parse(item.content);
      const palette = [brand.primary, brand.secondary, brand.accent, brand.surface, brand.border];
      if (doc.type === 'bar' && Array.isArray(doc.data)) {
        doc.data = doc.data.map((d, i) => ({ ...d, color: palette[i % palette.length] }));
      }
      return JSON.stringify(doc, null, 2);
    } catch { return item.content; }
  }

  if (item.category === 'Diagram' && item.filename.endsWith('.mermaid')) {
    const initBlock = `%%{init: {'theme': 'base', 'themeVariables': {
  'primaryColor': '${brand.primary}',
  'primaryTextColor': '${brand.text}',
  'primaryBorderColor': '${brand.border}',
  'lineColor': '${brand.secondary}',
  'secondaryColor': '${brand.secondary}',
  'tertiaryColor': '${brand.background}',
  'background': '${brand.background}',
  'mainBkg': '${brand.surface}',
  'fontFamily': '${brand.font}'
}}}%%`;
    return `${initBlock}\n${item.content}`;
  }

  return item.content;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function GalleryHome() {
  const [creating, setCreating] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const activeProjectId = useStore(s => s.activeProjectId);
  const projects        = useStore(s => s.projects);
  const createProject   = useStore(s => s.createProject);
  const createFile      = useStore(s => s.createFile);
  const updateFileContent = useStore(s => s.updateFileContent);
  const saveFile        = useStore(s => s.saveFile);
  const openProject     = useStore(s => s.openProject);

  const projectBrand = projects.find(p => p.id === activeProjectId)?.brand ?? null;

  const handleUseTemplate = useCallback(async (item) => {
    setCreating(item.id);
    setErrorMsg('');
    try {
      let projectId = activeProjectId;

      // Ensure we have a project to put the file in
      if (!projectId) {
        if (projects.length > 0) {
          projectId = projects[0].id;
          await openProject(projectId, false);
        } else {
          await createProject('My Projects');
          // createProject sets activeProjectId in the store
          projectId = useStore.getState().activeProjectId || useStore.getState().projects[0]?.id;
        }
      }
      if (!projectId) throw new Error('Could not find or create a project.');

      // createFile creates with default template content and opens the file
      await createFile(projectId, item.filename);

      // Immediately overwrite content with gallery template (brand-aware)
      const fileId = `${projectId}/${item.filename}`;
      const finalContent = applyBrandToContent(item, useStore.getState().projects.find(p => p.id === projectId)?.brand ?? null);
      updateFileContent(fileId, finalContent);
      saveFile(fileId);
    } catch (e) {
      setErrorMsg(e.message || 'Failed to create file.');
    } finally {
      setCreating(null);
    }
  }, [activeProjectId, projects, createProject, createFile, updateFileContent, saveFile, openProject]);

  const mapItems   = GALLERY_ITEMS.filter(i => i.category === 'Map Video');
  const otherItems = GALLERY_ITEMS.filter(i => i.category !== 'Map Video');

  return (
    <div className="gallery-home">
      {/* Header */}
      <div className="gallery-header">
        <div className="gallery-logo-mark">
          <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
            <circle cx="16" cy="16" r="14" stroke="url(#gl1)" strokeWidth="2.5"/>
            <path d="M7 16 Q10 9 16 16 Q22 23 25 16" stroke="url(#gl1)" strokeWidth="2.5"
                  strokeLinecap="round" fill="none"/>
            <defs>
              <linearGradient id="gl1" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
                <stop stopColor="#2563eb"/>
                <stop offset="1" stopColor="#06b6d4"/>
              </linearGradient>
            </defs>
          </svg>
        </div>
        <div>
          <h1 className="gallery-title">Render Studio</h1>
          <p className="gallery-tagline">Turn data and diagrams into animated video — without writing a script.</p>
        </div>
      </div>

      {errorMsg && <div className="gallery-error">{errorMsg}</div>}

      {/* Animated Maps section */}
      <div className="gallery-section">
        <div className="gallery-section-header">
          <span className="gallery-section-label" style={{ color: '#06b6d4' }}>Animated Maps</span>
          <span className="gallery-section-hint">Renders to GIF or MP4 via Manim</span>
        </div>
        <div className="gallery-grid">
          {mapItems.map(item => (
            <GalleryCard
              key={item.id}
              item={item}
              creating={creating}
              onUse={handleUseTemplate}
            />
          ))}
        </div>
      </div>

      {/* Charts, Diagrams, Notebooks section */}
      <div className="gallery-section">
        <div className="gallery-section-header">
          <span className="gallery-section-label" style={{ color: '#94a3b8' }}>Charts, Diagrams & Notebooks</span>
        </div>
        <div className="gallery-grid">
          {otherItems.map(item => (
            <GalleryCard
              key={item.id}
              item={item}
              creating={creating}
              onUse={handleUseTemplate}
            />
          ))}
        </div>
      </div>

      <div className="gallery-footer">
        {activeProjectId
          ? projectBrand
            ? '✦ Brand active — templates will use your project colors automatically.'
            : 'Open a file from the sidebar, or use a template above to get started.'
          : 'No project selected — templates will create one automatically, or use + in the sidebar.'}
      </div>
    </div>
  );
}

function GalleryCard({ item, creating, onUse }) {
  const isCreating = creating === item.id;
  return (
    <div className="gallery-card">
      <div className="gallery-card-top">
        <span className="gallery-card-icon">{item.icon}</span>
        <span className="gallery-card-category" style={{ color: item.accent }}>{item.category}</span>
      </div>
      <h4 className="gallery-card-title">{item.title}</h4>
      <p className="gallery-card-desc">{item.desc}</p>
      <button
        className="gallery-card-btn"
        onClick={() => onUse(item)}
        disabled={creating !== null}
        style={{ '--accent': item.accent }}
      >
        {isCreating ? 'Creating…' : 'Use template →'}
      </button>
    </div>
  );
}
