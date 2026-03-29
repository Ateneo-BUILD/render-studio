/**
 * NotebookEditor — multi-cell notebook editor (Jupyter-style).
 *
 * File format: { version: 1, cells: [{id, type, source, output?, executionCount?}] }
 * Cell types:  md | mermaid | chart | timeline | qr | image | code
 *
 * Features:
 * - Cells with executionCount load directly in output mode (cached).
 * - Running a cell captures + caches HTML/SVG for md and mermaid cells.
 * - Execution count shown in left gutter: [N] / [ ] / [*]
 * - Source edits clear the cached output (marks it stale).
 * - Type change clears both output and execution count.
 * - AI apply automatically runs the cell after inserting the result.
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import useStore from '../../store/index.js';
import { useDebounce } from './editorTheme.js';
import AIGeneratePanel from './AIGeneratePanel.jsx';
import ChartPreview from '../Preview/ChartPreview.jsx';
import TimelinePreview from '../Preview/TimelinePreview.jsx';
import { generateNotebookImageCell, getImageGenStatus, getProjectFileUrl, readFile } from '../../api.js';
import { getLatestGeneratedImage, parseImageAsset } from '../../utils/imageAssets.js';

// ── Constants ─────────────────────────────────────────────────────────────────

const CELL_TYPES = ['md', 'mermaid', 'chart', 'timeline', 'qr', 'image', 'code'];

const CELL_AI_HINTS = {
  md:       'Output ONLY plain Markdown — no code fences wrapping the whole response.',
  mermaid:  'Output ONLY valid Mermaid diagram syntax — no code fences, no explanation. ' +
            'Supported: flowchart, sequenceDiagram, classDiagram, stateDiagram-v2, erDiagram, gantt.',
  chart:    'Output ONLY a valid JSON chart spec: { "type": "bar"|"racingbar"|"voronoi", "title": "...", ' +
            '"data": [{ "label": "...", "value": N }] }. No markdown, no fences.',
  timeline: 'Output ONLY a valid JSON array: ' +
            '[{ "date": "YYYY-MM-DD", "title": "string", "description": "string" }]. No markdown.',
  qr:       'Output ONLY the URL or text to encode in the QR code — nothing else.',
  image:    'Output ONLY an image generation prompt sentence or short paragraph — no filenames, no markdown fences.',
  code:     'Output ONLY plain code — no markdown fences wrapping the whole response.',
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function nanoid() {
  return Math.random().toString(36).slice(2, 10);
}

function buildNotebookAiContext(cells, activeCellId) {
  const siblings = cells
    .filter(cell => cell.id !== activeCellId)
    .map((cell, index) => {
      const source = (cell.source || '').trim();
      if (!source) return null;
      return `Cell ${index + 1} [${cell.type}]\n${source}`;
    })
    .filter(Boolean);

  if (siblings.length === 0) return '';
  return siblings.join('\n\n---\n\n');
}

function canScroll(el, deltaY) {
  if (!(el instanceof HTMLElement)) return false;
  const style = window.getComputedStyle(el);
  const overflowY = style.overflowY || style.overflow;
  const isScrollable = /(auto|scroll|overlay)/.test(overflowY) && el.scrollHeight > el.clientHeight + 1;
  if (!isScrollable) return false;
  if (deltaY < 0) return el.scrollTop > 0;
  if (deltaY > 0) return el.scrollTop + el.clientHeight < el.scrollHeight - 1;
  return false;
}

function parseNotebook(raw) {
  try {
    const nb = JSON.parse(raw);
    if (nb && nb.version === 1 && Array.isArray(nb.cells)) return nb;
  } catch { /* ignore */ }
  return { version: 1, cells: [] };
}

function serializeNotebook(nb) {
  return JSON.stringify(nb, null, 2) + '\n';
}

function looksLikeUrl(value = '') {
  return /^(https?:)?\/\//i.test(value) || /^data:/i.test(value) || /^blob:/i.test(value) || value.startsWith('/');
}

