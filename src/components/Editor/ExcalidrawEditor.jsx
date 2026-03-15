import { useEffect, useRef, useCallback, Suspense, lazy, useState } from 'react';
import useStore from '../../store/index.js';
import { useDebounce } from './editorTheme.js';
import AIGeneratePanel from './AIGeneratePanel.jsx';

const AI_SYSTEM_HINT = `You are generating Mermaid diagram syntax to be converted into an Excalidraw drawing.
Output ONLY valid Mermaid syntax — no code fences, no markdown, no explanation.
Supported types: flowchart, sequenceDiagram, classDiagram, stateDiagram-v2, erDiagram, gantt.
Default to flowchart LR unless the user specifies otherwise.
Keep node labels short (under 30 chars). Use descriptive edge labels where useful.`;

// Lazy-load Excalidraw (+ its CSS) to keep the initial bundle lean
const ExcalidrawLazy = lazy(() =>
  import('@excalidraw/excalidraw').then((mod) => {
    import('@excalidraw/excalidraw/index.css').catch(() => {});
    return { default: mod.Excalidraw };
  })
);

function parseScene(raw) {
  if (!raw?.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return { elements: parsed, appState: {}, files: {} };
    if (parsed.elements) return parsed;
  } catch { /* fallback to empty */ }
  return null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function getExportScene(content) {
  const scene = parseScene(content) ?? { elements: [], appState: {}, files: {} };
  return {
    elements: (scene.elements || []).filter(el => !el.isDeleted),
    appState: {
      exportBackground: true,
      exportWithDarkMode: false,
      ...(scene.appState || {}),
    },
    files: scene.files || {},
  };
}

// ── Export functions ──────────────────────────────────────────────────────────

async function doExportSVG(content, filename) {
  const { elements, appState, files } = getExportScene(content);
  const { exportToSvg } = await import('@excalidraw/excalidraw');
  const svg = await exportToSvg({ elements, appState, files });
  const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' });
  downloadBlob(blob, filename.replace(/\.excalidraw$/, '.svg'));
}

async function doExportPNG(content, filename) {
  const { elements, appState, files } = getExportScene(content);
  const { exportToBlob } = await import('@excalidraw/excalidraw');
  const blob = await exportToBlob({ elements, appState, files, mimeType: 'image/png' });
  downloadBlob(blob, filename.replace(/\.excalidraw$/, '.png'));
}

// Animated SVG: post-process the static SVG to add stroke-draw CSS animations
async function doExportAnimatedSVG(content, filename) {
  const { elements, appState, files } = getExportScene(content);
  const { exportToSvg } = await import('@excalidraw/excalidraw');
  const svg = await exportToSvg({ elements, appState, files });

  const paths = [...svg.querySelectorAll('path, line, polyline, rect, circle, ellipse')];
  const n = paths.length;

  if (n === 0) {
    // Nothing to animate — just export static SVG
    downloadBlob(
      new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }),
      filename.replace(/\.excalidraw$/, '-animated.svg'),
    );
    return;
  }

  const TOTAL_DRAW = Math.max(1.5, n * 0.12); // ~120ms per element, min 1.5s
  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  let css = '';

  paths.forEach((el, i) => {
    const startT  = (i / Math.max(n - 1, 1)) * TOTAL_DRAW * 0.85;
    const drawDur = Math.min(0.55, TOTAL_DRAW * 0.25);
    const fillDel = startT + drawDur * 0.7;
    const id = `rsp${i}`;
    el.id = id;

    let len = 800;
    try { if (el.getTotalLength) len = el.getTotalLength(); } catch {}

    css += `#${id}{stroke-dasharray:${len};stroke-dashoffset:${len};fill-opacity:0;`
         + `animation:d${i} ${drawDur.toFixed(2)}s ${startT.toFixed(2)}s ease forwards,`
         + `f${i} .25s ${fillDel.toFixed(2)}s ease forwards}`
         + `@keyframes d${i}{to{stroke-dashoffset:0}}`
         + `@keyframes f${i}{to{fill-opacity:1}}`;
  });

  styleEl.textContent = css;
  svg.insertBefore(styleEl, svg.firstChild);

  const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' });
  downloadBlob(blob, filename.replace(/\.excalidraw$/, '-animated.svg'));
}

