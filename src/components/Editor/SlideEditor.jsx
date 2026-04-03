/**
 * SlideEditor — top-level component for .rslides files.
 *
 * Layout: SlideSidebar | SlideCanvas | SlidePropertiesPanel
 * Manages slide state, undo/redo, auto-save.
 */

import { useEffect, useRef, useState, useCallback, Suspense, lazy } from 'react';
import useStore from '../../store/index.js';
import { useDebounce } from './editorTheme.js';
import SlideSidebar from './SlideSidebar.jsx';
import SlideEditorToolbar from './SlideEditorToolbar.jsx';
import SlidePropertiesPanel from './SlidePropertiesPanel.jsx';
import SlidePresenter from './SlidePresenter.jsx';
import RichObjectEditor from './RichObjectEditor.jsx';

// Lazy-load the Fabric.js canvas to keep initial bundle lean
const SlideCanvas = lazy(() => import('./SlideCanvas.jsx'));

function nanoid() {
  return Math.random().toString(36).slice(2, 10);
}

function parseSlides(raw) {
  try {
    const doc = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (doc?.slides?.length > 0) return doc;
  } catch { /* ignore */ }
  return {
    version: 1, width: 1920, height: 1080,
    slides: [{
      id: nanoid(), label: 'Slide 1', background: '#ffffff',
      fabricJSON: { version: '6.0.0', objects: [] }, richObjects: [],
    }],
  };
}

function serializeDoc(doc) {
  return JSON.stringify(doc, null, 2);
}