function parseNotebookImageReference(source, projectId, projectFiles = []) {
  const raw = String(source || '').trim();
  if (!raw) {
    return { src: '', caption: '', error: 'No image source yet. Add a project image filename, `.image` asset, or direct URL.', pendingAsset: null };
  }

  const markdownMatch = raw.match(/^!\[(.*?)\]\((.+?)\)$/);
  const value = markdownMatch ? markdownMatch[2].trim() : raw;
  const alt = markdownMatch ? markdownMatch[1].trim() : '';

  if (looksLikeUrl(value)) {
    return {
      src: value,
      caption: alt || (markdownMatch ? '' : ''),
      error: '',
      pendingAsset: null,
    };
  }

  const match = projectFiles.find((file) => file.name === value);
  if (!match) {
    return {
      src: '',
      caption: '',
      error: 'Image cell source must be a project image filename, a `.image` asset filename, a direct URL, or Markdown image syntax like `![alt](cover.png)`.',
      pendingAsset: null,
    };
  }

  if (match.type === 'image') {
    return {
      src: '',
      caption: alt || value,
      error: '',
      pendingAsset: value,
    };
  }

  const isRenderableImage = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(match.type);
  if (!isRenderableImage) {
    return {
      src: '',
      caption: '',
      error: `Project file "${value}" is not a renderable image file.`,
      pendingAsset: null,
    };
  }

  return {
    src: getProjectFileUrl(projectId, value),
    caption: alt || value,
    error: '',
    pendingAsset: null,
  };
}

/**
 * Capture rendered output HTML/SVG for cacheable cell types (md, mermaid).
 * Returns null for types that always render live from source (chart, timeline, qr, image, code).
 */
async function captureOutput(type, source, cellId) {
  const src = source?.trim() || '';
  if (!src) return null;

  if (type === 'md') {
    const [{ marked }, { default: DOMPurify }] = await Promise.all([
      import('marked'),
      import('dompurify'),
    ]);
    return DOMPurify.sanitize(marked.parse(src));
  }

  if (type === 'mermaid') {
    try {
      const mermaid = (await import('mermaid')).default;
      mermaid.initialize({ startOnLoad: false, theme: 'dark' });
      const renderId = `capture-${cellId}-${Date.now()}`;
      const { svg } = await mermaid.render(renderId, src);
      return svg;
    } catch (e) {
      return `<span class="nb-render-error">⚠ Mermaid error: ${e.message}</span>`;
    }
  }

  // chart, timeline, qr, image, code: always render live from source
  return null;
}

// ── Cell output renderers (live) ──────────────────────────────────────────────

function MdOutput({ source }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current) return;
    let cancelled = false;
    (async () => {
      const [{ marked }, { default: DOMPurify }] = await Promise.all([
        import('marked'),
        import('dompurify'),
      ]);
      if (!cancelled && ref.current)
        ref.current.innerHTML = DOMPurify.sanitize(marked.parse(source || ''));
    })();
    return () => { cancelled = true; };
  }, [source]);
  return <div ref={ref} className="notebook-md-output" />;
}

function MermaidOutput({ source, cellId }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current) return;
    if (!source?.trim()) { if (ref.current) ref.current.innerHTML = ''; return; }
    let cancelled = false;
    (async () => {
      try {
        const mermaid = (await import('mermaid')).default;
        mermaid.initialize({ startOnLoad: false, theme: 'dark' });
        const renderId = `nb-mm-${cellId}`;
        const { svg } = await mermaid.render(renderId, source.trim());
        if (!cancelled && ref.current) ref.current.innerHTML = svg;
      } catch (e) {
        if (!cancelled && ref.current)
          ref.current.textContent = `Mermaid error: ${e.message}`;
      }
    })();
    return () => { cancelled = true; };
  }, [source, cellId]);
  return <div ref={ref} className="notebook-svg-output" />;
}

function QrOutput({ source }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    if (!canvasRef.current || !source?.trim()) return;
    (async () => {
      try {
        const QRCode = (await import('qrcode')).default;
        await QRCode.toCanvas(canvasRef.current, source.trim(), { width: 160, margin: 1 });
      } catch { /* ignore */ }
    })();
  }, [source]);
  return <canvas ref={canvasRef} style={{ display: 'block', margin: '0 auto' }} />;
}