// Animated GIF: progressive reveal of elements using gifenc
async function doExportGIF(content, filename) {
  const { elements, appState, files } = getExportScene(content);
  const { exportToCanvas } = await import('@excalidraw/excalidraw');
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc');

  if (!elements.length) {
    alert('Nothing to export — draw something first!');
    return;
  }

  const MAX_FRAMES = 20;
  const MAX_DIM    = 480;

  // Pre-render the FULL drawing to lock viewport dimensions for all frames.
  // Computing W/H from a partial batch (first frame) causes later elements
  // to be cropped when they extend beyond the initial bounding box.
  const refCanvas = await exportToCanvas({
    elements,
    appState: { ...appState, exportBackground: true },
    files,
  });
  const scale = Math.min(1, MAX_DIM / Math.max(refCanvas.width, refCanvas.height, 1));
  const W = Math.max(1, Math.round(refCanvas.width  * scale));
  const H = Math.max(1, Math.round(refCanvas.height * scale));

  // Build frame list: progressive reveal of elements
  const step = Math.max(1, Math.ceil(elements.length / MAX_FRAMES));
  const frameCounts = [];
  for (let i = step; i < elements.length; i += step) frameCounts.push(i);
  frameCounts.push(elements.length);

  const frameDelay = Math.round(2500 / frameCounts.length); // total ~2.5s

  // Elements not yet "drawn" get opacity=0 — invisible but still fix the viewport
  const makeSlice = (upTo) =>
    elements.map((el, idx) => (idx < upTo ? el : { ...el, opacity: 0 }));

  const gif = GIFEncoder();

  for (let fi = 0; fi < frameCounts.length; fi++) {
    const canvas = await exportToCanvas({
      elements: makeSlice(frameCounts[fi]),
      appState: { ...appState, exportBackground: true },
      files,
      getDimensions: () => ({ width: W, height: H }),
    });

    const out = document.createElement('canvas');
    out.width  = W;
    out.height = H;
    out.getContext('2d').drawImage(canvas, 0, 0, W, H);

    const ctx     = out.getContext('2d');
    const imgData = ctx.getImageData(0, 0, W, H);
    const rgba    = imgData.data;

    const rgb = new Uint8Array(W * H * 3);
    for (let p = 0; p < W * H; p++) {
      rgb[p * 3]     = rgba[p * 4];
      rgb[p * 3 + 1] = rgba[p * 4 + 1];
      rgb[p * 3 + 2] = rgba[p * 4 + 2];
    }

    const palette = quantize(rgb, 256);
    const index   = applyPalette(rgb, palette);
    const isLast  = fi === frameCounts.length - 1;
    gif.writeFrame(index, W, H, { palette, delay: isLast ? 2000 : frameDelay });
  }

  gif.finish();
  const blob = new Blob([gif.bytes()], { type: 'image/gif' });
  downloadBlob(blob, filename.replace(/\.excalidraw$/, '-animated.gif'));
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function ExcalidrawEditor({ fileId }) {
  const content  = useStore(s => s.openFiles.find(f => f.id === fileId)?.content ?? '');
  const isDirty  = useStore(s => s.openFiles.find(f => f.id === fileId)?.isDirty  ?? false);
  const updateFile = useStore(s => s.updateFileContent);
  const saveFile   = useStore(s => s.saveFile);
  const theme      = useStore(s => s.theme); // 'dark' | 'light'

  const [exporting, setExporting] = useState(null); // null | 'svg' | 'png' | 'asvg' | 'gif'
  const [aiOpen,    setAiOpen]    = useState(false);

  const excalidrawApiRef = useRef(null); // imperative Excalidraw API handle

  const debouncedSave = useDebounce((id) => saveFile(id), 1000);

  // Parse initial data once on mount
  const initialData = useRef(null);
  if (initialData.current === null) {
    initialData.current = parseScene(content) ?? { elements: [], appState: {}, files: {} };
  }

  const onChange = useCallback((elements, appState, files) => {
    import('@excalidraw/excalidraw').then(({ serializeAsJSON }) => {
      const json = serializeAsJSON(elements, appState, files ?? {}, 'local');
      updateFile(fileId, json);
      debouncedSave(fileId);
    });
  }, [fileId, updateFile, debouncedSave]);

  // ⌘S / Ctrl+S → immediate save
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        saveFile(fileId);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [fileId, saveFile]);

  // ── AI generation (Mermaid → Excalidraw) ─────────────────────────────────
  const handleAiApply = useCallback(async (mermaidText) => {
    // Strip accidental markdown code fences the model may emit
    const cleaned = mermaidText
      .replace(/^```(?:mermaid)?\s*/im, '')
      .replace(/\s*```\s*$/m, '')
      .trim();

    if (!cleaned) return;

    try {
      const { parseMermaidToExcalidraw } = await import('@excalidraw/mermaid-to-excalidraw');
      // parseMermaidToExcalidraw returns skeleton elements; convertToExcalidrawElements
      // finalises them with IDs, seeds, versions etc. — required before they will render.
      const { convertToExcalidrawElements } = await import('@excalidraw/excalidraw');

      const { elements: skeletonEls, files: newFiles } = await parseMermaidToExcalidraw(cleaned, {
        fontSize: 16,
      });

      const newEls = convertToExcalidrawElements(skeletonEls);

      const api = excalidrawApiRef.current;
      if (!api) return;

      const existing = api.getSceneElements().filter(el => !el.isDeleted);

      // Place new elements to the right of existing content (with padding)
      let offsetX = 0;
      if (existing.length > 0) {
        offsetX = Math.max(...existing.map(el => el.x + (el.width ?? 0))) + 80;
      }

      const placed = newEls.map(el => ({ ...el, x: el.x + offsetX }));
      const merged = [...existing, ...placed];
      const mergedFiles = { ...api.getFiles(), ...(newFiles ?? {}) };

      // updateScene triggers onChange → persistence is handled automatically
      api.updateScene({ elements: merged, files: mergedFiles });
      setTimeout(() => api.scrollToContent(), 150);

      setAiOpen(false);
    } catch (err) {
      console.error('Mermaid → Excalidraw failed:', err);
      alert(`Conversion failed: ${err.message}\n\nMake sure the Mermaid syntax is valid.`);
    }
  }, [fileId, updateFile, debouncedSave]);

  const handleExport = async (type) => {
    setExporting(type);
    try {
      // Read fresh content at export time
      const currentContent = useStore.getState().openFiles.find(f => f.id === fileId)?.content ?? '';
      const name = useStore.getState().openFiles.find(f => f.id === fileId)?.name ?? 'drawing.excalidraw';
      if      (type === 'svg' ) await doExportSVG        (currentContent, name);
      else if (type === 'png' ) await doExportPNG        (currentContent, name);
      else if (type === 'asvg') await doExportAnimatedSVG(currentContent, name);
      else if (type === 'gif' ) await doExportGIF        (currentContent, name);
    } catch (err) {
      console.error('Excalidraw export failed:', err);
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="excalidraw-editor-wrap">
      {/* Toolbar */}
      <div className="editor-toolbar">
        <span className="file-badge" style={{ background: '#fb923c' }}>.excalidraw</span>
        <span className="editor-filename">
          {useStore.getState().openFiles.find(f => f.id === fileId)?.name ?? ''}
        </span>

        {/* AI generate button */}
        <button
          className={`editor-template-btn${aiOpen ? ' active' : ''}`}
          onClick={() => setAiOpen(o => !o)}
          title="Generate diagram with AI"
        >
          ✦ Generate
        </button>

        {/* Export buttons */}
        <div className="excalidraw-export-group">
          <span className="excalidraw-export-label">Export:</span>
          <button
            className="excalidraw-export-btn"
            onClick={() => handleExport('svg')}
            disabled={!!exporting}
            title="Export as static SVG"
          >
            {exporting === 'svg' ? '…' : 'SVG'}
          </button>
          <button
            className="excalidraw-export-btn"
            onClick={() => handleExport('png')}
            disabled={!!exporting}
            title="Export as PNG"
          >
            {exporting === 'png' ? '…' : 'PNG'}
          </button>
          <button
            className="excalidraw-export-btn excalidraw-export-btn--special"
            onClick={() => handleExport('asvg')}
            disabled={!!exporting}
            title="Export as animated SVG (stroke-draw animation)"
          >
            {exporting === 'asvg' ? '…' : 'Animated SVG'}
          </button>
          <button
            className="excalidraw-export-btn excalidraw-export-btn--special"
            onClick={() => handleExport('gif')}
            disabled={!!exporting}
            title="Export as animated GIF (progressive draw)"
          >
            {exporting === 'gif' ? 'Encoding…' : 'GIF'}
          </button>
        </div>

        <span className="save-indicator">{isDirty ? '● unsaved' : '✓ saved'}</span>
      </div>

      {/* AI Generate panel — floats over canvas */}
      {aiOpen && (
        <AIGeneratePanel
          docType="mermaid"
          systemHint={AI_SYSTEM_HINT}
          onApply={handleAiApply}
          onClose={() => setAiOpen(false)}
        />
      )}

      {/* Excalidraw canvas — fills all remaining height */}
      <div className="excalidraw-canvas-wrap">
        <Suspense fallback={
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--color-dim)', fontSize: '12px' }}>
            Loading Excalidraw…
          </div>
        }>
          <ExcalidrawLazy
            key={fileId}
            initialData={initialData.current}
            onChange={onChange}
            theme={theme === 'light' ? 'light' : 'dark'}
            excalidrawAPI={(api) => { excalidrawApiRef.current = api; }}
            UIOptions={{
              canvasActions: {
                changeViewBackgroundColor: true,
                clearCanvas: true,
                export: { saveFileToDisk: true },
                loadScene: false,
                saveToActiveFile: false,
                toggleTheme: false,
              },
            }}
          />
        </Suspense>
      </div>
    </div>
  );
}
