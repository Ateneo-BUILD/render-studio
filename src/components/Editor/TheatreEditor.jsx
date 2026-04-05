/**
 * TheatreEditor — .theatre file editor
 *
 * Canvas-based animation editor. Objects have keyframes at t=0 and t=duration.
 * A scrubber interpolates between them. No external animation library needed.
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { Square, Circle, Type, Trash2, Play, Pause, SkipBack } from 'lucide-react';
import useStore from '../../store/index.js';
import { useDebounce } from './editorTheme.js';

function nanoid() { return Math.random().toString(36).slice(2, 10); }

function parseDoc(raw) {
  try {
    const doc = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (doc?.version) return doc;
  } catch { /* ignore */ }
  return {
    version: 1, width: 960, height: 540, duration: 4,
    backgroundColor: '#0f172a', objects: [],
  };
}

function makeDefaults(type, count = 0) {
  const off = count * 30;
  if (type === 'rect')   return { x: 100 + off, y: 100 + off, width: 220, height: 130, rotation: 0, opacity: 1, fill: '#2563eb' };
  if (type === 'circle') return { x: 200 + off, y: 140 + off, width: 160, height: 160, rotation: 0, opacity: 1, fill: '#06b6d4' };
  if (type === 'text')   return { x:  80 + off, y: 200 + off, width: 440, height:  80, rotation: 0, opacity: 1, fill: '#e2e8f0', fontSize: 40 };
  return {};
}

// Linear interpolation between two keyframe states
function lerp(a, b, t) {
  const out = {};
  for (const k of Object.keys(a)) {
    const av = a[k], bv = b[k] ?? av;
    out[k] = typeof av === 'number' ? av + (bv - av) * t : av;
  }
  return out;
}

function hexToRgb(hex) {
  const c = (hex || '#000').replace('#', '');
  return [parseInt(c.slice(0,2),16), parseInt(c.slice(2,4),16), parseInt(c.slice(4,6),16)];
}