function ImageOutput({ source, cachedOutput, projectId, projectFiles }) {
  const baseRef = parseNotebookImageReference(cachedOutput || source, projectId, projectFiles);
  const [resolvedRef, setResolvedRef] = useState(baseRef);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    setResolvedRef(baseRef);
  }, [baseRef.src, baseRef.caption, baseRef.error, baseRef.pendingAsset]);

  useEffect(() => {
    let cancelled = false;

    async function resolveAssetReference() {
      if (!baseRef.pendingAsset || !projectId) return;
      try {
        const { content } = await readFile(projectId, baseRef.pendingAsset);
        if (cancelled) return;
        const asset = parseImageAsset(content, baseRef.pendingAsset);
        const latest = getLatestGeneratedImage(asset);
        if (!latest?.name) {
          setResolvedRef({
            src: '',
            caption: baseRef.caption,
            error: `The image asset "${baseRef.pendingAsset}" has no generated outputs yet.`,
            pendingAsset: null,
          });
          return;
        }
        setResolvedRef({
          src: getProjectFileUrl(projectId, latest.name),
          caption: baseRef.caption || latest.name,
          error: '',
          pendingAsset: null,
        });
      } catch {
        if (!cancelled) {
          setResolvedRef({
            src: '',
            caption: baseRef.caption,
            error: `Could not load the image asset "${baseRef.pendingAsset}".`,
            pendingAsset: null,
          });
        }
      }
    }

    resolveAssetReference();
    return () => {
      cancelled = true;
    };
  }, [baseRef.caption, baseRef.pendingAsset, projectId]);

  const { src, caption, error, pendingAsset } = resolvedRef;

  if (pendingAsset) {
    return <div className="cell-output-empty">Resolving image asset…</div>;
  }

  if (!src || error || failed) {
    return (
      <div className="notebook-image-error">
        {error || 'This image could not be loaded. Check that the filename or URL is valid.'}
      </div>
    );
  }

  return (
    <div className="notebook-image-output">
      <img
        src={src}
        alt={caption || source || 'Notebook image'}
        className="notebook-image-output-img"
        onError={() => setFailed(true)}
      />
      {caption && <div className="notebook-image-caption">{caption}</div>}
    </div>
  );
}

function CodeOutput({ source }) {
  return <pre className="notebook-code-output">{source}</pre>;
}

/**
 * CellOutput — renders cell output.
 * For md/mermaid: uses cachedOutput (HTML string) when available to avoid
 * re-parsing; falls back to live rendering if cache is null.
 * For chart/timeline/qr/code: always live-rendered from source.
 */
function CellOutput({ type, source, cellId, cachedOutput, projectId, projectFiles }) {
  if (!source?.trim()) {
    return <div className="cell-output-empty">No content — switch to edit mode to add some.</div>;
  }

  // Use cached HTML/SVG for md and mermaid (fast, no re-render needed)
  if (cachedOutput && (type === 'md' || type === 'mermaid')) {
    const cls = type === 'md' ? 'notebook-md-output' : 'notebook-svg-output';
    return <div className={cls} dangerouslySetInnerHTML={{ __html: cachedOutput }} />;
  }

  if (type === 'md')       return <MdOutput source={source} />;
  if (type === 'mermaid')  return <MermaidOutput source={source} cellId={cellId} />;
  if (type === 'chart')    return <ChartPreview content={source} />;
  if (type === 'timeline') return <TimelinePreview content={source} />;
  if (type === 'qr')       return <QrOutput source={source} />;
  if (type === 'image')    return <ImageOutput source={source} cachedOutput={cachedOutput} projectId={projectId} projectFiles={projectFiles} />;
  if (type === 'code')     return <CodeOutput source={source} />;
  return null;
}

// ── Individual cell ───────────────────────────────────────────────────────────

