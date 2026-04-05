/**
 * TheatreEditor — .theatre file editor
 *
 * HTML5 canvas renderer + Theatre.js studio overlay for keyframe animation.
 * Objects: rect, circle, text — all properties animatable via Theatre.js timeline.
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { getProject, types } from '@theatre/core';
import studio from '@theatre/studio';
import { Square, Circle, Type, Trash2, Play, Pause } from 'lucide-react';
import useStore from '../../store/index.js';
import { useDebounce } from './editorTheme.js';

// ── Studio singleton guard ────────────────────────────────────────────────────
let studioReady = false;
function initStudio() {
  if (studioReady) return;
  studioReady = true;
  studio.initialize({ usePersistentStorage: false });
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function rgbaToCSS({ r, g, b, a }) {
  return `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
}

function hexToRgba(hex) {
  const c = (hex || '#2563eb').replace('#', '');
  return {
    r: parseInt(c.slice(0, 2), 16) / 255,
    g: parseInt(c.slice(2, 4), 16) / 255,
    b: parseInt(c.slice(4, 6), 16) / 255,
    a: 1,
  };
}

function nanoid() {
  return Math.random().toString(36).slice(2, 10);
}

function parseDoc(raw) {
  try {
    const doc = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (doc?.version) return doc;
  } catch { /* ignore */ }
  return {
    version: 1, width: 960, height: 540, duration: 5,
    backgroundColor: '#0f172a', objects: [], projectState: {},
  };
}

function makeDefaults(type, count = 0) {
  const off = count * 30;
  if (type === 'rect')   return { x: 100 + off, y: 100 + off, width: 220, height: 130, rotation: 0, opacity: 1, fillHex: '#2563eb' };
  if (type === 'circle') return { x: 200 + off, y: 140 + off, width: 160, height: 160, rotation: 0, opacity: 1, fillHex: '#06b6d4' };
  if (type === 'text')   return { x:  80 + off, y: 200 + off, width: 440, height:  80, rotation: 0, opacity: 1, fillHex: '#e2e8f0', fontSize: 40 };
  return {};
}

// ── Prop schema builder ───────────────────────────────────────────────────────
function buildPropSchema(obj) {
  const d = obj.defaults ?? {};
  const schema = {
    x:        types.number(d.x        ?? 100, { range: [-2000, 2000] }),
    y:        types.number(d.y        ?? 100, { range: [-2000, 2000] }),
    width:    types.number(d.width    ?? 100, { range: [1, 2000] }),
    height:   types.number(d.height   ??  60, { range: [1, 2000] }),
    rotation: types.number(d.rotation ??   0, { range: [-360, 360] }),
    opacity:  types.number(d.opacity  ??   1, { range: [0, 1] }),
    fill:     types.rgba(hexToRgba(d.fillHex ?? '#2563eb')),
  };
  if (obj.type === 'text') {
    schema.fontSize = types.number(d.fontSize ?? 40, { range: [8, 200] });
  }
  return schema;
}

