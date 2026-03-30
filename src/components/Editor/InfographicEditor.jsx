/**
 * InfographicEditor — main editor for .infographic files.
 *
 * Architecture:
 *  - Local `doc` state (parsed JSON) is the source of truth during editing.
 *  - Changes debounce-save to the file store (updateFileContent + saveFile).
 *  - Undo/redo via in-memory stacks.
 *  - Left: toolbar + canvas. Right: properties panel (240px).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import useStore from '../../store/index.js';
import { useDebounce } from './editorTheme.js';
import { downloadBlob } from '../../utils/export.js';
import InfographicToolbar        from './InfographicToolbar.jsx';
import InfographicCanvas         from './InfographicCanvas.jsx';
import InfographicPropertiesPanel from './InfographicPropertiesPanel.jsx';

// ── Helpers ───────────────────────────────────────────────────────────────────

function uid() { return Math.random().toString(36).slice(2, 9); }

function parseDoc(raw) {
  try {
    const d = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (d?.version && Array.isArray(d?.elements)) return d;
  } catch {}
  return { version: 1, title: 'Untitled', width: 1200, height: 630,
           background: '#0f172a', elements: [] };
}

// Default data for new elements
const DEFAULTS = {
  map: (x, y) => ({
    id: uid(), type: 'map',
    x, y, w: 560, h: 460,
    data: {
      map: 'world', colorScale: 'blues', nullColor: '#334155', unit: '',
      values: {},
      dataSource: { type: 'manual' },
    },
  }),
  chart: (x, y) => ({
    id: uid(), type: 'chart',
    x, y, w: 460, h: 360,
    data: {
      chartType: 'bar', title: 'Chart Title', barColor: '#38bdf8', labelColor: '#94a3b8',
      data: [
        { label: 'A', value: 100, color: '#38bdf8' },
        { label: 'B', value: 80,  color: '#818cf8' },
        { label: 'C', value: 60,  color: '#34d399' },
      ],
    },
  }),
  text: (x, y) => ({
    id: uid(), type: 'text',
    x, y, w: 600, h: 56,
    data: {
      content: 'Title', fontSize: 36, fontWeight: '700',
      color: '#f8fafc', align: 'left', fontFamily: 'system-ui',
    },
  }),
  legend: (x, y) => ({
    id: uid(), type: 'legend',
    x, y, w: 300, h: 56,
    data: {
      style: 'gradient', title: 'Scale', colorRange: ['#c6e8ff', '#08306b'],
      minLabel: 'Low', maxLabel: 'High', labelColor: '#94a3b8',
    },
  }),
};

// ── Templates ─────────────────────────────────────────────────────────────────

const INFOGRAPHIC_TEMPLATES = {
  'ASEAN GDP 2022': {
    version: 1, title: 'ASEAN GDP 2022', width: 1200, height: 630,
    background: '#0f172a',
    elements: [
      { id: 'e1', type: 'text', x: 40, y: 24, w: 1120, h: 52,
        data: { content: 'ASEAN Economies by GDP', fontSize: 38, fontWeight: '700',
                color: '#f8fafc', align: 'left', fontFamily: 'system-ui' } },
      { id: 'e2', type: 'text', x: 40, y: 78, w: 700, h: 28,
        data: { content: 'Gross Domestic Product (USD billions), 2022', fontSize: 13, fontWeight: '400',
                color: '#94a3b8', align: 'left', fontFamily: 'system-ui' } },
      { id: 'e3', type: 'map', x: 40, y: 116, w: 600, h: 520,
        data: { map: 'asean', colorScale: 'greens', nullColor: '#1e293b', unit: 'USD bn',
                values: { ID: 1319, PH: 404, VN: 409, TH: 495, MY: 399, SG: 466, MM: 65, KH: 28, LA: 15, BN: 14 },
                dataSource: { type: 'worldbank', indicator: 'NY.GDP.MKTP.CD', year: 2022 } } },
      { id: 'e4', type: 'chart', x: 660, y: 116, w: 500, h: 440,
        data: { chartType: 'bar', title: 'GDP by Country (USD billions)',
                barColor: '#4ade80', labelColor: '#94a3b8',
                data: [
                  { label: 'Indonesia', value: 1319, color: '#4ade80' },
                  { label: 'Thailand',  value: 495,  color: '#34d399' },
                  { label: 'Vietnam',   value: 409,  color: '#6ee7b7' },
                  { label: 'Philippines', value: 404, color: '#a7f3d0' },
                  { label: 'Malaysia',  value: 399,  color: '#bbf7d0' },
                  { label: 'Singapore', value: 466,  color: '#d1fae5' },
                ] } },
      { id: 'e5', type: 'legend', x: 40, y: 558, w: 300, h: 52,
        data: { style: 'gradient', title: 'GDP (USD billions)',
                colorRange: ['#bbf7d0', '#14532d'], minLabel: 'Smaller', maxLabel: 'Larger',
                labelColor: '#64748b' } },
      { id: 'e6', type: 'text', x: 40, y: 600, w: 800, h: 24,
        data: { content: 'Source: World Bank, 2022', fontSize: 11, fontWeight: '400',
                color: '#475569', align: 'left', fontFamily: 'system-ui' } },
    ],
  },

  'Philippines Regions': {
    version: 1, title: 'Philippines Regions by Population', width: 1200, height: 630,
    background: '#0f172a',
    elements: [
      { id: 'e1', type: 'text', x: 40, y: 24, w: 1120, h: 52,
        data: { content: 'Philippines: Population by Region', fontSize: 36, fontWeight: '700',
                color: '#fde68a', align: 'left', fontFamily: 'system-ui' } },
      { id: 'e2', type: 'text', x: 40, y: 78, w: 700, h: 28,
        data: { content: 'Philippine Statistics Authority — 2020 Census', fontSize: 13,
                fontWeight: '400', color: '#94a3b8', align: 'left', fontFamily: 'system-ui' } },
      { id: 'e3', type: 'map', x: 40, y: 116, w: 460, h: 440,
        data: { map: 'philippines', colorScale: 'custom', nullColor: '#1e293b', unit: 'people',
                colorRange: ['#fef3c7', '#b45309'],
                values: {
                  // Simplified — key regions by ISO-like codes present in SVG
                  NCR: 13484462, R03: 12422172, R04A: 16195042, R07: 8081988,
                  R11: 5243536, R06: 4547150, R05: 6164172, R02: 3729163,
                },
                dataSource: { type: 'manual' } } },
      { id: 'e4', type: 'chart', x: 520, y: 116, w: 640, h: 400,
        data: { chartType: 'bar', title: 'Top Regions by Population (2020)',
                barColor: '#fbbf24', labelColor: '#94a3b8',
                data: [
                  { label: 'CALABARZON', value: 16195042, color: '#fbbf24' },
                  { label: 'NCR',        value: 13484462, color: '#f59e0b' },
                  { label: 'Central Luzon', value: 12422172, color: '#d97706' },
                  { label: 'Western Visayas', value: 4547150, color: '#b45309' },
                  { label: 'Bicol',      value: 6164172, color: '#92400e' },
                ] } },
      { id: 'e5', type: 'legend', x: 40, y: 560, w: 320, h: 40,
        data: { style: 'gradient', title: 'Population',
                colorRange: ['#fef3c7', '#b45309'], minLabel: 'Lower', maxLabel: 'Higher',
                labelColor: '#64748b' } },
      { id: 'e6', type: 'text', x: 40, y: 600, w: 800, h: 24,
        data: { content: 'Source: Philippine Statistics Authority, 2020 Census', fontSize: 11,
                fontWeight: '400', color: '#475569', align: 'left', fontFamily: 'system-ui' } },
    ],
  },

  'Asia Population Density': {
    version: 1, title: 'Asia — Population Density', width: 1200, height: 630,
    background: '#0f172a',
    elements: [
      { id: 'e1', type: 'text', x: 40, y: 24, w: 1120, h: 52,
        data: { content: 'Asia: Population Density (per km²)', fontSize: 36, fontWeight: '700',
                color: '#f0f6fc', align: 'left', fontFamily: 'system-ui' } },
      { id: 'e2', type: 'text', x: 40, y: 78, w: 700, h: 28,
        data: { content: 'World Bank — 2022 Estimates', fontSize: 13, fontWeight: '400',
                color: '#94a3b8', align: 'left', fontFamily: 'system-ui' } },
      { id: 'e3', type: 'map', x: 40, y: 116, w: 740, h: 440,
        data: { map: 'asia', colorScale: 'plasma', nullColor: '#1e293b', unit: '/km²',
                values: {
                  BD: 1265, SG: 7953, LK: 341, PH: 363, VN: 308, IN: 464,
                  JP: 347, KR: 527, PK: 287, ID: 148, TH: 136, CN: 148, MY: 99,
                },
                dataSource: { type: 'worldbank', indicator: 'EN.POP.DNST', year: 2022 } } },
      { id: 'e4', type: 'chart', x: 800, y: 116, w: 360, h: 380,
        data: { chartType: 'bar', title: 'Most Dense (per km²)',
                barColor: '#f0abfc', labelColor: '#94a3b8',
                data: [
                  { label: 'Singapore', value: 7953, color: '#d946ef' },
                  { label: 'Bangladesh', value: 1265, color: '#c026d3' },
                  { label: 'South Korea', value: 527, color: '#a21caf' },
                  { label: 'India',      value: 464, color: '#86198f' },
                  { label: 'Philippines', value: 363, color: '#701a75' },
                ] } },
      { id: 'e5', type: 'legend', x: 40, y: 560, w: 360, h: 40,
        data: { style: 'gradient', title: 'Population Density (per km²)',
                colorRange: ['#fde68a', '#7c3aed'], minLabel: 'Sparse', maxLabel: 'Dense',
                labelColor: '#64748b' } },
      { id: 'e6', type: 'text', x: 40, y: 602, w: 800, h: 24,
        data: { content: 'Source: World Bank, 2022', fontSize: 11, fontWeight: '400',
                color: '#475569', align: 'left', fontFamily: 'system-ui' } },
    ],
  },

  'World Military Spending': {
    version: 1, title: 'World Military Spending', width: 1200, height: 630,
    background: '#0f172a',
    elements: [
      { id: 'e1', type: 'text', x: 40, y: 24, w: 1120, h: 52,
        data: { content: 'Military Spending (% of GDP)', fontSize: 36, fontWeight: '700',
                color: '#fecaca', align: 'left', fontFamily: 'system-ui' } },
      { id: 'e2', type: 'text', x: 40, y: 78, w: 700, h: 28,
        data: { content: 'World Bank — 2022 Estimates', fontSize: 13, fontWeight: '400',
                color: '#94a3b8', align: 'left', fontFamily: 'system-ui' } },
      { id: 'e3', type: 'map', x: 40, y: 116, w: 740, h: 430,
        data: { map: 'world', colorScale: 'reds', nullColor: '#1e293b', unit: '% GDP',
                values: {
                  US: 3.5, RU: 4.1, CN: 1.6, SA: 6.0, UA: 34.0, IL: 4.5,
                  GB: 2.1, FR: 2.1, DE: 1.4, IN: 2.4, PK: 4.0, KP: 25.0,
                },
                dataSource: { type: 'worldbank', indicator: 'MS.MIL.XPND.GD.ZS', year: 2022 } } },
      { id: 'e4', type: 'chart', x: 800, y: 116, w: 360, h: 440,
        data: { chartType: 'bar', title: 'Top Spenders (% GDP)',
                barColor: '#f87171', labelColor: '#94a3b8',
                data: [
                  { label: 'Ukraine',      value: 34.0, color: '#ef4444' },
                  { label: 'N. Korea',     value: 25.0, color: '#dc2626' },
                  { label: 'Saudi Arabia', value: 6.0,  color: '#b91c1c' },
                  { label: 'Russia',       value: 4.1,  color: '#991b1b' },
                  { label: 'Israel',       value: 4.5,  color: '#7f1d1d' },
                ] } },
      { id: 'e5', type: 'legend', x: 40, y: 552, w: 360, h: 40,
        data: { style: 'gradient', title: 'Military Spending (% GDP)',
                colorRange: ['#fecaca', '#7f1d1d'], minLabel: 'Lower', maxLabel: 'Higher',
                labelColor: '#64748b' } },
      { id: 'e6', type: 'text', x: 40, y: 598, w: 800, h: 24,
        data: { content: 'Source: World Bank, 2022', fontSize: 11, fontWeight: '400',
                color: '#475569', align: 'left', fontFamily: 'system-ui' } },
    ],
  },

  'EU Trade Balance': {
    version: 1, title: 'EU Trade Balance', width: 1200, height: 630,
    background: '#0f172a',
    elements: [
      { id: 'e1', type: 'text', x: 40, y: 24, w: 1120, h: 52,
        data: { content: 'European Union: GDP per Capita', fontSize: 36, fontWeight: '700',
                color: '#bfdbfe', align: 'left', fontFamily: 'system-ui' } },
      { id: 'e2', type: 'text', x: 40, y: 78, w: 700, h: 28,
        data: { content: 'GDP per capita, USD — World Bank 2022', fontSize: 13, fontWeight: '400',
                color: '#94a3b8', align: 'left', fontFamily: 'system-ui' } },
      { id: 'e3', type: 'map', x: 40, y: 116, w: 620, h: 520,
        data: { map: 'europe', colorScale: 'blues', nullColor: '#1e293b', unit: 'USD',
                values: {
                  LU: 127600, IE: 103500, DK: 68000, SE: 57200, NL: 57000,
                  AT: 53400, FI: 52800, BE: 50600, DE: 48400, FR: 43800,
                  IT: 34800, ES: 30100, PL: 18600, RO: 14900, BG: 13500,
                },
                dataSource: { type: 'worldbank', indicator: 'NY.GDP.PCAP.CD', year: 2022 } } },
      { id: 'e4', type: 'chart', x: 680, y: 116, w: 480, h: 460,
        data: { chartType: 'bar', title: 'GDP per Capita (USD)',
                barColor: '#60a5fa', labelColor: '#94a3b8',
                data: [
                  { label: 'Luxembourg', value: 127600, color: '#3b82f6' },
                  { label: 'Ireland',    value: 103500, color: '#2563eb' },
                  { label: 'Denmark',    value: 68000,  color: '#1d4ed8' },
                  { label: 'Sweden',     value: 57200,  color: '#1e40af' },
                  { label: 'Netherlands', value: 57000, color: '#1e3a8a' },
                  { label: 'Germany',    value: 48400,  color: '#172554' },
                ] } },
      { id: 'e5', type: 'legend', x: 40, y: 660, w: 360, h: 52,
        data: { style: 'gradient', title: 'GDP per Capita (USD)',
                colorRange: ['#dbeafe', '#1e3a8a'], minLabel: 'Lower', maxLabel: 'Higher',
                labelColor: '#64748b' } },
      { id: 'e6', type: 'text', x: 40, y: 715, w: 800, h: 24,
        data: { content: 'Source: World Bank, 2022', fontSize: 11, fontWeight: '400',
                color: '#475569', align: 'left', fontFamily: 'system-ui' } },
    ],
  },
};

// ── Editor component ──────────────────────────────────────────────────────────

export default function InfographicEditor({ fileId }) {
  const openFiles       = useStore(s => s.openFiles);
  const updateContent   = useStore(s => s.updateFileContent);
  const saveFile        = useStore(s => s.saveFile);

  const file    = openFiles.find(f => f.id === fileId);
  const rawContent = file?.content ?? '';
  const isDirty    = file?.isDirty ?? false;

  const [doc, setDocState]     = useState(() => parseDoc(rawContent));
  const [selectedId, setSelectedId] = useState(null);
  const [exporting, setExporting]   = useState(false);   // 'idle'|'exporting'|'copying'|'done'|'copied'

  const undoStack = useRef([]);
  const redoStack = useRef([]);

  const canvasRef = useRef(null);

  // Sync doc → file store (debounced)
  const debouncedSave = useDebounce(() => saveFile(fileId), 1500);

  const setDoc = useCallback((next, skipUndo = false) => {
    if (!skipUndo) {
      undoStack.current.push(doc);
      if (undoStack.current.length > 50) undoStack.current.shift();
      redoStack.current = [];
    }
    setDocState(next);
    const raw = JSON.stringify(next, null, 2);
    updateContent(fileId, raw);
    debouncedSave();
  }, [doc, fileId, updateContent, debouncedSave]);

  // Sync incoming content changes (e.g. from another tab)
  useEffect(() => {
    const parsed = parseDoc(rawContent);
    setDocState(prev => {
      if (JSON.stringify(prev) === JSON.stringify(parsed)) return prev;
      return parsed;
    });
  }, [rawContent]);

  // ⌘S
  useEffect(() => {
    const h = (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); saveFile(fileId); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [fileId, saveFile]);

  const handleUndo = () => {
    const prev = undoStack.current.pop();
    if (!prev) return;
    redoStack.current.push(doc);
    setDocState(prev);
    updateContent(fileId, JSON.stringify(prev, null, 2));
  };

  const handleRedo = () => {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push(doc);
    setDocState(next);
    updateContent(fileId, JSON.stringify(next, null, 2));
  };

  const handleAdd = (type) => {
    const x = Math.round(doc.width  * 0.1);
    const y = Math.round(doc.height * 0.1);
    const el = DEFAULTS[type]?.(x, y);
    if (!el) return;
    setDoc({ ...doc, elements: [...doc.elements, el] });
    setSelectedId(el.id);
  };

  const handleUpdateElement = useCallback((id, patch) => {
    setDoc({
      ...doc,
      elements: doc.elements.map(e => e.id === id ? { ...e, ...patch } : e),
    });
  }, [doc, setDoc]);

  const handleUpdateElementData = useCallback((id, dataPatch) => {
    setDoc({
      ...doc,
      elements: doc.elements.map(e =>
        e.id === id ? { ...e, data: { ...e.data, ...dataPatch } } : e
      ),
    });
  }, [doc, setDoc]);

  const handleDeleteElement = useCallback((id) => {
    setDoc({ ...doc, elements: doc.elements.filter(e => e.id !== id) });
    setSelectedId(null);
  }, [doc, setDoc]);

  const handleUpdateCanvas = (patch) => setDoc({ ...doc, ...patch });

  // Fix SVG percentage dimensions before html2canvas rasterisation
  const prepareCanvasForExport = (el) => {
    el.querySelectorAll('svg').forEach(svg => {
      const rect = svg.getBoundingClientRect();
      if (rect.width > 0)  svg.setAttribute('width',  String(Math.round(rect.width)));
      if (rect.height > 0) svg.setAttribute('height', String(Math.round(rect.height)));
    });
  };

  const buildBlob = async () => {
    const el = canvasRef.current;
    if (!el) return null;
    prepareCanvasForExport(el);
    const h2c = (await import('html2canvas')).default;
    const canvas = await h2c(el, {
      scale: 2,
      backgroundColor: null,   // preserve element's own dark background
      useCORS: true,
      logging: false,
    });
    return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  };

  const handleExport = async () => {
    if (exporting) return;
    setExporting('exporting');
    try {
      const blob = await buildBlob();
      if (!blob) return;
      const name = (doc.title || 'infographic').replace(/\s+/g, '-').toLowerCase() + '.png';
      downloadBlob(blob, name);
      setExporting('done');
      setTimeout(() => setExporting(false), 2000);
    } catch {
      setExporting(false);
    }
  };

  const handleCopy = async () => {
    if (exporting) return;
    setExporting('copying');
    try {
      const blob = await buildBlob();
      if (!blob) return;
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setExporting('copied');
      setTimeout(() => setExporting(false), 2000);
    } catch {
      // Clipboard API unsupported — fall back to download
      const blob = await buildBlob();
      if (blob) {
        const name = (doc.title || 'infographic').replace(/\s+/g, '-').toLowerCase() + '.png';
        downloadBlob(blob, name);
      }
      setExporting(false);
    }
  };

  const selectedElement = doc.elements.find(e => e.id === selectedId) ?? null;

  return (
    <div className="ig-editor">
      {/* Toolbar */}
      <InfographicToolbar
        doc={doc}
        isDirty={isDirty}
        selectedId={selectedId}
        onAdd={handleAdd}
        onDelete={() => selectedId && handleDeleteElement(selectedId)}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onExport={handleExport}
        onCopy={handleCopy}
        exporting={exporting}
        canUndo={undoStack.current.length > 0}
        canRedo={redoStack.current.length > 0}
      />

      {/* Template picker */}
      <div className="ig-template-bar">
        <span style={{ fontSize: 10, color: 'var(--color-dim)', fontFamily: 'var(--font-mono)' }}>
          Templates:
        </span>
        {Object.keys(INFOGRAPHIC_TEMPLATES).map(name => (
          <button
            key={name}
            className="editor-template-btn"
            style={{ fontSize: 10 }}
            onClick={() => {
              setDoc(INFOGRAPHIC_TEMPLATES[name]);
              setSelectedId(null);
            }}
          >
            {name}
          </button>
        ))}
      </div>

      {/* Body: canvas + properties panel */}
      <div className="ig-body">
        <InfographicCanvas
          doc={doc}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onUpdateElement={handleUpdateElement}
          onDeleteElement={handleDeleteElement}
          canvasRef={canvasRef}
        />
        <InfographicPropertiesPanel
          doc={doc}
          selectedElement={selectedElement}
          onUpdateElement={handleUpdateElement}
          onUpdateCanvas={handleUpdateCanvas}
        />
      </div>
    </div>
  );
}