export default function SlideEditor({ fileId }) {
  const openFiles = useStore(s => s.openFiles);
  const updateContent = useStore(s => s.updateFileContent);
  const saveFile = useStore(s => s.saveFile);
  const file = openFiles.find(f => f.id === fileId);

  // Parse slides from file content
  const [doc, setDoc] = useState(() => parseSlides(file?.content));
  const [activeIdx, setActiveIdx] = useState(0);
  const [selectedObj, setSelectedObj] = useState(null);
  const [presenting, setPresenting] = useState(false);
  const [richEditTarget, setRichEditTarget] = useState(null); // { slideIdx, richObj, fabricObj }
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [gridSize, setGridSize] = useState(40);

  const canvasRef = useRef(null);

  // Undo/redo stacks (per session, not per slide for simplicity)
  const undoStack = useRef([]);
  const redoStack = useRef([]);
  const MAX_UNDO = 50;

  // ── Debounced save ─────────────────────────────────────────────────────────
  const debouncedSave = useDebounce(() => saveFile(fileId), 1500);

  // ── Sync doc → store ──────────────────────────────────────────────────────
  const commitDoc = useCallback((newDoc, { skipUndo } = {}) => {
    if (!skipUndo) {
      undoStack.current.push(serializeDoc(doc));
      if (undoStack.current.length > MAX_UNDO) undoStack.current.shift();
      redoStack.current = [];
    }
    setDoc(newDoc);
    updateContent(fileId, serializeDoc(newDoc));
    debouncedSave();
  }, [doc, fileId, updateContent, debouncedSave]);

  // ── Canvas change handler (object moved/added/removed) ────────────────────
  const handleCanvasChange = useCallback(() => {
    if (!canvasRef.current) return;
    const json = canvasRef.current.toJSON();
    const newDoc = { ...doc };
    const slides = [...newDoc.slides];
    slides[activeIdx] = { ...slides[activeIdx], fabricJSON: json };
    newDoc.slides = slides;
    commitDoc(newDoc);
  }, [doc, activeIdx, commitDoc]);

  // ── Save current canvas state to doc (before switching slides) ────────────
  const saveCanvasToDoc = useCallback(() => {
    if (!canvasRef.current) return doc;
    const json = canvasRef.current.toJSON();
    const newDoc = { ...doc };
    const slides = [...newDoc.slides];
    slides[activeIdx] = { ...slides[activeIdx], fabricJSON: json };
    newDoc.slides = slides;
    return newDoc;
  }, [doc, activeIdx]);

  // ── Slide switching ───────────────────────────────────────────────────────
  const switchSlide = useCallback((idx) => {
    if (idx === activeIdx) return;
    const updatedDoc = saveCanvasToDoc();
    setDoc(updatedDoc);
    updateContent(fileId, serializeDoc(updatedDoc));
    setActiveIdx(idx);
    setSelectedObj(null);
  }, [activeIdx, saveCanvasToDoc, fileId, updateContent]);

  // ── Slide management ──────────────────────────────────────────────────────
  const addSlide = useCallback(() => {
    const updatedDoc = saveCanvasToDoc();
    const newSlide = {
      id: nanoid(), label: `Slide ${updatedDoc.slides.length + 1}`,
      background: '#ffffff',
      fabricJSON: { version: '6.0.0', objects: [] }, richObjects: [],
    };
    const newDoc = { ...updatedDoc, slides: [...updatedDoc.slides, newSlide] };
    commitDoc(newDoc);
    setActiveIdx(newDoc.slides.length - 1);
    setSelectedObj(null);
  }, [saveCanvasToDoc, commitDoc]);

  const duplicateSlide = useCallback((idx) => {
    const updatedDoc = saveCanvasToDoc();
    const src = updatedDoc.slides[idx];
    const copy = {
      ...JSON.parse(JSON.stringify(src)),
      id: nanoid(),
      label: src.label + ' (copy)',
    };
    const slides = [...updatedDoc.slides];
    slides.splice(idx + 1, 0, copy);
    const newDoc = { ...updatedDoc, slides };
    commitDoc(newDoc);
    setActiveIdx(idx + 1);
  }, [saveCanvasToDoc, commitDoc]);

  const deleteSlide = useCallback((idx) => {
    if (doc.slides.length <= 1) return;
    const newDoc = { ...doc, slides: doc.slides.filter((_, i) => i !== idx) };
    commitDoc(newDoc);
    if (activeIdx >= newDoc.slides.length) setActiveIdx(newDoc.slides.length - 1);
    else if (activeIdx === idx) setActiveIdx(Math.max(0, idx - 1));
  }, [doc, activeIdx, commitDoc]);

  const reorderSlides = useCallback((fromIdx, toIdx) => {
    const updatedDoc = saveCanvasToDoc();
    const slides = [...updatedDoc.slides];
    const [moved] = slides.splice(fromIdx, 1);
    slides.splice(toIdx, 0, moved);
    const newDoc = { ...updatedDoc, slides };
    commitDoc(newDoc);
    setActiveIdx(toIdx);
  }, [saveCanvasToDoc, commitDoc]);

  // ── Undo / Redo ───────────────────────────────────────────────────────────
  const undo = useCallback(() => {
    if (undoStack.current.length === 0) return;
    redoStack.current.push(serializeDoc(doc));
    const prev = JSON.parse(undoStack.current.pop());
    setDoc(prev);
    updateContent(fileId, serializeDoc(prev));
    debouncedSave();
    // Clamp active index
    if (activeIdx >= prev.slides.length) setActiveIdx(prev.slides.length - 1);
  }, [doc, fileId, updateContent, debouncedSave, activeIdx]);

  const redo = useCallback(() => {
    if (redoStack.current.length === 0) return;
    undoStack.current.push(serializeDoc(doc));
    const next = JSON.parse(redoStack.current.pop());
    setDoc(next);
    updateContent(fileId, serializeDoc(next));
    debouncedSave();
    if (activeIdx >= next.slides.length) setActiveIdx(next.slides.length - 1);
  }, [doc, fileId, updateContent, debouncedSave, activeIdx]);

  // ── Keyboard shortcuts (Cmd+Z, Cmd+Shift+Z, Cmd+S) ───────────────────────
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'z' && e.shiftKey) {
        e.preventDefault();
        redo();
      } else if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        saveFile(fileId);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [undo, redo, fileId, saveFile]);

  // ── Selection handlers ────────────────────────────────────────────────────
  const handleSelect = useCallback((obj) => setSelectedObj(obj), []);
  const handleDeselect = useCallback(() => setSelectedObj(null), []);

  // ── Double-click: edit rich object source ─────────────────────────────────
  const handleDoubleClick = useCallback((fabricObj) => {
    const slide = doc.slides[activeIdx];
    const ro = slide.richObjects?.find(r => r.fabricObjectId === fabricObj.richObjectId);
    if (ro) {
      setRichEditTarget({ slideIdx: activeIdx, richObj: ro, fabricObj });
    }
  }, [doc, activeIdx]);

  // ── Rich object update (after editing source) ────────────────────────────
  const handleRichObjectUpdate = useCallback((updatedSource, svgDataUrl) => {
    if (!richEditTarget) return;
    const { slideIdx, richObj, fabricObj } = richEditTarget;
    // Update source in doc
    const newDoc = { ...doc };
    const slides = [...newDoc.slides];
    const slide = { ...slides[slideIdx] };
    slide.richObjects = slide.richObjects.map(r =>
      r.fabricObjectId === richObj.fabricObjectId ? { ...r, source: updatedSource } : r
    );
    slides[slideIdx] = slide;
    newDoc.slides = slides;

    // Replace the image on canvas
    const c = canvasRef.current?.getCanvas();
    if (c && fabricObj && svgDataUrl) {
      const { left, top, scaleX, scaleY, angle } = fabricObj;
      c.remove(fabricObj);
      import('fabric').then((fabric) => {
        fabric.FabricImage.fromURL(svgDataUrl).then((img) => {
          img.set({ left, top, scaleX, scaleY, angle, richObjectId: richObj.fabricObjectId });
          c.add(img);
          c.renderAll();
          // Update fabricJSON after replacing
          const json = c.toJSON(['richObjectId']);
          slide.fabricJSON = json;
          commitDoc(newDoc);
        });
      });
    } else {
      commitDoc(newDoc);
    }

    setRichEditTarget(null);
  }, [richEditTarget, doc, commitDoc]);

  // ── Background change ─────────────────────────────────────────────────────
  const setSlideBackground = useCallback((color) => {
    const newDoc = { ...doc };
    const slides = [...newDoc.slides];
    slides[activeIdx] = { ...slides[activeIdx], background: color };
    newDoc.slides = slides;
    commitDoc(newDoc);
  }, [doc, activeIdx, commitDoc]);

  const activeSlide = doc.slides[activeIdx] || doc.slides[0];
  const isDirty = file?.isDirty ?? false;

  return (
    <div className="slides-editor-wrap">
      <SlideEditorToolbar
        canvasRef={canvasRef}
        activeSlide={activeSlide}
        isDirty={isDirty}
        onUndo={undo}
        onRedo={redo}
        onPresent={() => setPresenting(true)}
        onCanvasChange={handleCanvasChange}
        doc={doc}
        activeIdx={activeIdx}
        commitDoc={commitDoc}
        snapToGrid={snapToGrid}
        onSnapToggle={() => setSnapToGrid(v => !v)}
        gridSize={gridSize}
        onGridSizeChange={setGridSize}
      />

      <div className="slides-editor-body">
        <SlideSidebar
          slides={doc.slides}
          activeIdx={activeIdx}
          onSwitch={switchSlide}
          onAdd={addSlide}
          onDuplicate={duplicateSlide}
          onDelete={deleteSlide}
          onReorder={reorderSlides}
        />

        <Suspense fallback={<div className="slides-canvas-area"><div style={{ color: 'var(--color-dim)', padding: 40 }}>Loading canvas...</div></div>}>
          <SlideCanvas
            ref={canvasRef}
            fabricJSON={activeSlide.fabricJSON}
            background={activeSlide.background}
            onChange={handleCanvasChange}
            onSelect={handleSelect}
            onDeselect={handleDeselect}
            onDoubleClick={handleDoubleClick}
            snapToGrid={snapToGrid}
            gridSize={gridSize}
          />
        </Suspense>

        <SlidePropertiesPanel
          selectedObj={selectedObj}
          canvasRef={canvasRef}
          background={activeSlide.background}
          onBackgroundChange={setSlideBackground}
          onCanvasChange={handleCanvasChange}
          onEditRichObject={handleDoubleClick}
        />
      </div>

      {presenting && (
        <SlidePresenter
          slides={doc.slides}
          startIdx={activeIdx}
          onExit={() => setPresenting(false)}
        />
      )}

      {richEditTarget && (
        <RichObjectEditor
          type={richEditTarget.richObj.type}
          source={richEditTarget.richObj.source}
          onApply={handleRichObjectUpdate}
          onClose={() => setRichEditTarget(null)}
        />
      )}
    </div>
  );
}