function NotebookCell({
  cell, index, total,
  onChangeSource, onRun,
  onDelete, onMoveUp, onMoveDown, onTypeChange,
  onReorder,
  notebookContext,
  projectId,
  projectFiles,
  onGenerateImage,
  imageGenModel,
}) {
  // Start in output mode if the cell has been run before (has an execution count)
  const [showSource, setShowSource] = useState(cell.executionCount == null);
  const [aiOpen,     setAiOpen]     = useState(false);
  const [running,    setRunning]    = useState(false);
  const [runError,   setRunError]   = useState('');
  const [dragOver,   setDragOver]   = useState(false);

  /**
   * Run the cell:
   * - sourceOverride: new source text from AI apply; null means use cell.source
   * - Captures output HTML/SVG for md/mermaid; null for other types
   * - Switches to output view after run
   * - Calls onRun(sourceOverride, capturedOutput) to update parent state
   */
  const handleRun = useCallback(async (sourceOverride) => {
    setRunning(true);
    setRunError('');
    setAiOpen(false);
    const src = sourceOverride ?? cell.source;
    try {
      if (cell.type === 'image') {
        const generatedFile = await onGenerateImage(src);
        setShowSource(false);
        onRun(sourceOverride ?? null, generatedFile);
      } else {
        const output = await captureOutput(cell.type, src, cell.id);
        setShowSource(false);
        onRun(sourceOverride ?? null, output);
      }
    } catch (error) {
      setRunError(error.message || 'Run failed');
      setShowSource(false);
    } finally {
      setRunning(false);
    }
  }, [cell.type, cell.source, cell.id, onGenerateImage, onRun]);

  // AI apply: insert AI result as source and immediately run the cell
  const handleAiApply = useCallback((text) => {
    handleRun(text);
  }, [handleRun]);

  const handleSourceWheel = useCallback((e) => {
    const scrollHost = e.currentTarget.closest('.notebook-editor-wrap');
    if (!scrollHost) return;
    scrollHost.scrollTop += e.deltaY;
    e.preventDefault();
  }, []);

  const lineCount = (cell.source || '').split('\n').length;

  // ── Drag-and-drop reorder ───────────────────────────────────────────────────
  const handleDragStart = useCallback((e) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
  }, [index]);

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback(() => setDragOver(false), []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
    const fromIndex = parseInt(e.dataTransfer.getData('text/plain'), 10);
    if (!Number.isNaN(fromIndex) && fromIndex !== index) {
      onReorder(fromIndex, index);
    }
  }, [index, onReorder]);

  return (
    <div
      className={`notebook-cell${dragOver ? ' drag-over' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >

      {/* ── Drag handle ─────────────────────────────────────────────────── */}
      <div
        className="cell-drag-handle"
        draggable
        onDragStart={handleDragStart}
        title="Drag to reorder"
      >
        ⠿
      </div>

      {/* ── Left execution-count gutter (Jupyter-style) ── */}
      <div className="cell-exec-gutter">
        <span className="cell-exec-in">In</span>
        <span className={`cell-exec-num${running ? ' running' : ''}`}>
          {running
            ? '[*]'
            : cell.executionCount != null
              ? `[${cell.executionCount}]`
              : '[\u00a0]'}
        </span>
      </div>

      {/* ── Cell body (header + AI panel + source/output) ── */}
      <div className="cell-body">

        {/* Header */}
        <div className="notebook-cell-header">
          <span className={`cell-type-badge cell-type-${cell.type}`}>{cell.type}</span>
          <span className="cell-label">Cell {index + 1}</span>

          {/* Type selector */}
          <select
            className="cell-type-select"
            value={cell.type}
            onChange={e => onTypeChange(e.target.value)}
            title="Change cell type"
          >
            {CELL_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
          </select>

          {/* Run / Edit toggle */}
          <button
            className="cell-action-btn"
            onClick={() => showSource ? handleRun() : setShowSource(true)}
            title={showSource ? 'Run cell and cache output' : 'Switch to edit mode'}
            disabled={running}
          >
            {showSource ? (running ? '⏳' : '▶ Run') : '✏ Edit'}
          </button>

          {/* Regenerate — image cells in output mode only */}
          {cell.type === 'image' && !showSource && (
            <button
              className="cell-action-btn"
              onClick={() => handleRun()}
              title="Re-run prompt to generate a new image"
              disabled={running}
            >
              {running ? '⏳' : '↺ Regen'}
            </button>
          )}

          {/* AI generate */}
          <button
            className={`cell-action-btn${aiOpen ? ' active' : ''}`}
            onClick={() => setAiOpen(o => !o)}
            title="Generate with AI"
          >✦ AI</button>

          {/* Move up / down */}
          <button
            className="cell-action-btn"
            onClick={onMoveUp}
            disabled={index === 0}
            title="Move cell up"
          >↑</button>
          <button
            className="cell-action-btn"
            onClick={onMoveDown}
            disabled={index === total - 1}
            title="Move cell down"
          >↓</button>

          {/* Delete */}
          <button
            className="cell-action-btn danger"
            onClick={onDelete}
            title="Delete cell"
          >✕</button>
        </div>

        {/* AI panel */}
        {aiOpen && (
          <AIGeneratePanel
            docType={cell.type}
            systemHint={CELL_AI_HINTS[cell.type] || ''}
            currentContent={cell.source}
            extraContext={notebookContext ? [{
              label: 'Other notebook cells for reference',
              content: notebookContext,
            }] : []}
            onApply={handleAiApply}
            onClose={() => setAiOpen(false)}
          />
        )}

        {runError && (
          <div className="notebook-image-error" style={{ margin: '10px 12px 0' }}>
            {runError}
          </div>
        )}

        {/* Source textarea */}
        {showSource ? (
          <div className="cell-source-area">
            <textarea
              className="cell-source-textarea"
              value={cell.source}
              onChange={e => onChangeSource(e.target.value)}
              onWheel={handleSourceWheel}
              rows={Math.max(3, lineCount + 1)}
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="off"
            />
            {cell.type === 'image' && imageGenModel && (
              <div className="cell-image-model-hint">
                <span className="image-model-badge">{imageGenModel}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="cell-output-area">
            <CellOutput
              type={cell.type}
              source={cell.source}
              cellId={cell.id}
              cachedOutput={cell.output}
              projectId={projectId}
              projectFiles={projectFiles}
            />
          </div>
        )}

      </div>
    </div>
  );
}

// ── Main editor ───────────────────────────────────────────────────────────────

export default function NotebookEditor({ fileId }) {
  const rawContent = useStore(s => s.openFiles.find(f => f.id === fileId)?.content ?? '{}');
  const isDirty    = useStore(s => s.openFiles.find(f => f.id === fileId)?.isDirty  ?? false);
  const projectId  = useStore(s => s.openFiles.find(f => f.id === fileId)?.projectId ?? '');
  const fileName   = useStore(s => s.openFiles.find(f => f.id === fileId)?.name ?? '');
  const projectFiles = useStore(s => s.projectFiles);
  const updateFile = useStore(s => s.updateFileContent);
  const saveFile   = useStore(s => s.saveFile);
  const openProject = useStore(s => s.openProject);

  const [nb, setNb] = useState(() => parseNotebook(rawContent));
  const [imageGenModel, setImageGenModel] = useState('');

  useEffect(() => {
    let cancelled = false;
    getImageGenStatus().then(s => {
      if (!cancelled && s.configured && s.model) setImageGenModel(s.model);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // Global execution counter — initialised from highest existing count in the notebook
  const execCounterRef = useRef(null);
  if (execCounterRef.current === null) {
    execCounterRef.current = nb.cells.reduce(
      (max, c) => Math.max(max, c.executionCount ?? 0), 0
    );
  }

  const debouncedSave = useDebounce((id) => saveFile(id), 1500);

  const commitNb = useCallback((nextNb) => {
    setNb(nextNb);
    updateFile(fileId, serializeNotebook(nextNb));
    debouncedSave(fileId);
  }, [fileId, updateFile, debouncedSave]);

  // ⌘S / Ctrl+S → immediate save
  useEffect(() => {
    const h = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        saveFile(fileId);
      }
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [fileId, saveFile]);

  // ── Cell mutations ─────────────────────────────────────────────────────────

  /**
   * Source edit: update source text, clear cached output (now stale).
   * Execution count is preserved (Jupyter-style: stale until re-run).
   */
  const updateCellSource = useCallback((id, source) => {
    commitNb({
      ...nb,
      cells: nb.cells.map(c =>
        c.id === id ? { ...c, source, output: null } : c
      ),
    });
  }, [nb, commitNb]);

  /**
   * Run: atomically update source (if overridden by AI), cache output HTML/SVG,
   * and increment the global execution counter.
   */
  const runCell = useCallback((id, sourceOverride, capturedOutput) => {
    execCounterRef.current += 1;
    const nextCount = execCounterRef.current;
    commitNb({
      ...nb,
      cells: nb.cells.map(c => {
        if (c.id !== id) return c;
        return {
          ...c,
          ...(sourceOverride != null ? { source: sourceOverride } : {}),
          ...(capturedOutput  != null ? { output: capturedOutput } : {}),
          executionCount: nextCount,
        };
      }),
    });
  }, [nb, commitNb]);

  const runImageCell = useCallback(async (id, prompt) => {
    const trimmedPrompt = String(prompt || '').trim();
    if (!trimmedPrompt) throw new Error('Image prompt is empty.');

    const baseName = (fileName || 'notebook').replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'notebook';
    const result = await generateNotebookImageCell(projectId, trimmedPrompt, `${baseName}-${id}`);
    await openProject(projectId, false);
    return result.imageFile.name;
  }, [fileName, openProject, projectId]);

  /** Type change: clear both output cache and execution count. */
  const changeType = useCallback((id, type) => {
    commitNb({
      ...nb,
      cells: nb.cells.map(c =>
        c.id === id ? { ...c, type, output: null, executionCount: null } : c
      ),
    });
  }, [nb, commitNb]);

  const deleteCell = useCallback((id) => {
    commitNb({ ...nb, cells: nb.cells.filter(c => c.id !== id) });
  }, [nb, commitNb]);

  const moveCell = useCallback((id, dir) => {
    const cells = [...nb.cells];
    const i = cells.findIndex(c => c.id === id);
    const j = i + dir;
    if (j < 0 || j >= cells.length) return;
    [cells[i], cells[j]] = [cells[j], cells[i]];
    commitNb({ ...nb, cells });
  }, [nb, commitNb]);

  const reorderCell = useCallback((fromIndex, toIndex) => {
    if (fromIndex === toIndex) return;
    const cells = [...nb.cells];
    const [moved] = cells.splice(fromIndex, 1);
    cells.splice(toIndex, 0, moved);
    commitNb({ ...nb, cells });
  }, [nb, commitNb]);

  const addCell = useCallback((type = 'md') => {
    commitNb({ ...nb, cells: [...nb.cells, { id: nanoid(), type, source: '' }] });
  }, [nb, commitNb]);

  const handleNotebookWheelCapture = useCallback((e) => {
    const host = e.currentTarget;
    let el = e.target instanceof HTMLElement ? e.target : null;

    while (el && el !== host) {
      if (canScroll(el, e.deltaY)) return;
      el = el.parentElement;
    }

    host.scrollTop += e.deltaY;
    e.preventDefault();
  }, []);

  return (
    <div className="notebook-editor-wrap" onWheelCapture={handleNotebookWheelCapture}>
      {/* Toolbar */}
      <div className="editor-toolbar">
        <span className="file-badge" style={{ background: '#818cf8' }}>.notebook</span>
        <span className="editor-filename">{fileName}</span>
        <span className="save-indicator">{isDirty ? '● unsaved' : '✓ saved'}</span>
      </div>

      {/* Cells */}
      <div className="notebook-cells">
        {nb.cells.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--color-dim)', fontSize: '13px' }}>
            No cells yet — add one below.
          </div>
        ) : (
          nb.cells.map((cell, i) => (
            <NotebookCell
              key={cell.id}
              cell={cell}
              index={i}
              total={nb.cells.length}
              notebookContext={buildNotebookAiContext(nb.cells, cell.id)}
              onChangeSource={(src) => updateCellSource(cell.id, src)}
              onRun={(srcOverride, output) => runCell(cell.id, srcOverride, output)}
              onDelete={() => deleteCell(cell.id)}
              onMoveUp={() => moveCell(cell.id, -1)}
              onMoveDown={() => moveCell(cell.id, +1)}
              onTypeChange={(type) => changeType(cell.id, type)}
              onReorder={reorderCell}
              projectId={projectId}
              projectFiles={projectFiles}
              onGenerateImage={(prompt) => runImageCell(cell.id, prompt)}
              imageGenModel={imageGenModel}
            />
          ))
        )}

        {/* Add cell buttons */}
        <div className="notebook-add-cell">
          {CELL_TYPES.map(t => (
            <button key={t} className="notebook-add-btn" onClick={() => addCell(t)}>
              + {t}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