function lerpColor(a, b, t) {
  const ra = hexToRgb(a), rb = hexToRgb(b);
  const r = Math.round(ra[0] + (rb[0] - ra[0]) * t);
  const g = Math.round(ra[1] + (rb[1] - ra[1]) * t);
  const bl = Math.round(ra[2] + (rb[2] - ra[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

function getStateAt(obj, t, duration) {
  const { keyframes = [] } = obj;
  if (keyframes.length === 0) return obj.defaults ?? {};
  if (keyframes.length === 1) return keyframes[0].state;
  // Find surrounding keyframes
  const sorted = [...keyframes].sort((a, b) => a.t - b.t);
  if (t <= sorted[0].t) return sorted[0].state;
  if (t >= sorted[sorted.length - 1].t) return sorted[sorted.length - 1].state;
  for (let i = 0; i < sorted.length - 1; i++) {
    const kA = sorted[i], kB = sorted[i + 1];
    if (t >= kA.t && t <= kB.t) {
      const frac = (t - kA.t) / (kB.t - kA.t);
      const state = lerp(kA.state, kB.state, frac);
      state.fill = lerpColor(kA.state.fill, kB.state.fill, frac);
      return state;
    }
  }
  return sorted[sorted.length - 1].state;
}

function fillRoundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath(); ctx.fill();
}

export default function TheatreEditor({ fileId }) {
  const openFiles         = useStore(s => s.openFiles);
  const updateFileContent = useStore(s => s.updateFileContent);
  const saveFile          = useStore(s => s.saveFile);
  const file = openFiles.find(f => f.id === fileId);

  const [spec, setSpec]             = useState(() => parseDoc(file?.content));
  const [selectedId, setSelectedId] = useState(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying]   = useState(false);
  const [isDirty, setIsDirty]       = useState(false);

  const specRef       = useRef(spec);
  const selectedRef   = useRef(selectedId);
  const timeRef       = useRef(0);
  const playingRef    = useRef(false);
  const lastTimeRef   = useRef(null);
  const canvasRef     = useRef(null);
  const containerRef  = useRef(null);
  const rafRef        = useRef(null);
  const scaleRef      = useRef(1);

  specRef.current    = spec;
  selectedRef.current = selectedId;
  timeRef.current    = currentTime;
  playingRef.current = isPlaying;

  const debouncedSave = useDebounce(() => saveFile(fileId), 1500);

  const commitDoc = useCallback((newDoc) => {
    specRef.current = newDoc;
    setSpec(newDoc);
    setIsDirty(true);
    updateFileContent(fileId, JSON.stringify(newDoc, null, 2) + '\n');
    debouncedSave();
  }, [fileId, updateFileContent, debouncedSave]);

  // ── Draw ─────────────────────────────────────────────────────────────────
  const draw = useCallback((t) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { width, height, backgroundColor, objects, duration } = specRef.current;

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = backgroundColor || '#0f172a';
    ctx.fillRect(0, 0, width, height);

    for (const obj of objects) {
      const s   = getStateAt(obj, t, duration);
      const x   = s.x   ?? 0;
      const y   = s.y   ?? 0;
      const w   = s.width  ?? 100;
      const h   = s.height ?? 60;
      const rot = ((s.rotation ?? 0) * Math.PI) / 180;
      const op  = Math.max(0, Math.min(1, s.opacity ?? 1));
      const fill = s.fill ?? '#2563eb';

      ctx.save();
      ctx.globalAlpha = op;
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(rot);

      if (obj.type === 'rect') {
        ctx.fillStyle = fill;
        fillRoundRect(ctx, -w/2, -h/2, w, h, 6);
      } else if (obj.type === 'circle') {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(1, w/2), Math.max(1, h/2), 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (obj.type === 'text') {
        const fs = s.fontSize ?? 40;
        ctx.fillStyle = fill;
        ctx.font = `600 ${fs}px "DM Sans", system-ui, sans-serif`;
        ctx.textBaseline = 'middle';
        ctx.fillText(obj.content || obj.label || 'Text', -w/2, 0);
      }

      if (selectedRef.current === obj.id) {
        ctx.strokeStyle = 'rgba(6,182,212,0.85)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(-w/2 - 2, -h/2 - 2, w + 4, h + 4);
        ctx.setLineDash([]);
      }

      ctx.restore();
    }
  }, []);

  // ── RAF loop ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const loop = (ts) => {
      if (playingRef.current) {
        if (lastTimeRef.current === null) lastTimeRef.current = ts;
        const delta = (ts - lastTimeRef.current) / 1000;
        lastTimeRef.current = ts;
        const dur = specRef.current.duration ?? 4;
        const next = timeRef.current + delta;
        if (next >= dur) {
          timeRef.current = 0;
          setCurrentTime(0);
          setIsPlaying(false);
          playingRef.current = false;
          lastTimeRef.current = null;
        } else {
          timeRef.current = next;
          setCurrentTime(next);
        }
      } else {
        lastTimeRef.current = null;
      }
      draw(timeRef.current);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [draw]);

  // ── Scale canvas ──────────────────────────────────────────────────────────
  const updateScale = useCallback(() => {
    const canvas = canvasRef.current;
    const cont   = containerRef.current;
    if (!canvas || !cont) return;
    const { width, height } = specRef.current;
    const aw = cont.clientWidth  - 48;
    const ah = cont.clientHeight - 48;
    if (aw <= 0 || ah <= 0) return;
    const scale = Math.min(aw / width, ah / height, 1);
    scaleRef.current = scale;
    canvas.style.width  = `${Math.round(width  * scale)}px`;
    canvas.style.height = `${Math.round(height * scale)}px`;
  }, []);

  useEffect(() => {
    updateScale();
    const ro = new ResizeObserver(updateScale);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [updateScale]);

  // ── Save shortcut ─────────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault(); saveFile(fileId); setIsDirty(false);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [fileId, saveFile]);

  // ── Canvas click → select ─────────────────────────────────────────────────
  const handleCanvasClick = useCallback((e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scale = scaleRef.current;
    const mx = (e.clientX - rect.left) / scale;
    const my = (e.clientY - rect.top)  / scale;
    const objects = specRef.current.objects;
    let hit = null;
    for (let i = objects.length - 1; i >= 0; i--) {
      const obj = objects[i];
      const s   = getStateAt(obj, timeRef.current, specRef.current.duration ?? 4);
      const x = s.x ?? 0, y = s.y ?? 0, w = s.width ?? 100, h = s.height ?? 60;
      if (mx >= x && mx <= x + w && my >= y && my <= y + h) { hit = obj.id; break; }
    }
    setSelectedId(hit);
  }, []);

  // ── Add object ────────────────────────────────────────────────────────────
  const addObject = useCallback((type) => {
    const id       = nanoid();
    const count    = specRef.current.objects.length;
    const defaults = makeDefaults(type, count);
    const label    = `${type.charAt(0).toUpperCase() + type.slice(1)} ${count + 1}`;
    // Two keyframes: t=0 and t=duration (same state — user drags the scrubber and tweaks)
    const dur = specRef.current.duration ?? 4;
    const newObj = {
      id, type, label,
      content: type === 'text' ? 'Edit me' : '',
      defaults,
      keyframes: [
        { t: 0,   state: { ...defaults } },
        { t: dur, state: { ...defaults } },
      ],
    };
    commitDoc({ ...specRef.current, objects: [...specRef.current.objects, newObj] });
    setSelectedId(id);
  }, [commitDoc]);

  // ── Delete object ─────────────────────────────────────────────────────────
  const deleteObject = useCallback((id) => {
    commitDoc({ ...specRef.current, objects: specRef.current.objects.filter(o => o.id !== id) });
    if (selectedRef.current === id) setSelectedId(null);
  }, [commitDoc]);

  // ── Update text content ───────────────────────────────────────────────────
  const updateTextContent = useCallback((id, content) => {
    commitDoc({
      ...specRef.current,
      objects: specRef.current.objects.map(o => o.id === id ? { ...o, content } : o),
    });
  }, [commitDoc]);

  // ── Set keyframe at current time for selected object ──────────────────────
  const setKeyframe = useCallback(() => {
    const id = selectedRef.current;
    if (!id) return;
    const t   = timeRef.current;
    const obj = specRef.current.objects.find(o => o.id === id);
    if (!obj) return;
    // Current rendered state becomes the keyframe
    const state = getStateAt(obj, t, specRef.current.duration ?? 4);
    const keyframes = [...(obj.keyframes ?? [])];
    const existing = keyframes.findIndex(k => Math.abs(k.t - t) < 0.05);
    if (existing >= 0) keyframes[existing] = { t, state };
    else keyframes.push({ t, state });
    keyframes.sort((a, b) => a.t - b.t);
    commitDoc({
      ...specRef.current,
      objects: specRef.current.objects.map(o => o.id === id ? { ...o, keyframes } : o),
    });
  }, [commitDoc]);

  const duration = spec.duration ?? 4;
  const scrubPct = (currentTime / duration) * 100;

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
          <button className="theatre-insert-btn" onClick={() => addObject('rect')}><Square size={13} /> Rect</button>
          <button className="theatre-insert-btn" onClick={() => addObject('circle')}><Circle size={13} /> Circle</button>
          <button className="theatre-insert-btn" onClick={() => addObject('text')}><Type size={13} /> Text</button>
        </div>

        <div className="theatre-toolbar-right">
          <button className="theatre-insert-btn" onClick={() => { setCurrentTime(0); timeRef.current = 0; }}>
            <SkipBack size={13} />
          </button>
          <button className="theatre-insert-btn" onClick={() => {
            setIsPlaying(v => !v);
          }}>
            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          {selectedId && (
            <button className="theatre-insert-btn" onClick={setKeyframe} title="Set keyframe at current time">
              ◆ Keyframe
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="theatre-editor-body">
        {/* Object list */}
        <div className="theatre-object-panel">
          <div className="theatre-panel-header">Objects</div>
          {spec.objects.length === 0 && (
            <div className="theatre-panel-empty">Add a shape above</div>
          )}
          {spec.objects.map(obj => (
            <div
              key={obj.id}
              className={`theatre-object-row${selectedId === obj.id ? ' selected' : ''}`}
              onClick={() => setSelectedId(obj.id)}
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
                  onChange={e => updateTextContent(obj.id, e.target.value)}
                  onClick={e => e.stopPropagation()}
                  placeholder="text…"
                />
              )}
              <span className="theatre-kf-count">
                {(obj.keyframes?.length ?? 0)} kf
              </span>
              <button className="theatre-delete-btn" onClick={e => { e.stopPropagation(); deleteObject(obj.id); }}>
                <Trash2 size={11} />
              </button>
            </div>
          ))}
        </div>

        {/* Canvas + scrubber */}
        <div className="theatre-canvas-col">
          <div ref={containerRef} className="theatre-canvas-area">
            <canvas
              ref={canvasRef}
              width={spec.width}
              height={spec.height}
              className="theatre-canvas"
              onClick={handleCanvasClick}
            />
          </div>

          {/* Timeline scrubber */}
          <div className="theatre-timeline">
            <span className="theatre-time-label">{currentTime.toFixed(2)}s</span>
            <input
              type="range"
              className="theatre-scrubber"
              min={0}
              max={duration}
              step={0.01}
              value={currentTime}
              onChange={e => {
                const t = Number(e.target.value);
                setCurrentTime(t);
                timeRef.current = t;
                setIsPlaying(false);
              }}
            />
            <span className="theatre-time-label">{duration}s</span>
            {/* Keyframe markers */}
            {selectedId && spec.objects.find(o => o.id === selectedId)?.keyframes?.map((kf, i) => (
              <div
                key={i}
                className="theatre-kf-marker"
                style={{ left: `calc(40px + ${(kf.t / duration) * (100 - 0)}% - 4px)` }}
                title={`Keyframe at ${kf.t.toFixed(2)}s`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
