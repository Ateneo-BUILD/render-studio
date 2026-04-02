/**
 * SlideCanvas — Fabric.js canvas wrapper for the slide editor.
 *
 * Renders a single slide at 1920×1080 internal resolution, scaled to fit
 * the container via canvas.setZoom() + ResizeObserver.
 */

import { useEffect, useRef, useCallback, useImperativeHandle, forwardRef } from 'react';
import * as fabric from 'fabric';

const SLIDE_W = 1920;
const SLIDE_H = 1080;

const SlideCanvas = forwardRef(function SlideCanvas(
  { fabricJSON, background, onChange, onSelect, onDeselect, onDoubleClick },
  ref,
) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);       // fabric.Canvas instance
  const canvasElRef = useRef(null);     // <canvas> DOM element
  const suppressChange = useRef(false); // avoid feedback loop on load

  // ── Imperative API for parent ──────────────────────────────────────────────
  useImperativeHandle(ref, () => ({
    getCanvas: () => canvasRef.current,
    toJSON: () => canvasRef.current?.toJSON(['richObjectId', 'enterAnimation', '_shapeHeight', '_shapeTop', '_anchor']),
    toDataURL: (opts) => canvasRef.current?.toDataURL(opts),
    add: (obj) => { canvasRef.current?.add(obj); canvasRef.current?.setActiveObject(obj); canvasRef.current?.renderAll(); },
    remove: (obj) => { canvasRef.current?.remove(obj); canvasRef.current?.renderAll(); },
    getActiveObject: () => canvasRef.current?.getActiveObject(),
    getActiveObjects: () => canvasRef.current?.getActiveObjects(),
    discardActiveObject: () => { canvasRef.current?.discardActiveObject(); canvasRef.current?.renderAll(); },
    renderAll: () => canvasRef.current?.renderAll(),
    loadFromJSON: (json) => loadJSON(json),
  }));

  // ── Load JSON helper ──────────────────────────────────────────────────────
  const loadJSON = useCallback(async (json) => {
    const c = canvasRef.current;
    if (!c) return;
    suppressChange.current = true;
    try {
      if (json && json.objects && json.objects.length > 0) {
        await c.loadFromJSON(json);
        // Restore custom properties that Fabric.js doesn't deserialize automatically
        const objects = c.getObjects();
        json.objects.forEach((jsonObj, i) => {
          if (objects[i]) {
            if (jsonObj.richObjectId) objects[i].richObjectId = jsonObj.richObjectId;
            if (jsonObj.enterAnimation) objects[i].enterAnimation = jsonObj.enterAnimation;
          }
        });
        // ── PPTX import: shrink-to-fit + vertical center using real font metrics ──
        // Force-load every font family used by imported textboxes BEFORE measuring.
        // document.fonts.ready alone resolves instantly if no font request is pending,
        // which means calcTextHeight() would silently use fallback metrics.
        const pptxFonts = new Set();
        objects.forEach((obj, i) => {
          if (json.objects[i]?._shapeHeight && obj.fontFamily) {
            pptxFonts.add(obj.fontFamily);
          }
        });
        if (pptxFonts.size > 0) {
          await Promise.all(
            [...pptxFonts].flatMap((f) => [
              document.fonts.load(`16px "${f}"`),
              document.fonts.load(`bold 16px "${f}"`),
            ]),
          );
        }
        objects.forEach((obj, i) => {
          const jObj = json.objects[i];
          if (!jObj || obj.type !== 'Textbox' || !jObj._shapeHeight) return;
          const shapeH = jObj._shapeHeight;
          const shapeTop = jObj._shapeTop ?? obj.top;
          const anchor = jObj._anchor ?? 't';
          // Shrink font until text fits within the original shape height
          obj.initDimensions();
          let attempts = 0;
          while (obj.calcTextHeight() > shapeH && obj.fontSize > 8 && attempts < 40) {
            obj.set('fontSize', obj.fontSize - 1);
            obj.initDimensions();
            attempts++;
          }
          // Vertically center for anchor='ctr'
          if (anchor === 'ctr') {
            const renderedH = obj.calcTextHeight();
            if (renderedH < shapeH) {
              obj.set('top', shapeTop + (shapeH - renderedH) / 2);
            }
          }
        });
      } else {
        c.clear();
      }
      c.backgroundColor = '';
      c.renderAll();
    } finally {
      suppressChange.current = false;
    }
  }, []);

  // ── Scale canvas to fit container ─────────────────────────────────────────
  const updateScale = useCallback(() => {
    const c = canvasRef.current;
    const el = containerRef.current;
    if (!c || !el) return;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    const scale = Math.min(cw / SLIDE_W, ch / SLIDE_H);
    c.setDimensions({ width: SLIDE_W * scale, height: SLIDE_H * scale });
    c.setZoom(scale);
    c.renderAll();
  }, []);

  // ── Create canvas + event wiring ──────────────────────────────────────────
  useEffect(() => {
    const c = new fabric.Canvas(canvasElRef.current, {
      width: SLIDE_W,
      height: SLIDE_H,
      backgroundColor: '',
      preserveObjectStacking: true,
      selection: true,
    });
    canvasRef.current = c;

    // Fire onChange on meaningful mutations
    const fireChange = () => {
      if (!suppressChange.current && onChange) onChange();
    };
    c.on('object:modified', fireChange);
    c.on('object:added', fireChange);
    c.on('object:removed', fireChange);

    // Selection events
    c.on('selection:created', (e) => onSelect?.(e.selected?.[0]));
    c.on('selection:updated', (e) => onSelect?.(e.selected?.[0]));
    c.on('selection:cleared', () => onDeselect?.());

    // Double-click on object
    c.on('mouse:dblclick', (e) => {
      if (e.target && onDoubleClick) onDoubleClick(e.target);
    });

    // Keyboard: delete selected
    const onKeyDown = (e) => {
      if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
      const active = c.getActiveObject();
      if (!active) return;
      // Don't delete while editing text
      if (active.isEditing) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (active.type === 'activeSelection') {
          active.forEachObject(o => c.remove(o));
          c.discardActiveObject();
        } else {
          c.remove(active);
        }
        c.renderAll();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    // Responsive scaling
    updateScale();
    const ro = new ResizeObserver(() => updateScale());
    ro.observe(containerRef.current);

    // Load initial JSON
    if (fabricJSON) loadJSON(fabricJSON);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      ro.disconnect();
      c.dispose();
      canvasRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Reload when fabricJSON reference changes (slide switch) ────────────────
  const jsonRef = useRef(fabricJSON);
  useEffect(() => {
    if (fabricJSON !== jsonRef.current) {
      jsonRef.current = fabricJSON;
      loadJSON(fabricJSON);
    }
  }, [fabricJSON, loadJSON]);

  return (
    <div ref={containerRef} className="slides-canvas-area">
      <div
        className="slides-canvas-container"
        style={{ background: background || '#ffffff' }}
      >
        <canvas ref={canvasElRef} />
      </div>
    </div>
  );
});

export default SlideCanvas;