// ── Main component ────────────────────────────────────────────────────────────
export default function TheatreEditor({ fileId }) {
  const openFiles      = useStore(s => s.openFiles);
  const updateFileContent = useStore(s => s.updateFileContent);
  const saveFile       = useStore(s => s.saveFile);
  const file = openFiles.find(f => f.id === fileId);

  const [spec, setSpec] = useState(() => parseDoc(file?.content));
  const [selectedId, setSelectedId] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  // Hot refs — updated synchronously without re-renders
  const specRef       = useRef(spec);
  const liveRef       = useRef({});               // { [objId]: Theatre live values }
  const selectedRef   = useRef(selectedId);
  const theatreObjRef = useRef({});               // { [objId]: Theatre ISheetObject }
  const sheetRef      = useRef(null);
  const canvasRef     = useRef(null);
  const containerRef  = useRef(null);
  const rafRef        = useRef(null);
  const scaleRef      = useRef(1);

  specRef.current    = spec;
  selectedRef.current = selectedId;

  const debouncedSave = useDebounce(() => saveFile(fileId), 1500);

  const commitDoc = useCallback((newDoc) => {
    specRef.current = newDoc;
    setSpec(newDoc);
    setIsDirty(true);
    updateFileContent(fileId, JSON.stringify(newDoc, null, 2) + '\n');
    debouncedSave();
  }, [fileId, updateFileContent, debouncedSave]);

  // ── Register one object with Theatre.js ────────────────────────────────────
  const registerObject = useCallback((obj) => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    if (theatreObjRef.current[obj.id]) return; // already registered
    const to = sheet.object(obj.label || obj.id, buildPropSchema(obj));
    to.onValuesChange(values => {
      liveRef.current[obj.id] = values;
    });
    theatreObjRef.current[obj.id] = to;
  }, []);

  // ── Draw loop ──────────────────────────────────────────────────────────────
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { width, height, backgroundColor, objects } = specRef.current;

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = backgroundColor || '#0f172a';
    ctx.fillRect(0, 0, width, height);

    for (const obj of objects) {
      const live = liveRef.current[obj.id] ?? {};
      const d    = obj.defaults ?? {};
      const x    = live.x        ?? d.x        ?? 0;
      const y    = live.y        ?? d.y        ?? 0;
      const w    = live.width    ?? d.width    ?? 100;
      const h    = live.height   ?? d.height   ?? 60;
      const rot  = ((live.rotation ?? d.rotation ?? 0) * Math.PI) / 180;
      const op   = live.opacity  ?? d.opacity  ?? 1;
      const fill = live.fill ? rgbaToCSS(live.fill) : (d.fillHex ?? '#2563eb');

      ctx.save();
      ctx.globalAlpha = op;
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(rot);

      if (obj.type === 'rect') {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.roundRect(-w / 2, -h / 2, w, h, 6);
        ctx.fill();
      } else if (obj.type === 'circle') {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (obj.type === 'text') {
        const fontSize = live.fontSize ?? d.fontSize ?? 40;
        ctx.fillStyle = fill;
        ctx.font = `600 ${fontSize}px "DM Sans", system-ui, sans-serif`;
        ctx.textBaseline = 'middle';
        ctx.fillText(obj.content || obj.label || 'Text', -w / 2, 0);
      }

      // Selection indicator
      if (selectedRef.current === obj.id) {
        ctx.strokeStyle = 'rgba(6,182,212,0.9)';
        ctx.lineWidth   = 2 / (scaleRef.current || 1);  // canvas coords
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4);
        ctx.setLineDash([]);
        // Corner handles
        ctx.fillStyle = '#06b6d4';
        const hs = 5;
        [[-w / 2 - 2, -h / 2 - 2], [w / 2 - hs + 2, -h / 2 - 2],
         [-w / 2 - 2,  h / 2 - hs + 2], [w / 2 - hs + 2, h / 2 - hs + 2],
        ].forEach(([cx, cy]) => ctx.fillRect(cx, cy, hs, hs));
      }

      ctx.restore();
    }
  }, []);

  // ── Scale canvas to container ──────────────────────────────────────────────
  const updateScale = useCallback(() => {
    const canvas = canvasRef.current;
    const cont   = containerRef.current;
    if (!canvas || !cont) return;
    const { width, height } = specRef.current;
    const scale = Math.min(cont.clientWidth / width, cont.clientHeight / height);
    scaleRef.current = scale;
    canvas.style.width  = `${width  * scale}px`;
    canvas.style.height = `${height * scale}px`;
    canvas.style.maxWidth  = '100%';
    canvas.style.maxHeight = '100%';
  }, []);

  // ── RAF loop ───────────────────────────────────────────────────────────────
  useEffect(() => {
    const loop = () => {
      draw();
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [draw]);

  // ── Theatre.js setup (once on mount) ──────────────────────────────────────
  useEffect(() => {
    initStudio();
    studio.ui.show();

    const projectName = `RS::${file.name}`;
    const project = getProject(projectName, { state: specRef.current.projectState ?? {} });
    const sheet   = project.sheet('Main');
    sheetRef.current = sheet;

    // Subscribe save
    const unsubSave = studio.onSave(savedState => {
      const ps = savedState[projectName] ?? {};
      const newDoc = { ...specRef.current, projectState: ps };
      commitDoc(newDoc);
    });

    // Register existing objects
    for (const obj of specRef.current.objects) {
      registerObject(obj);
    }

    return () => {
      unsubSave();
      studio.ui.hide();
      // Dispose Theatre objects
      for (const to of Object.values(theatreObjRef.current)) {
        to.dispose?.();
      }
      theatreObjRef.current = {};
      liveRef.current = {};
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Resize observer ────────────────────────────────────────────────────────
  useEffect(() => {
    updateScale();
    const ro = new ResizeObserver(updateScale);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [updateScale]);

  // ── Keyboard save ──────────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        saveFile(fileId);
        setIsDirty(false);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [fileId, saveFile]);

  // ── Canvas click → select ─────────────────────────────────────────────────
  const handleCanvasClick = useCallback((e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect  = canvas.getBoundingClientRect();
    const scale = scaleRef.current;
    const mx = (e.clientX - rect.left)  / scale;
    const my = (e.clientY - rect.top)   / scale;

    // Hit-test in reverse z-order
    const objects = specRef.current.objects;
    let hit = null;
    for (let i = objects.length - 1; i >= 0; i--) {
      const obj  = objects[i];
      const live = liveRef.current[obj.id] ?? {};
      const d    = obj.defaults ?? {};
      const x = live.x ?? d.x ?? 0;
      const y = live.y ?? d.y ?? 0;
      const w = live.width  ?? d.width  ?? 100;
      const h = live.height ?? d.height ?? 60;
      if (mx >= x && mx <= x + w && my >= y && my <= y + h) {
        hit = obj.id;
        break;
      }
    }
    setSelectedId(hit);

    // Tell Theatre.js to select that object in the studio
    if (hit && theatreObjRef.current[hit]) {
      studio.setSelection([theatreObjRef.current[hit]]);
    } else {
      studio.setSelection([]);
    }
  }, []);

  // ── Add object ────────────────────────────────────────────────────────────
  const addObject = useCallback((type) => {
    const id       = nanoid();
    const count    = specRef.current.objects.length;
    const defaults = makeDefaults(type, count);
    const label    = `${type.charAt(0).toUpperCase() + type.slice(1)} ${count + 1}`;
    const newObj   = { id, type, label, content: type === 'text' ? 'Edit me' : '', defaults };

    const newDoc = { ...specRef.current, objects: [...specRef.current.objects, newObj] };
    commitDoc(newDoc);

    // Register with Theatre.js immediately
    setTimeout(() => registerObject(newObj), 0);
    setSelectedId(id);
  }, [commitDoc, registerObject]);

  // ── Delete object ─────────────────────────────────────────────────────────
  const deleteObject = useCallback((id) => {
    // Dispose Theatre object
    const to = theatreObjRef.current[id];
    to?.dispose?.();
    delete theatreObjRef.current[id];
    delete liveRef.current[id];

    const newDoc = { ...specRef.current, objects: specRef.current.objects.filter(o => o.id !== id) };
    commitDoc(newDoc);
    if (selectedRef.current === id) setSelectedId(null);
  }, [commitDoc]);

  // ── Update text content ───────────────────────────────────────────────────
  const updateContent = useCallback((id, content) => {
    const newDoc = {
      ...specRef.current,
      objects: specRef.current.objects.map(o => o.id === id ? { ...o, content } : o),
    };
    commitDoc(newDoc);
  }, [commitDoc]);

  // ── Play / Pause ──────────────────────────────────────────────────────────
  const togglePlay = useCallback(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    const seq = sheet.sequence;
    if (isPlaying) {
      seq.pause();
      setIsPlaying(false);
    } else {
      seq.play({ range: [0, specRef.current.duration ?? 5] });
      setIsPlaying(true);
    }
  }, [isPlaying]);

  return (
    <div className="theatre-editor-wrap">
      {/* Toolbar */}
      <div className="theatre-toolbar">
        <div className="theatre-toolbar-left">
          <span className="editor-type-badge theatre">THEATRE</span>
          <span className={`editor-save-indicator ${isDirty ? 'dirty' : 'clean'}`}>
            {isDirty ? '● unsaved' : '✓ saved'}
          </span>
        </div>

        <div className="theatre-insert-group">
          <button className="theatre-insert-btn" onClick={() => addObject('rect')} title="Add rectangle">
            <Square size={13} /> Rect
          </button>
          <button className="theatre-insert-btn" onClick={() => addObject('circle')} title="Add circle">
            <Circle size={13} /> Circle
          </button>
          <button className="theatre-insert-btn" onClick={() => addObject('text')} title="Add text">
            <Type size={13} /> Text
          </button>
        </div>

        <div className="theatre-toolbar-right">
          <button className="theatre-insert-btn" onClick={togglePlay} title={isPlaying ? 'Pause' : 'Play'}>
            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <span style={{ fontSize: 11, color: 'var(--color-dim)', marginLeft: 8 }}>
            Theatre.js studio below ↓
          </span>
        </div>
      </div>

      {/* Body */}
      <div className="theatre-editor-body">
        {/* Object list panel */}
        <div className="theatre-object-panel">
          <div className="theatre-panel-header">Objects</div>
          {spec.objects.length === 0 && (
            <div className="theatre-panel-empty">No objects — add one above</div>
          )}
          {spec.objects.map(obj => (
            <div
              key={obj.id}
              className={`theatre-object-row${selectedId === obj.id ? ' selected' : ''}`}
              onClick={() => {
                setSelectedId(obj.id);
                if (theatreObjRef.current[obj.id]) {
                  studio.setSelection([theatreObjRef.current[obj.id]]);
                }
              }}
            >
              <span className="theatre-obj-icon">
                {obj.type === 'rect'   && <Square  size={11} />}
                {obj.type === 'circle' && <Circle  size={11} />}
                {obj.type === 'text'   && <Type    size={11} />}
              </span>
              <span className="theatre-obj-label">{obj.label}</span>
              {obj.type === 'text' && (
                <input
                  className="theatre-text-input"
                  value={obj.content || ''}
                  onChange={e => updateContent(obj.id, e.target.value)}
                  onClick={e => e.stopPropagation()}
                  placeholder="text…"
                />
              )}
              <button
                className="theatre-delete-btn"
                onClick={e => { e.stopPropagation(); deleteObject(obj.id); }}
                title="Delete"
              >
                <Trash2 size={11} />
              </button>
            </div>
          ))}
        </div>

        {/* Canvas area */}
        <div ref={containerRef} className="theatre-canvas-area">
          <canvas
            ref={canvasRef}
            width={spec.width}
            height={spec.height}
            className="theatre-canvas"
            onClick={handleCanvasClick}
          />
        </div>
      </div>
    </div>
  );
}
