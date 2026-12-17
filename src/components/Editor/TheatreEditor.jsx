/**
 * TheatreEditor — .theatre file editor
 *
 * Canvas animation editor with:
 * - Drag objects directly on canvas to set position
 * - Properties panel (X/Y/W/H/rotation/opacity/color) with number inputs
 * - Scrubber to seek through time
 * - "Set Keyframe" records current state at current time
 * - Play interpolates between keyframes
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import {
  Square, Circle, Type, Trash2, Play, Pause, SkipBack, Diamond, Save, ImageIcon, X, Download,
  Triangle as TriangleIcon, Minus, Bold, Italic, AlignLeft, AlignCenter, AlignRight,
  Copy, ChevronUp, ChevronDown, Lock, Unlock, Eye, EyeOff, Undo2, Redo2, HelpCircle
} from '../../icons.jsx';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import useStore from '../../store/index.js';
import { useDebounce } from './editorTheme.js';

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'image']);
const MAX_CANVAS = 4096;

// Fonts already loaded globally via variables.css Bunny import
const FONTS = [
  'DM Sans', 'Inter', 'Montserrat', 'Outfit', 'Space Grotesk', 'Poppins',
  'Nunito', 'Raleway', 'Oswald', 'Playfair Display', 'Lora', 'Merriweather',
  'JetBrains Mono',
];
const WEIGHTS = [400, 500, 600, 700];

const EASINGS = {
  linear:      t => t,
  easeIn:      t => t * t,
  easeOut:     t => 1 - (1 - t) * (1 - t),
  easeInOut:   t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
};

function nanoid() { return Math.random().toString(36).slice(2, 10); }

function parseDoc(raw) {
  try {
    const doc = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (doc?.version) return doc;
  } catch { /* ignore */ }
  return { version: 1, width: 960, height: 540, duration: 4, backgroundColor: '#ffffff', objects: [] };
}

function makeDefaults(type, count = 0, extra = {}) {
  const off = count * 30;
  const base = { rotation: 0, opacity: 1, strokeColor: '#0f172a', strokeWidth: 0 };
  if (type === 'rect')     return { ...base, x: 100+off, y: 100+off, width: 220, height: 130, fill: '#2563eb', cornerRadius: 6 };
  if (type === 'circle')   return { ...base, x: 200+off, y: 140+off, width: 160, height: 160, fill: '#06b6d4' };
  if (type === 'triangle') return { ...base, x: 120+off, y: 120+off, width: 200, height: 180, fill: '#f59e0b' };
  if (type === 'line')     return { ...base, x: 120+off, y: 200+off, width: 280, height:   0, fill: '#0f172a', strokeWidth: 4, strokeColor: '#0f172a' };
  if (type === 'text')     return { ...base, x:  80+off, y: 200+off, width: 440, height:  80, fill: '#0f172a',
                                    fontSize: 40, fontFamily: 'DM Sans', fontWeight: 600, fontStyle: 'normal', textAlign: 'left' };
  if (type === 'image')    return { ...base, x: 100+off, y: 100+off, width: 320, height: 240, ...extra };
  return {};
}

function lerp(a, b, t) {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
  return a;
}

function hexToRgb(hex) {
  const c = (hex || '#000000').replace('#', '');
  return [parseInt(c.slice(0,2),16)||0, parseInt(c.slice(2,4),16)||0, parseInt(c.slice(4,6),16)||0];
}

function lerpColor(a, b, t) {
  const ra = hexToRgb(a), rb = hexToRgb(b);
  const r = Math.round(ra[0]+(rb[0]-ra[0])*t);
  const g = Math.round(ra[1]+(rb[1]-ra[1])*t);
  const bl = Math.round(ra[2]+(rb[2]-ra[2])*t);
  return `#${r.toString(16).padStart(2,'0')}${g.toString(16).padStart(2,'0')}${bl.toString(16).padStart(2,'0')}`;
}

function getStateAt(obj, t) {
  const kfs = obj.keyframes ?? [];
  if (kfs.length === 0) return { ...(obj.defaults ?? {}) };
  const sorted = [...kfs].sort((a, b) => a.t - b.t);
  if (t <= sorted[0].t) return { ...sorted[0].state };
  if (t >= sorted[sorted.length-1].t) return { ...sorted[sorted.length-1].state };
  const ease = EASINGS[obj.easing] ?? EASINGS.linear;
  for (let i = 0; i < sorted.length-1; i++) {
    const kA = sorted[i], kB = sorted[i+1];
    if (t >= kA.t && t <= kB.t) {
      const frac = ease((t - kA.t) / (kB.t - kA.t));
      const out = {};
      for (const k of new Set([...Object.keys(kA.state), ...Object.keys(kB.state)])) {
        if (k === 'fill' || k === 'strokeColor') out[k] = lerpColor(kA.state[k]??'#000', kB.state[k]??'#000', frac);
        else if (typeof kA.state[k] === 'string' || typeof kB.state[k] === 'string') out[k] = kB.state[k] ?? kA.state[k];
        else out[k] = lerp(kA.state[k]??0, kB.state[k]??0, frac);
      }
      return out;
    }
  }
  return { ...sorted[sorted.length-1].state };
}

function upsertKeyframe(obj, t, propsOverride) {
  const base = getStateAt(obj, t);
  const newState = { ...base, ...propsOverride };
  const kfs = [...(obj.keyframes ?? [])];
  const idx = kfs.findIndex(k => Math.abs(k.t - t) < 0.03);
  if (idx >= 0) kfs[idx] = { t, state: newState };
  else kfs.push({ t, state: newState });
  kfs.sort((a, b) => a.t - b.t);
  return kfs;
}

function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, Math.abs(w)/2, Math.abs(h)/2));
  ctx.beginPath();
  ctx.moveTo(x+r, y);
  ctx.lineTo(x+w-r, y); ctx.quadraticCurveTo(x+w, y, x+w, y+r);
  ctx.lineTo(x+w, y+h-r); ctx.quadraticCurveTo(x+w, y+h, x+w-r, y+h);
  ctx.lineTo(x+r, y+h); ctx.quadraticCurveTo(x, y+h, x, y+h-r);
  ctx.lineTo(x, y+r); ctx.quadraticCurveTo(x, y, x+r, y);
  ctx.closePath();
}

// Centralized shape rendering — shared between top-level and group children.
// Renders at origin (0,0); caller is responsible for translate/rotate.
function drawShape(ctx, obj, s, w, h, imgCache) {
  const fill = s.fill ?? '#2563eb';
  const strokeW = s.strokeWidth ?? 0;
  const strokeC = s.strokeColor ?? '#0f172a';
  if (obj.type === 'rect') {
    const r = Math.max(0, s.cornerRadius ?? 6);
    roundRectPath(ctx, -w/2, -h/2, w, h, r);
    ctx.fillStyle = fill; ctx.fill();
    if (strokeW > 0) { ctx.lineWidth = strokeW; ctx.strokeStyle = strokeC; ctx.stroke(); }
  } else if (obj.type === 'circle') {
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(1, w/2), Math.max(1, h/2), 0, 0, Math.PI*2);
    ctx.fillStyle = fill; ctx.fill();
    if (strokeW > 0) { ctx.lineWidth = strokeW; ctx.strokeStyle = strokeC; ctx.stroke(); }
  } else if (obj.type === 'triangle') {
    ctx.beginPath();
    ctx.moveTo(0, -h/2);
    ctx.lineTo(w/2, h/2);
    ctx.lineTo(-w/2, h/2);
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    if (strokeW > 0) { ctx.lineWidth = strokeW; ctx.strokeStyle = strokeC; ctx.stroke(); }
  } else if (obj.type === 'line') {
    ctx.beginPath();
    ctx.moveTo(-w/2, 0);
    ctx.lineTo(w/2, 0);
    ctx.lineWidth = Math.max(1, strokeW);
    ctx.strokeStyle = strokeC;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.lineCap = 'butt';
  } else if (obj.type === 'text') {
    const fs       = s.fontSize ?? 40;
    const family   = s.fontFamily ?? 'DM Sans';
    const weight   = s.fontWeight ?? 600;
    const style    = s.fontStyle ?? 'normal';
    const align    = s.textAlign ?? 'left';
    ctx.fillStyle = fill;
    ctx.font = `${style} ${weight} ${fs}px "${family}", system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = align;
    const tx = align === 'center' ? 0 : align === 'right' ? w/2 : -w/2;
    ctx.fillText(obj.content || obj.label || 'Text', tx, 0);
    if (strokeW > 0) {
      ctx.lineWidth = strokeW;
      ctx.strokeStyle = strokeC;
      ctx.strokeText(obj.content || obj.label || 'Text', tx, 0);
    }
    ctx.textAlign = 'left';
  } else if (obj.type === 'image') {
    const url = obj.src;
    if (url) {
      const cache = imgCache;
      if (cache[url]?.complete && cache[url].naturalWidth > 0) {
        ctx.drawImage(cache[url], -w/2, -h/2, w, h);
      } else if (cache[url]?.failed) {
        // Broken image placeholder
        ctx.fillStyle = 'rgba(248,113,113,0.10)';
        ctx.fillRect(-w/2, -h/2, w, h);
        ctx.strokeStyle = 'rgba(248,113,113,0.6)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(-w/2, -h/2, w, h);
        ctx.setLineDash([]);
        ctx.fillStyle = '#f87171';
        ctx.font = '12px system-ui';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.fillText('⚠ broken image', 0, 0);
        ctx.textAlign = 'left';
      } else if (!cache[url]) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onerror = () => { img.failed = true; };
        img.src = url;
        cache[url] = img;
      }
    } else {
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(-w/2, -h/2, w, h);
      ctx.fillStyle = '#9ca3af';
      ctx.font = '14px system-ui';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText('No image', 0, 0);
      ctx.textAlign = 'left';
    }
  }
}

// ── Group helpers ─────────────────────────────────────────────────────────────
function getGroupBounds(group, objects, t) {
  const children = (group.childIds ?? []).map(id => objects.find(o => o.id === id)).filter(Boolean);
  if (!children.length) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of children) {
    const s = getStateAt(c, t);
    const x = s.x ?? 0, y = s.y ?? 0, w = s.width ?? 100, h = s.height ?? 60;
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + w); maxY = Math.max(maxY, y + h);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

// ── PropInput ─────────────────────────────────────────────────────────────────
// kfState: null | 'now' | 'elsewhere' — controls the keyframe dot indicator
function PropInput({ label, value, onChange, type = 'number', min, max, step = 1, kfState = null }) {
  const [local, setLocal] = useState(String(Math.round(value * 100) / 100));
  useEffect(() => { setLocal(String(Math.round(value * 100) / 100)); }, [value]);
  return (
    <label className="theatre-prop-row">
      <span className="theatre-prop-label">{label}</span>
      <input
        className="theatre-prop-input"
        type={type}
        min={min} max={max} step={step}
        value={local}
        onChange={e => setLocal(e.target.value)}
        onBlur={() => { const n = parseFloat(local); if (!isNaN(n)) onChange(n); }}
        onKeyDown={e => { if (e.key === 'Enter') { const n = parseFloat(local); if (!isNaN(n)) onChange(n); } }}
      />
      <span className={`theatre-kf-dot ${kfState ?? ''}`} aria-hidden />
    </label>
  );
}

// Check whether a given prop has a keyframe at (near) current time, or anywhere.
function propKfState(obj, propKey, t) {
  const kfs = obj?.keyframes ?? [];
  if (!kfs.length) return null;
  const hasElsewhere = kfs.some(k => propKey in (k.state ?? {}));
  if (!hasElsewhere) return null;
  const hasNow = kfs.some(k => Math.abs(k.t - t) < 0.03 && propKey in (k.state ?? {}));
  return hasNow ? 'now' : 'elsewhere';
}

// Segmented toggle button group (for bold/italic/align)
function SegBtn({ active, onClick, title, children }) {
  return (
    <button type="button" className={`theatre-seg-btn${active ? ' active' : ''}`} onClick={onClick} title={title}>
      {children}
    </button>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function TheatreEditor({ fileId }) {
  const openFiles         = useStore(s => s.openFiles);
  const updateFileContent = useStore(s => s.updateFileContent);
  const saveFile          = useStore(s => s.saveFile);
  const projectFiles      = useStore(s => s.projectFiles);
  const projectAssets     = useStore(s => s.projectAssets);
  const file = openFiles.find(f => f.id === fileId);

  // Derive projectId from fileId (format: "projectId/filename")
  const projectId = fileId.split('/')[0];

  const [spec, setSpec]               = useState(() => parseDoc(file?.content));
  const [selectedIds, setSelectedIds] = useState([]);   // array — supports multi-select
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying]     = useState(false);
  const [isDirty, setIsDirty]         = useState(false);
  const [propsKey, setPropsKey]       = useState(0);
  const [showImagePicker, setShowImagePicker] = useState(false);
  const [playHint, setPlayHint]       = useState(null);    // transient toast
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [groupScope, setGroupScope]   = useState(null);    // id of group user has entered (double-click)

  // Derived: the single "active" selection (last selected, or null)
  const selectedId = selectedIds[selectedIds.length - 1] ?? null;

  const specRef      = useRef(spec);
  const selectedRef  = useRef(selectedIds);
  const timeRef      = useRef(0);
  const playingRef   = useRef(false);
  const lastTsRef    = useRef(null);
  const canvasRef    = useRef(null);
  const containerRef = useRef(null);
  const rafRef       = useRef(null);
  const scaleRef     = useRef(1);
  // Drag state
  const dragRef      = useRef(null);  // { objId, offX, offY }
  const overrideRef  = useRef({});    // live drag overrides for rendering
  // Image cache: url → HTMLImageElement
  const imgCacheRef  = useRef({});
  // Undo/redo history (ring)
  const historyRef   = useRef({ past: [], future: [] });
  const HIST_MAX     = 60;
  // Clipboard for copy/paste
  const clipboardRef = useRef(null);

  specRef.current    = spec;
  selectedRef.current = selectedIds;
  timeRef.current    = currentTime;
  playingRef.current = isPlaying;

  const debouncedSave = useDebounce(() => saveFile(fileId), 1500);

  const commitDoc = useCallback((newDoc, { skipHistory = false } = {}) => {
    if (!skipHistory) {
      historyRef.current.past.push(JSON.stringify(specRef.current));
      if (historyRef.current.past.length > HIST_MAX) historyRef.current.past.shift();
      historyRef.current.future = [];
    }
    specRef.current = newDoc;
    setSpec(newDoc);
    setIsDirty(true);
    updateFileContent(fileId, JSON.stringify(newDoc, null, 2) + '\n');
    debouncedSave();
  }, [fileId, updateFileContent, debouncedSave]);

  const undo = useCallback(() => {
    const prev = historyRef.current.past.pop();
    if (!prev) return;
    historyRef.current.future.push(JSON.stringify(specRef.current));
    const parsed = JSON.parse(prev);
    specRef.current = parsed;
    setSpec(parsed);
    setIsDirty(true);
    updateFileContent(fileId, JSON.stringify(parsed, null, 2) + '\n');
    debouncedSave();
    setPropsKey(k => k + 1);
  }, [fileId, updateFileContent, debouncedSave]);

  const redo = useCallback(() => {
    const next = historyRef.current.future.pop();
    if (!next) return;
    historyRef.current.past.push(JSON.stringify(specRef.current));
    const parsed = JSON.parse(next);
    specRef.current = parsed;
    setSpec(parsed);
    setIsDirty(true);
    updateFileContent(fileId, JSON.stringify(parsed, null, 2) + '\n');
    debouncedSave();
    setPropsKey(k => k + 1);
  }, [fileId, updateFileContent, debouncedSave]);

  // Transient hint/toast — auto-dismisses
  useEffect(() => {
    if (!playHint) return;
    const id = setTimeout(() => setPlayHint(null), 3200);
    return () => clearTimeout(id);
  }, [playHint]);

  // Write a keyframe for one object at current time
  const writeKeyframe = useCallback((objId, propsOverride) => {
    const obj = specRef.current.objects.find(o => o.id === objId);
    if (!obj) return;
    const newKfs = upsertKeyframe(obj, timeRef.current, propsOverride);
    commitDoc({
      ...specRef.current,
      objects: specRef.current.objects.map(o => o.id === objId ? { ...o, keyframes: newKfs } : o),
    });
    setPropsKey(k => k + 1);
  }, [commitDoc]);

  // ── Draw ──────────────────────────────────────────────────────────────────
  // targetCanvas: if provided, draws to it instead of the main canvas (used for GIF export)
  const draw = useCallback((t, targetCanvas = null) => {
    const canvas = targetCanvas ?? canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const isExportFrame = targetCanvas !== null; // suppress handles during export
    const { width, height, backgroundColor, objects } = specRef.current;

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = backgroundColor || '#ffffff';
    ctx.fillRect(0, 0, width, height);

    // IDs of objects that belong to a group (don't render independently)
    const groupedIds = new Set(
      objects.filter(o => o.type === 'group').flatMap(g => g.childIds ?? [])
    );
    const selIds = selectedRef.current;

    for (const obj of objects) {
      // Skip children — they're rendered inside their group block
      if (groupedIds.has(obj.id)) continue;
      if (obj.hidden) continue;
      const s    = getStateAt(obj, t);
      const ov   = overrideRef.current[obj.id] ?? {};
      const x    = (ov.x    ?? s.x    ?? 0);
      const y    = (ov.y    ?? s.y    ?? 0);
      const w    = (ov.width  ?? s.width  ?? 100);
      const h    = (ov.height ?? s.height ?? 60);
      const rot  = (((ov.rotation ?? s.rotation) ?? 0) * Math.PI) / 180;
      const op   = Math.max(0, Math.min(1, s.opacity ?? 1));

      ctx.save();
      ctx.globalAlpha = op;
      ctx.translate(x + w/2, y + h/2);
      ctx.rotate(rot);

      drawShape(ctx, obj, s, w, h, imgCacheRef.current);

      const isSelected = !isExportFrame && selIds.includes(obj.id);
      if (isSelected) {
        ctx.strokeStyle = 'rgba(6,182,212,0.9)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(-w/2-2, -h/2-2, w+4, h+4);
        ctx.setLineDash([]);
        const HS = 8;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 1.5;
        [[-w/2, -h/2], [w/2, -h/2], [-w/2, h/2], [w/2, h/2]].forEach(([cx, cy]) => {
          ctx.fillRect(cx - HS/2, cy - HS/2, HS, HS);
          ctx.strokeRect(cx - HS/2, cy - HS/2, HS, HS);
        });
        // Rotation handle
        ctx.globalAlpha = 1;
        const RH = 24;
        ctx.strokeStyle = 'rgba(6,182,212,0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, -h/2 - 2); ctx.lineTo(0, -h/2 - RH); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(0, -h/2 - RH, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }

      ctx.restore();

      // ── Group rendering ──────────────────────────────────────────────────
      if (obj.type === 'group') {
        // Draw children
        for (const childId of (obj.childIds ?? [])) {
          const child = objects.find(o => o.id === childId);
          if (!child || child.hidden) continue;
          const cs   = getStateAt(child, t);
          const ov   = overrideRef.current[childId] ?? {};
          const cx   = ov.x ?? cs.x ?? 0;
          const cy2  = ov.y ?? cs.y ?? 0;
          const cw   = ov.width  ?? cs.width  ?? 100;
          const ch   = ov.height ?? cs.height ?? 60;
          const crot = (((ov.rotation ?? cs.rotation) ?? 0) * Math.PI) / 180;
          const cop  = Math.max(0, Math.min(1, cs.opacity ?? 1));
          ctx.save();
          ctx.globalAlpha = cop;
          ctx.translate(cx + cw/2, cy2 + ch/2);
          ctx.rotate(crot);
          drawShape(ctx, child, cs, cw, ch, imgCacheRef.current);
          ctx.restore();
        }
        // Group selection box — solid stroke (differentiates from dashed single-select)
        if (!isExportFrame && selIds.includes(obj.id)) {
          const gb = getGroupBounds(obj, objects, t);
          ctx.fillStyle = 'rgba(6,182,212,0.08)';
          ctx.fillRect(gb.x - 4, gb.y - 4, gb.width + 8, gb.height + 8);
          ctx.strokeStyle = 'rgba(6,182,212,0.9)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([]);
          ctx.strokeRect(gb.x - 4, gb.y - 4, gb.width + 8, gb.height + 8);
        }
      }
    }
    // Multi-select marquee highlight for non-grouped selections
    if (!isExportFrame && selIds.length > 1 && selIds.every(id => !objects.find(o=>o.id===id)?.childIds)) {
      // draw a subtle combined bounding box
      let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
      for (const id of selIds) {
        const o = objects.find(ob=>ob.id===id); if (!o) continue;
        const s = getStateAt(o,t); const x=s.x??0,y=s.y??0,w=s.width??100,h=s.height??60;
        minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x+w);maxY=Math.max(maxY,y+h);
      }
      ctx.fillStyle='rgba(6,182,212,0.04)';
      ctx.fillRect(minX-6,minY-6,maxX-minX+12,maxY-minY+12);
      ctx.strokeStyle='rgba(6,182,212,0.5)'; ctx.lineWidth=1; ctx.setLineDash([4,3]);
      ctx.strokeRect(minX-6,minY-6,maxX-minX+12,maxY-minY+12); ctx.setLineDash([]);
    }
  }, []);

  // ── RAF loop ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const loop = (ts) => {
      if (playingRef.current) {
        if (lastTsRef.current === null) lastTsRef.current = ts;
        const delta = (ts - lastTsRef.current) / 1000;
        lastTsRef.current = ts;
        const dur = specRef.current.duration ?? 4;
        const next = timeRef.current + delta;
        if (next >= dur) {
          timeRef.current = 0;
          setCurrentTime(0);
          setIsPlaying(false);
          playingRef.current = false;
          lastTsRef.current = null;
        } else {
          timeRef.current = next;
          setCurrentTime(next);
        }
      } else {
        lastTsRef.current = null;
      }
      draw(timeRef.current);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [draw]);

  // ── Scale canvas ──────────────────────────────────────────────────────────
  // Fills the available area; scales UP as well as down so the viewport
  // doesn't sit in a sea of black on large monitors.
  const updateScale = useCallback(() => {
    const canvas = canvasRef.current;
    const cont   = containerRef.current;
    if (!canvas || !cont) return;
    const { width, height } = specRef.current;
    const PAD = 24; // total inset (12px per side)
    const aw = cont.clientWidth  - PAD;
    const ah = cont.clientHeight - PAD;
    if (aw <= 0 || ah <= 0) return;
    const scale = Math.min(aw / width, ah / height);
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

  // ── Duplicate / copy / paste / z-order ────────────────────────────────────
  const duplicateIds = useCallback((ids) => {
    if (!ids.length) return;
    const objs = specRef.current.objects;
    const idMap = {};
    const dupes = [];
    for (const id of ids) {
      const o = objs.find(x => x.id === id);
      if (!o) continue;
      const newId = nanoid();
      idMap[id] = newId;
      // Shift copies by 20,20 so they're visible
      const shiftKfs = (kfs) => (kfs ?? []).map(k => ({
        t: k.t,
        state: { ...k.state, x: (k.state.x ?? 0) + 20, y: (k.state.y ?? 0) + 20 },
      }));
      dupes.push({
        ...o,
        id: newId,
        label: `${o.label} copy`,
        defaults: { ...(o.defaults ?? {}), x: (o.defaults?.x ?? 0) + 20, y: (o.defaults?.y ?? 0) + 20 },
        keyframes: shiftKfs(o.keyframes),
      });
    }
    // Remap group childIds that point at duplicated siblings
    for (const d of dupes) {
      if (d.type === 'group' && d.childIds) {
        d.childIds = d.childIds.map(cid => idMap[cid] ?? cid);
      }
    }
    commitDoc({ ...specRef.current, objects: [...objs, ...dupes] });
    setSelectedIds(dupes.map(d => d.id));
  }, [commitDoc]);

  const moveZ = useCallback((ids, direction) => {
    // direction: 'forward' | 'backward' | 'front' | 'back'
    const objs = [...specRef.current.objects];
    const idSet = new Set(ids);
    if (direction === 'front') {
      const picked = objs.filter(o => idSet.has(o.id));
      const rest   = objs.filter(o => !idSet.has(o.id));
      commitDoc({ ...specRef.current, objects: [...rest, ...picked] });
    } else if (direction === 'back') {
      const picked = objs.filter(o => idSet.has(o.id));
      const rest   = objs.filter(o => !idSet.has(o.id));
      commitDoc({ ...specRef.current, objects: [...picked, ...rest] });
    } else if (direction === 'forward') {
      for (let i = objs.length - 2; i >= 0; i--) {
        if (idSet.has(objs[i].id) && !idSet.has(objs[i+1].id)) {
          [objs[i], objs[i+1]] = [objs[i+1], objs[i]];
        }
      }
      commitDoc({ ...specRef.current, objects: objs });
    } else if (direction === 'backward') {
      for (let i = 1; i < objs.length; i++) {
        if (idSet.has(objs[i].id) && !idSet.has(objs[i-1].id)) {
          [objs[i], objs[i-1]] = [objs[i-1], objs[i]];
        }
      }
      commitDoc({ ...specRef.current, objects: objs });
    }
  }, [commitDoc]);

  const toggleLocked = useCallback((id) => {
    commitDoc({
      ...specRef.current,
      objects: specRef.current.objects.map(o => o.id === id ? { ...o, locked: !o.locked } : o),
    });
  }, [commitDoc]);

  const toggleHidden = useCallback((id) => {
    commitDoc({
      ...specRef.current,
      objects: specRef.current.objects.map(o => o.id === id ? { ...o, hidden: !o.hidden } : o),
    });
  }, [commitDoc]);

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  useEffect(() => {
    const h = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const mod = e.metaKey || e.ctrlKey;
      // ⌘S handled globally in ThreePanelLayout — kept here only to clear
      // the dirty flag locally after the global handler fires.
      if (mod && e.key === 's') {
        // Don't preventDefault — let the global handler save. Just clear local dirty state.
        setIsDirty(false);
        return;
      }
      // Undo / Redo
      if (mod && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault(); undo(); return;
      }
      if (mod && ((e.shiftKey && (e.key === 'z' || e.key === 'Z')) || e.key === 'y')) {
        e.preventDefault(); redo(); return;
      }
      // Duplicate
      if (mod && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        if (selectedRef.current.length) duplicateIds(selectedRef.current);
        return;
      }
      // Copy / Cut / Paste
      if (mod && (e.key === 'c' || e.key === 'C')) {
        e.preventDefault();
        const ids = selectedRef.current;
        if (ids.length) {
          clipboardRef.current = JSON.stringify(
            specRef.current.objects.filter(o => ids.includes(o.id))
          );
        }
        return;
      }
      if (mod && (e.key === 'v' || e.key === 'V')) {
        e.preventDefault();
        if (!clipboardRef.current) return;
        try {
          const items = JSON.parse(clipboardRef.current);
          const idMap = {};
          const pasted = items.map(o => {
            const newId = nanoid();
            idMap[o.id] = newId;
            const shiftKfs = (kfs) => (kfs ?? []).map(k => ({
              t: k.t,
              state: { ...k.state, x: (k.state.x ?? 0) + 24, y: (k.state.y ?? 0) + 24 },
            }));
            return {
              ...o, id: newId, label: `${o.label} copy`,
              defaults: { ...(o.defaults ?? {}), x: (o.defaults?.x ?? 0) + 24, y: (o.defaults?.y ?? 0) + 24 },
              keyframes: shiftKfs(o.keyframes),
            };
          });
          for (const p of pasted) if (p.type === 'group' && p.childIds) p.childIds = p.childIds.map(c => idMap[c] ?? c);
          commitDoc({ ...specRef.current, objects: [...specRef.current.objects, ...pasted] });
          setSelectedIds(pasted.map(p => p.id));
        } catch { /* ignore */ }
        return;
      }
      // Z-order: Cmd+] forward, Cmd+[ backward, Cmd+Shift+] front, Cmd+Shift+[ back
      if (mod && e.key === ']') {
        e.preventDefault();
        if (selectedRef.current.length) moveZ(selectedRef.current, e.shiftKey ? 'front' : 'forward');
        return;
      }
      if (mod && e.key === '[') {
        e.preventDefault();
        if (selectedRef.current.length) moveZ(selectedRef.current, e.shiftKey ? 'back' : 'backward');
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedRef.current.length > 0) {
        e.preventDefault();
        const ids = selectedRef.current;
        commitDoc({ ...specRef.current, objects: specRef.current.objects.filter(o => !ids.includes(o.id)) });
        setSelectedIds([]);
        return;
      }
      if (e.key === 'Escape') {
        if (groupScope) setGroupScope(null);
        setSelectedIds([]);
        return;
      }
      // Arrow nudge (1px, +shift 10px)
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key) && selectedRef.current.length) {
        e.preventDefault();
        const d = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0;
        const dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
        for (const id of selectedRef.current) {
          const obj = specRef.current.objects.find(o => o.id === id);
          if (!obj || obj.locked) continue;
          const s = getStateAt(obj, timeRef.current);
          writeKeyframe(id, { x: (s.x ?? 0) + dx, y: (s.y ?? 0) + dy });
        }
        return;
      }
      // Cmd+G — group selected
      if (mod && !e.shiftKey && e.key === 'g') {
        e.preventDefault();
        const ids = selectedRef.current;
        if (ids.length < 2) return;
        const groupId = nanoid();
        const objs = specRef.current.objects;
        const nonSelected = objs.filter(o => !ids.includes(o.id));
        const selected    = objs.filter(o =>  ids.includes(o.id));
        const groupCount  = objs.filter(o => o.type === 'group').length;
        const newGroup = { id: groupId, type: 'group', label: `Group ${groupCount + 1}`, childIds: ids };
        commitDoc({ ...specRef.current, objects: [...nonSelected, ...selected, newGroup] });
        setSelectedIds([groupId]);
        return;
      }
      if (mod && e.shiftKey && e.key === 'g') {
        e.preventDefault();
        const ids = selectedRef.current;
        const objs = specRef.current.objects;
        let newObjs = [...objs];
        const freed = [];
        for (const id of ids) {
          const grp = newObjs.find(o => o.id === id && o.type === 'group');
          if (!grp) continue;
          freed.push(...(grp.childIds ?? []));
          newObjs = newObjs.filter(o => o.id !== id);
        }
        commitDoc({ ...specRef.current, objects: newObjs });
        setSelectedIds(freed);
        return;
      }
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [fileId, saveFile, commitDoc, undo, redo, duplicateIds, moveZ, groupScope, writeKeyframe]);

  // ── Canvas mouse events (drag to move) ───────────────────────────────────
  const getCanvasMouse = useCallback((e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { mx: 0, my: 0 };
    const rect  = canvas.getBoundingClientRect();
    const scale = scaleRef.current;
    return { mx: (e.clientX - rect.left) / scale, my: (e.clientY - rect.top) / scale };
  }, []);

  const findHit = useCallback((mx, my) => {
    const objects = specRef.current.objects;
    const t = timeRef.current;
    const groupedIds = new Set(objects.filter(o => o.type === 'group').flatMap(g => g.childIds ?? []));
    for (let i = objects.length-1; i >= 0; i--) {
      const obj = objects[i];
      if (obj.type === 'group') continue; // groups are hit via children
      if (obj.hidden) continue;
      if (groupedIds.has(obj.id)) continue; // children hit-test, map to group later
      const s   = getStateAt(obj, t);
      const x = s.x ?? 0, y = s.y ?? 0, w = s.width ?? 100, h = s.height ?? 60;
      if (mx >= x && mx <= x+w && my >= y && my <= y+h) return obj;
    }
    // Second pass: children (for use when group-scoped)
    for (let i = objects.length-1; i >= 0; i--) {
      const obj = objects[i];
      if (!groupedIds.has(obj.id)) continue;
      if (obj.hidden) continue;
      const s   = getStateAt(obj, t);
      const x = s.x ?? 0, y = s.y ?? 0, w = s.width ?? 100, h = s.height ?? 60;
      if (mx >= x && mx <= x+w && my >= y && my <= y+h) return obj;
    }
    return null;
  }, []);

  // Returns handle name ('tl'|'tr'|'bl'|'br'|'rotate') or null
  const hitCorner = useCallback((mx, my) => {
    const ids = selectedRef.current;
    if (ids.length !== 1) return null;
    const obj = specRef.current.objects.find(o => o.id === ids[0]);
    if (!obj || obj.type === 'group') return null;
    const s = getStateAt(obj, timeRef.current);
    const x = s.x ?? 0, y = s.y ?? 0, w = s.width ?? 100, h = s.height ?? 60;
    const rot = ((s.rotation ?? 0) * Math.PI) / 180;
    const cx0 = x + w/2, cy0 = y + h/2;
    // Rotate test point into object-local space
    const cosR = Math.cos(-rot), sinR = Math.sin(-rot);
    const lx = cosR*(mx-cx0) - sinR*(my-cy0);
    const ly = sinR*(mx-cx0) + cosR*(my-cy0);
    const HIT = 12;
    // Rotation handle: sits 24px above top-center in local space
    const RH = 24;
    if (Math.abs(lx) < HIT && Math.abs(ly - (-h/2 - RH)) < HIT) return 'rotate';
    const corners = { tl: [-w/2, -h/2], tr: [w/2, -h/2], bl: [-w/2, h/2], br: [w/2, h/2] };
    for (const [name, [lcx, lcy]] of Object.entries(corners)) {
      if (Math.abs(lx - lcx) < HIT && Math.abs(ly - lcy) < HIT) return name;
    }
    return null;
  }, []);

  const handleMouseDown = useCallback((e) => {
    const { mx, my } = getCanvasMouse(e);
    const shift = e.shiftKey;
    const objects = specRef.current.objects;
    const t = timeRef.current;

    // Check resize / rotate corner on single selected non-group object
    const corner = hitCorner(mx, my);
    if (corner) {
      const obj = objects.find(o => o.id === selectedRef.current[0]);
      if (obj?.locked) return;
      const s = getStateAt(obj, t);
      if (corner === 'rotate') {
        const cx0 = (s.x??0) + (s.width??100)/2;
        const cy0 = (s.y??0) + (s.height??60)/2;
        const startAngle = Math.atan2(my - cy0, mx - cx0);
        dragRef.current = { mode: 'rotate', objId: obj.id, cx: cx0, cy: cy0,
          startAngle, origRotation: s.rotation ?? 0 };
      } else {
        dragRef.current = { mode: 'resize', corner, objId: obj.id,
          origX: s.x??0, origY: s.y??0, origW: s.width??100, origH: s.height??60 };
      }
      e.preventDefault();
      return;
    }

    // Group-scope-aware: if user has entered a group (double-clicked),
    // click selects the child directly; otherwise clicking a child selects its group.
    const groupedMap = {};
    for (const o of objects) if (o.type === 'group') for (const cid of (o.childIds??[])) groupedMap[cid] = o.id;

    const hit = findHit(mx, my);
    if (hit) {
      let effectiveId = hit.id;
      if (groupedMap[hit.id]) {
        if (groupScope && groupedMap[hit.id] === groupScope) {
          effectiveId = hit.id; // inside the scoped group — select the child
        } else {
          effectiveId = groupedMap[hit.id];
        }
      }
      const effectiveObj = objects.find(o => o.id === effectiveId);
      if (effectiveObj?.locked) return;

      if (shift) {
        setSelectedIds(prev => prev.includes(effectiveId) ? prev.filter(id => id !== effectiveId) : [...prev, effectiveId]);
      } else {
        setSelectedIds([effectiveId]);
        if (effectiveObj?.type === 'group') {
          const childStates = {};
          for (const cid of (effectiveObj.childIds ?? [])) {
            const child = objects.find(o => o.id === cid);
            if (child) { const cs = getStateAt(child, t); childStates[cid] = { x: cs.x??0, y: cs.y??0 }; }
          }
          dragRef.current = { mode: 'group-move', groupId: effectiveId, startMx: mx, startMy: my, childStates };
        } else {
          const s = getStateAt(effectiveObj ?? hit, t);
          dragRef.current = { mode: 'move', objId: effectiveId, offX: mx-(s.x??0), offY: my-(s.y??0) };
        }
      }
      e.preventDefault();
    } else {
      if (!shift) { setSelectedIds([]); if (groupScope) setGroupScope(null); }
    }
  }, [getCanvasMouse, findHit, hitCorner, groupScope]);

  const handleDoubleClick = useCallback((e) => {
    const { mx, my } = getCanvasMouse(e);
    const objects = specRef.current.objects;
    const groupedMap = {};
    for (const o of objects) if (o.type === 'group') for (const cid of (o.childIds??[])) groupedMap[cid] = o.id;
    const hit = findHit(mx, my);
    if (!hit) return;
    if (groupedMap[hit.id]) {
      setGroupScope(groupedMap[hit.id]);
      setSelectedIds([hit.id]);
    }
  }, [getCanvasMouse, findHit]);

  // Hover cursor feedback — read handle/hit state and drive data-cursor attribute
  const handleHover = useCallback((e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (dragRef.current) return; // live drag sets cursor via grabbing state
    const { mx, my } = getCanvasMouse(e);
    const corner = hitCorner(mx, my);
    if (corner === 'rotate') { canvas.dataset.cursor = 'grab'; return; }
    if (corner === 'tl' || corner === 'br') { canvas.dataset.cursor = 'nwse'; return; }
    if (corner === 'tr' || corner === 'bl') { canvas.dataset.cursor = 'nesw'; return; }
    const hit = findHit(mx, my);
    canvas.dataset.cursor = hit ? 'move' : '';
  }, [getCanvasMouse, hitCorner, findHit]);

  useEffect(() => {
    const onMove = (e) => {
      if (!dragRef.current) return;
      if (canvasRef.current) canvasRef.current.dataset.cursor = 'grabbing';
      const { mx, my } = getCanvasMouse(e);
      const d = dragRef.current;
      if (d.mode === 'move') {
        overrideRef.current[d.objId] = { x: mx - d.offX, y: my - d.offY };
      } else if (d.mode === 'group-move') {
        const dx = mx - d.startMx, dy = my - d.startMy;
        for (const [cid, orig] of Object.entries(d.childStates)) {
          overrideRef.current[cid] = { x: orig.x + dx, y: orig.y + dy };
        }
      } else if (d.mode === 'rotate') {
        const angle = Math.atan2(my - d.cy, mx - d.cx);
        const delta = (angle - d.startAngle) * (180 / Math.PI);
        overrideRef.current[d.objId] = { rotation: d.origRotation + delta };
      } else if (d.mode === 'resize') {
        const MIN = 20;
        let nx = d.origX, ny = d.origY, nw = d.origW, nh = d.origH;
        if (d.corner==='br') { nw=Math.max(MIN,mx-d.origX); nh=Math.max(MIN,my-d.origY); }
        if (d.corner==='bl') { nx=Math.min(mx,d.origX+d.origW-MIN); nw=(d.origX+d.origW)-nx; nh=Math.max(MIN,my-d.origY); }
        if (d.corner==='tr') { nw=Math.max(MIN,mx-d.origX); ny=Math.min(my,d.origY+d.origH-MIN); nh=(d.origY+d.origH)-ny; }
        if (d.corner==='tl') { nx=Math.min(mx,d.origX+d.origW-MIN); nw=(d.origX+d.origW)-nx; ny=Math.min(my,d.origY+d.origH-MIN); nh=(d.origY+d.origH)-ny; }
        overrideRef.current[d.objId] = { x: nx, y: ny, width: nw, height: nh };
      }
    };
    const onUp = () => {
      if (!dragRef.current) return;
      const d = dragRef.current;
      if (d.mode === 'group-move') {
        for (const cid of Object.keys(d.childStates)) {
          const ov = overrideRef.current[cid];
          if (ov) { writeKeyframe(cid, ov); delete overrideRef.current[cid]; }
        }
      } else {
        const ov = overrideRef.current[d.objId];
        if (ov) { writeKeyframe(d.objId, ov); delete overrideRef.current[d.objId]; }
      }
      dragRef.current = null;
      if (canvasRef.current) canvasRef.current.dataset.cursor = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  }, [getCanvasMouse, writeKeyframe]);

  // ── Add / delete / text update ────────────────────────────────────────────
  const addObject = useCallback((type) => {
    const id  = nanoid();
    const cnt = specRef.current.objects.length;
    const def = makeDefaults(type, cnt);
    const label = `${type[0].toUpperCase() + type.slice(1)} ${cnt+1}`;
    const newObj = {
      id, type, label,
      content: type === 'text' ? 'Edit me' : '',
      defaults: def,
      keyframes: [{ t: 0, state: { ...def } }],
    };
    commitDoc({ ...specRef.current, objects: [...specRef.current.objects, newObj] });
    setSelectedIds([id]);
  }, [commitDoc]);

  const addImage = useCallback((src) => {
    if (!src) return;
    const id  = nanoid();
    const cnt = specRef.current.objects.length;
    // Try to get natural dimensions from cache, default to 320×240
    const cached = imgCacheRef.current[src];
    const w = (cached?.naturalWidth  > 0 ? Math.min(cached.naturalWidth,  specRef.current.width  ?? 960) : 320);
    const h = (cached?.naturalHeight > 0 ? Math.min(cached.naturalHeight, specRef.current.height ?? 540) : 240);
    const def = makeDefaults('image', cnt, { width: w, height: h });
    const dur = specRef.current.duration ?? 4;
    const newObj = {
      id, type: 'image', label: `Image ${cnt+1}`, src,
      defaults: def,
      keyframes: [{ t: 0, state: { ...def } }, { t: dur, state: { ...def } }],
    };
    commitDoc({ ...specRef.current, objects: [...specRef.current.objects, newObj] });
    setSelectedIds([id]);
  }, [commitDoc]);

  const promptImage = useCallback(() => {
    setShowImagePicker(true);
  }, []);

  const pickImage = useCallback((url) => {
    setShowImagePicker(false);
    if (!url) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => { imgCacheRef.current[url] = img; addImage(url); };
    img.onerror = () => addImage(url);
    img.src = url;
  }, [addImage]);

  const deleteObject = useCallback((id) => {
    commitDoc({ ...specRef.current, objects: specRef.current.objects.filter(o => o.id !== id) });
    setSelectedIds(prev => prev.filter(i => i !== id));
  }, [commitDoc]);

  const updateTextContent = useCallback((id, content) => {
    commitDoc({ ...specRef.current, objects: specRef.current.objects.map(o => o.id === id ? { ...o, content } : o) });
  }, [commitDoc]);

  const togglePlay = useCallback(() => {
    // If nothing is animated (every object has ≤1 keyframe), show a hint instead of silent-playing
    if (!playingRef.current) {
      const hasAnyMotion = specRef.current.objects.some(o => (o.keyframes?.length ?? 0) >= 2);
      if (!hasAnyMotion) {
        setPlayHint('No keyframes yet. Move the scrubber, then drag a shape to create your first keyframe.');
        return;
      }
    }
    setIsPlaying(v => !v);
  }, []);

  // ── Export ────────────────────────────────────────────────────────────────
  const [exportStatus, setExportStatus] = useState(null); // null | string

  const exportWebM = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || exportStatus) return;
    setIsPlaying(false); playingRef.current = false;
    try {
      const fps = 30;
      const dur = specRef.current.duration ?? 4;
      const totalFrames = Math.ceil(dur * fps);
      const frameMs = 1000 / fps;
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9' : 'video/webm';
      const stream = canvas.captureStream(0);
      const track  = stream.getVideoTracks()[0];
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 });
      const chunks = [];
      recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url  = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'animation.webm'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setExportStatus(null); setCurrentTime(0); timeRef.current = 0;
      };
      setExportStatus('Rendering 0%');
      recorder.start();
      for (let i = 0; i <= totalFrames; i++) {
        const t = Math.min((i / totalFrames) * dur, dur);
        draw(t);
        track.requestFrame();
        if (i % 5 === 0) setExportStatus(`Rendering ${Math.round((i / totalFrames) * 100)}%`);
        await new Promise(r => setTimeout(r, frameMs));
      }
      recorder.stop();
    } catch (err) {
      console.error('[theatre] WebM export failed', err);
      setExportStatus(null);
      setPlayHint('WebM export failed: ' + (err?.message ?? 'unknown error'));
    }
  }, [exportStatus, draw]);

  const exportGIF = useCallback(async () => {
    if (exportStatus) return;
    try {
      const { width, height, duration: dur = 4 } = specRef.current;
      const fps = 20;
      const totalFrames = Math.ceil(dur * fps);
      const delayMs = Math.round(1000 / fps);
      const off = document.createElement('canvas');
      off.width = width; off.height = height;
      const ctx = off.getContext('2d');
      setExportStatus('Sampling palette…');
      const sampleCount = Math.min(8, totalFrames + 1);
      const allPixels = [];
      for (let s = 0; s < sampleCount; s++) {
        const t = (s / (sampleCount - 1)) * dur;
        draw(t, off);
        allPixels.push(new Uint8Array(ctx.getImageData(0, 0, width, height).data.buffer));
        await new Promise(r => setTimeout(r, 0));
      }
      const combined = new Uint8Array(allPixels.reduce((n, a) => n + a.length, 0));
      let off2 = 0;
      for (const a of allPixels) { combined.set(a, off2); off2 += a.length; }
      const palette = quantize(combined, 256);
      setExportStatus('Building GIF…');
      const encoder = GIFEncoder();
      for (let i = 0; i <= totalFrames; i++) {
        const t = Math.min((i / totalFrames) * dur, dur);
        draw(t, off);
        const index = applyPalette(ctx.getImageData(0, 0, width, height).data, palette);
        encoder.writeFrame(index, width, height, { palette, delay: delayMs });
        if (i % 5 === 0) {
          setExportStatus(`Building GIF… ${Math.round((i / totalFrames) * 100)}%`);
          await new Promise(r => setTimeout(r, 0));
        }
      }
      encoder.finish();
      const blob = new Blob([encoder.bytes()], { type: 'image/gif' });
      const url  = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'animation.gif'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportStatus(null);
    } catch (err) {
      console.error('[theatre] GIF export failed', err);
      setExportStatus(null);
      setPlayHint('GIF export failed: ' + (err?.message ?? 'unknown error'));
    }
  }, [exportStatus, draw]);

  // ── Current state of selected object (for props panel) ────────────────────
  const selectedObj = spec.objects.find(o => o.id === selectedId);
  const selState    = selectedObj ? getStateAt(selectedObj, currentTime) : null;

  const setProp = useCallback((key, val) => {
    if (!selectedId) return;
    writeKeyframe(selectedId, { [key]: val });
  }, [writeKeyframe, selectedId]);

  const duration = spec.duration ?? 4;

  const selectedObjIsText  = selectedObj?.type === 'text';
  const selectedObjIsImage = selectedObj?.type === 'image';
  const selectedObjIsShape = selectedObj && !['image','group'].includes(selectedObj.type);
  const scopeGroup = groupScope ? spec.objects.find(o => o.id === groupScope) : null;

  return (
    <div className="theatre-editor-wrap">
      {/* Toolbar */}
      <div className="theatre-toolbar">
        <div className="theatre-toolbar-left">
          <span className="editor-type-badge theatre">THEATRE</span>
          <span className={`editor-save-indicator ${isDirty ? 'dirty' : 'clean'}`}>
            {isDirty ? '● unsaved' : '✓ saved'}
          </span>
          <span className="slides-toolbar-sep" />
          <button className="theatre-insert-btn" onClick={undo} disabled={!historyRef.current.past.length} title="Undo (⌘Z)">
            <Undo2 size={13}/>
          </button>
          <button className="theatre-insert-btn" onClick={redo} disabled={!historyRef.current.future.length} title="Redo (⌘⇧Z)">
            <Redo2 size={13}/>
          </button>
        </div>
        <div className="theatre-insert-group">
          <button className="theatre-insert-btn icon-only" onClick={() => addObject('rect')}     title="Rectangle"><Square       size={14}/></button>
          <button className="theatre-insert-btn icon-only" onClick={() => addObject('circle')}   title="Circle / ellipse"><Circle       size={14}/></button>
          <button className="theatre-insert-btn icon-only" onClick={() => addObject('triangle')} title="Triangle"><TriangleIcon size={14}/></button>
          <button className="theatre-insert-btn icon-only" onClick={() => addObject('line')}     title="Line"><Minus        size={14}/></button>
          <button className="theatre-insert-btn icon-only" onClick={() => addObject('text')}     title="Text"><Type         size={14}/></button>
          <button className="theatre-insert-btn icon-only" onClick={promptImage}                  title="Image from project"><ImageIcon size={14}/></button>
        </div>
        <div className="theatre-toolbar-right">
          <label className="theatre-swatch-wrap" title="Canvas background">
            <span className="theatre-swatch-label">BG</span>
            <span className="theatre-swatch" style={{ background: spec.backgroundColor || '#ffffff' }} />
            <input
              type="color"
              className="theatre-swatch-input"
              value={spec.backgroundColor || '#ffffff'}
              onChange={e => commitDoc({ ...specRef.current, backgroundColor: e.target.value })}
            />
          </label>
          <span className="slides-toolbar-sep" />
          <button className="theatre-insert-btn" onClick={() => { setCurrentTime(0); timeRef.current = 0; setIsPlaying(false); }} title="Rewind to start">
            <SkipBack size={13}/>
          </button>
          <button className="theatre-insert-btn icon-only" onClick={togglePlay} title={isPlaying ? 'Pause' : 'Play'}>
            {isPlaying ? <Pause size={14}/> : <Play size={14}/>}
          </button>
          {selectedId && (
            <button className="theatre-insert-btn icon-only" onClick={() => writeKeyframe(selectedId, {})} title="Record keyframe at current time">
              <Diamond size={14}/>
            </button>
          )}
          <span className="slides-toolbar-sep" />
          <button className="theatre-insert-btn icon-only" onClick={() => { saveFile(fileId); setIsDirty(false); }} title="Save (⌘S)">
            <Save size={14}/>
          </button>
          <span className="slides-toolbar-sep" />
          {/* Export buttons keep labels — distinct formats matter at a glance */}
          <button className="theatre-insert-btn" onClick={exportWebM} disabled={!!exportStatus} title="Export as WebM video (plays in all browsers + VLC)">
            <Download size={13}/> WebM
          </button>
          <button className="theatre-insert-btn" onClick={exportGIF}  disabled={!!exportStatus} title="Export as animated GIF">
            <Download size={13}/> GIF
          </button>
          {exportStatus && <span className="theatre-export-status">{exportStatus}</span>}
          <span className="slides-toolbar-sep" />
          <button
            className="theatre-insert-btn icon-only"
            onClick={() => setShowShortcuts(v => !v)}
            title="Keyboard shortcuts"
          >
            <HelpCircle size={14}/>
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="theatre-editor-body">
        {/* Object list */}
        <div className="theatre-object-panel">
          <div className="theatre-panel-header">Objects</div>
          {spec.objects.length === 0 && <div className="theatre-panel-empty">Nothing yet.<br/>Add a shape above.</div>}
          {(() => {
            const groupedIds = new Set(spec.objects.filter(o => o.type === 'group').flatMap(g => g.childIds ?? []));
            return spec.objects.map(obj => {
              const isGrouped = groupedIds.has(obj.id);
              const isGroup   = obj.type === 'group';
              return (
                <div key={obj.id}>
                  <div
                    className={`theatre-object-row${selectedIds.includes(obj.id) ? ' selected' : ''}${isGrouped ? ' grouped-child' : ''}${obj.hidden ? ' hidden' : ''}`}
                    style={isGrouped ? { paddingLeft: 20 } : undefined}
                    onClick={e => {
                      if (e.shiftKey) setSelectedIds(prev => prev.includes(obj.id) ? prev.filter(i => i !== obj.id) : [...prev, obj.id]);
                      else setSelectedIds([obj.id]);
                    }}
                  >
                    <span className="theatre-obj-icon">
                      {isGroup                  && <span style={{ fontSize: 9 }}>▶</span>}
                      {obj.type === 'rect'     && <Square       size={12}/>}
                      {obj.type === 'circle'   && <Circle       size={12}/>}
                      {obj.type === 'triangle' && <TriangleIcon size={12}/>}
                      {obj.type === 'line'     && <Minus        size={12}/>}
                      {obj.type === 'text'     && <Type         size={12}/>}
                      {obj.type === 'image'    && <ImageIcon    size={12}/>}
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
                    {!isGroup && <span className="theatre-kf-count">{obj.keyframes?.length ?? 0}kf</span>}
                    <button
                      className="theatre-row-btn"
                      title={obj.hidden ? 'Show' : 'Hide'}
                      onClick={e => { e.stopPropagation(); toggleHidden(obj.id); }}
                    >
                      {obj.hidden ? <EyeOff size={11}/> : <Eye size={11}/>}
                    </button>
                    <button
                      className="theatre-row-btn"
                      title={obj.locked ? 'Unlock' : 'Lock'}
                      onClick={e => { e.stopPropagation(); toggleLocked(obj.id); }}
                    >
                      {obj.locked ? <Lock size={11}/> : <Unlock size={11}/>}
                    </button>
                    <button
                      className="theatre-delete-btn"
                      title="Delete"
                      onClick={e => { e.stopPropagation(); deleteObject(obj.id); }}
                    >
                      <Trash2 size={11}/>
                    </button>
                  </div>
                </div>
              );
            });
          })()}
        </div>

        {/* Canvas + scrubber */}
        <div className="theatre-canvas-col">
          <div ref={containerRef} className="theatre-canvas-area">
            <canvas
              ref={canvasRef}
              width={spec.width}
              height={spec.height}
              className="theatre-canvas"
              onMouseDown={handleMouseDown}
              onMouseMove={handleHover}
              onDoubleClick={handleDoubleClick}
              onMouseLeave={() => { if (canvasRef.current) canvasRef.current.dataset.cursor = ''; }}
            />

            {/* Scope breadcrumb */}
            {scopeGroup && (
              <div className="theatre-scope-bar">
                Editing inside <strong>{scopeGroup.label}</strong> · <span onClick={() => setGroupScope(null)}>exit (Esc)</span>
              </div>
            )}

            {/* Empty-state hero */}
            {spec.objects.length === 0 && (
              <div className="theatre-empty-hero">
                <svg viewBox="0 0 280 120" width="220" height="96" aria-hidden>
                  <line x1="20" y1="80" x2="260" y2="80" stroke="currentColor" strokeWidth="1.5" opacity="0.4"/>
                  <circle cx="70" cy="80" r="4" fill="currentColor" opacity="0.6"/>
                  <circle cx="210" cy="80" r="4" fill="currentColor" opacity="0.6"/>
                  <path d="M 70 55 Q 140 10, 210 55" stroke="currentColor" strokeWidth="1.5" fill="none" opacity="0.7" strokeDasharray="3 4"/>
                  <rect x="56" y="41" width="28" height="28" fill="var(--cyan)" opacity="0.85"/>
                  <rect x="196" y="41" width="28" height="28" fill="var(--color-warn)" opacity="0.85" transform="rotate(25 210 55)"/>
                  <g transform="translate(70 80)" fill="var(--color-warn)">
                    <rect x="-4" y="-4" width="8" height="8" transform="rotate(45)"/>
                  </g>
                  <g transform="translate(210 80)" fill="var(--color-warn)">
                    <rect x="-4" y="-4" width="8" height="8" transform="rotate(45)"/>
                  </g>
                </svg>
                <div className="theatre-empty-title">A stage for things that move.</div>
                <div className="theatre-empty-sub">Drop a shape, text, or image — then scrub the timeline and drag to keyframe.</div>
                <div className="theatre-empty-steps">
                  <span>1. Add a shape</span>
                  <span>2. Move the scrubber →</span>
                  <span>3. Drag the shape</span>
                </div>
              </div>
            )}

            {/* Play hint toast */}
            {playHint && <div className="theatre-toast">{playHint}</div>}
          </div>

          {/* Timeline */}
          <div className="theatre-timeline">
            <span className="theatre-time-label">{currentTime.toFixed(2)}s</span>
            <div className="theatre-scrubber-wrap">
              <input
                type="range"
                className="theatre-scrubber"
                min={0} max={duration} step={0.01}
                value={currentTime}
                onChange={e => {
                  const t = Number(e.target.value);
                  setCurrentTime(t); timeRef.current = t; setIsPlaying(false);
                  setPropsKey(k => k+1);
                }}
              />
              {selectedObj?.keyframes?.map((kf, i) => (
                <div
                  key={i}
                  className="theatre-kf-marker"
                  style={{ left: `${(kf.t / duration) * 100}%` }}
                  title={`${kf.t.toFixed(2)}s`}
                />
              ))}
            </div>
            <span className="theatre-time-label">{duration}s</span>
          </div>
        </div>

        {/* Properties panel */}
        <div className="theatre-props-panel">
          <div className="theatre-panel-header">
            Properties {selState ? `@ ${currentTime.toFixed(2)}s` : ''}
          </div>
          {!selState && (
            <div className="theatre-panel-empty">
              Select an object on the canvas or in the list.
            </div>
          )}
          {selState && (
            <>
              <div className="theatre-selected-name" title={selectedObj.label}>{selectedObj.label}</div>
              <div key={`${selectedId}-${propsKey}`} className="theatre-props-body">
                <PropInput label="X"  value={selState.x ?? 0}   onChange={v => setProp('x', v)}   kfState={propKfState(selectedObj, 'x', currentTime)} />
                <PropInput label="Y"  value={selState.y ?? 0}   onChange={v => setProp('y', v)}   kfState={propKfState(selectedObj, 'y', currentTime)} />
                <PropInput label="W"  value={selState.width ?? 100}  onChange={v => setProp('width', v)}  min={1} kfState={propKfState(selectedObj, 'width', currentTime)} />
                <PropInput label="H"  value={selState.height ?? 60}  onChange={v => setProp('height', v)} min={1} kfState={propKfState(selectedObj, 'height', currentTime)} />
                <PropInput label="°"  value={selState.rotation ?? 0} onChange={v => setProp('rotation', v)} min={-360} max={360} kfState={propKfState(selectedObj, 'rotation', currentTime)} />
                <PropInput label="α"  value={selState.opacity ?? 1}  onChange={v => setProp('opacity', v)} min={0} max={1} step={0.01} kfState={propKfState(selectedObj, 'opacity', currentTime)} />

                {selectedObj?.type === 'rect' && (
                  <PropInput label="r" value={selState.cornerRadius ?? 6} onChange={v => setProp('cornerRadius', v)} min={0} max={500} kfState={propKfState(selectedObj, 'cornerRadius', currentTime)} />
                )}

                {selectedObjIsShape && (
                  <label className="theatre-prop-row">
                    <span className="theatre-prop-label">Fill</span>
                    <div className="theatre-color-wrap">
                      <span className="theatre-swatch-small" style={{ background: selState.fill || '#2563eb' }} />
                      <input
                        type="color"
                        className="theatre-color-hidden"
                        value={selState.fill?.startsWith('#') ? selState.fill : '#2563eb'}
                        onChange={e => setProp('fill', e.target.value)}
                      />
                    </div>
                  </label>
                )}

                {selectedObjIsShape && (
                  <>
                    <label className="theatre-prop-row">
                      <span className="theatre-prop-label">Line</span>
                      <div className="theatre-color-wrap">
                        <span className="theatre-swatch-small" style={{ background: selState.strokeColor || '#0f172a' }} />
                        <input
                          type="color"
                          className="theatre-color-hidden"
                          value={selState.strokeColor?.startsWith('#') ? selState.strokeColor : '#0f172a'}
                          onChange={e => setProp('strokeColor', e.target.value)}
                        />
                      </div>
                    </label>
                    <PropInput label="lw" value={selState.strokeWidth ?? 0} onChange={v => setProp('strokeWidth', v)} min={0} max={80} kfState={propKfState(selectedObj, 'strokeWidth', currentTime)} />
                  </>
                )}

                {selectedObjIsText && (
                  <>
                    <PropInput label="px" value={selState.fontSize ?? 40} onChange={v => setProp('fontSize', v)} min={8} max={400} kfState={propKfState(selectedObj, 'fontSize', currentTime)} />
                    <label className="theatre-prop-row">
                      <span className="theatre-prop-label">Aa</span>
                      <select
                        className="theatre-prop-select"
                        value={selState.fontFamily ?? 'DM Sans'}
                        onChange={e => setProp('fontFamily', e.target.value)}
                        style={{ fontFamily: `"${selState.fontFamily ?? 'DM Sans'}", system-ui` }}
                      >
                        {FONTS.map(f => <option key={f} value={f} style={{ fontFamily: `"${f}", system-ui` }}>{f}</option>)}
                      </select>
                    </label>
                    <label className="theatre-prop-row">
                      <span className="theatre-prop-label">Wt</span>
                      <select
                        className="theatre-prop-select"
                        value={selState.fontWeight ?? 600}
                        onChange={e => setProp('fontWeight', Number(e.target.value))}
                      >
                        {WEIGHTS.map(w => <option key={w} value={w}>{w}</option>)}
                      </select>
                    </label>
                    <div className="theatre-prop-row theatre-seg-group">
                      <span className="theatre-prop-label">&nbsp;</span>
                      <SegBtn active={(selState.fontWeight ?? 600) >= 700}
                              onClick={() => setProp('fontWeight', (selState.fontWeight ?? 600) >= 700 ? 600 : 700)}
                              title="Bold"><Bold size={12}/></SegBtn>
                      <SegBtn active={selState.fontStyle === 'italic'}
                              onClick={() => setProp('fontStyle', selState.fontStyle === 'italic' ? 'normal' : 'italic')}
                              title="Italic"><Italic size={12}/></SegBtn>
                    </div>
                    <div className="theatre-prop-row theatre-seg-group">
                      <span className="theatre-prop-label">&nbsp;</span>
                      <SegBtn active={(selState.textAlign ?? 'left') === 'left'}   onClick={() => setProp('textAlign', 'left')}   title="Align left"><AlignLeft   size={12}/></SegBtn>
                      <SegBtn active={(selState.textAlign ?? 'left') === 'center'} onClick={() => setProp('textAlign', 'center')} title="Align center"><AlignCenter size={12}/></SegBtn>
                      <SegBtn active={(selState.textAlign ?? 'left') === 'right'}  onClick={() => setProp('textAlign', 'right')}  title="Align right"><AlignRight  size={12}/></SegBtn>
                    </div>
                  </>
                )}

                {selectedObjIsImage && (
                  <label className="theatre-prop-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 3 }}>
                    <span className="theatre-prop-label" style={{ width: 'auto' }}>URL</span>
                    <input
                      className="theatre-prop-input"
                      style={{ width: '100%' }}
                      defaultValue={selectedObj.src || ''}
                      placeholder="https://…"
                      onBlur={e => {
                        const url = e.target.value.trim();
                        if (url && url !== selectedObj.src) {
                          delete imgCacheRef.current[selectedObj.src];
                          commitDoc({
                            ...specRef.current,
                            objects: specRef.current.objects.map(o => o.id === selectedId ? { ...o, src: url } : o),
                          });
                        }
                      }}
                      onKeyDown={e => e.key === 'Enter' && e.target.blur()}
                    />
                  </label>
                )}
              </div>
            </>
          )}

          {selState && selectedObj && selectedObj.type !== 'group' && (
            <>
              <div className="theatre-panel-header">Easing</div>
              <div className="theatre-prop-row" style={{ padding: '4px 8px' }}>
                <select
                  className="theatre-prop-select"
                  value={selectedObj.easing ?? 'linear'}
                  onChange={e => commitDoc({
                    ...specRef.current,
                    objects: specRef.current.objects.map(o => o.id === selectedId ? { ...o, easing: e.target.value } : o),
                  })}
                >
                  <option value="linear">Linear</option>
                  <option value="easeIn">Ease In</option>
                  <option value="easeOut">Ease Out</option>
                  <option value="easeInOut">Ease In-Out</option>
                </select>
              </div>
              <div className="theatre-panel-header">Arrange</div>
              <div className="theatre-arrange-row">
                <button className="theatre-arrange-btn" title="Bring forward (⌘])" onClick={() => moveZ(selectedIds, 'forward')}><ChevronUp size={12}/></button>
                <button className="theatre-arrange-btn" title="Send backward (⌘[)" onClick={() => moveZ(selectedIds, 'backward')}><ChevronDown size={12}/></button>
                <button className="theatre-arrange-btn" title="Bring to front (⌘⇧])" onClick={() => moveZ(selectedIds, 'front')}>Front</button>
                <button className="theatre-arrange-btn" title="Send to back (⌘⇧[)" onClick={() => moveZ(selectedIds, 'back')}>Back</button>
                <button className="theatre-arrange-btn" title="Duplicate (⌘D)" onClick={() => duplicateIds(selectedIds)}><Copy size={12}/></button>
              </div>
            </>
          )}

          {selState && selectedObj && (
            <>
              <div className="theatre-panel-header">Label</div>
              <div style={{ padding: '4px 8px' }}>
                <input
                  className="theatre-prop-input"
                  style={{ width: '100%' }}
                  value={selectedObj.label}
                  onChange={e => commitDoc({
                    ...specRef.current,
                    objects: specRef.current.objects.map(o => o.id === selectedId ? { ...o, label: e.target.value } : o),
                  })}
                />
              </div>
            </>
          )}
          <div className="theatre-panel-header">Canvas</div>
          <div style={{ padding: '4px 8px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label className="theatre-prop-row">
              <span className="theatre-prop-label">dur</span>
              <input
                className="theatre-prop-input"
                type="number" min={0.5} max={60} step={0.5}
                value={spec.duration ?? 4}
                onChange={e => commitDoc({ ...specRef.current, duration: Math.max(0.5, Number(e.target.value)) })}
              />
            </label>
            <label className="theatre-prop-row">
              <span className="theatre-prop-label">W</span>
              <input className="theatre-prop-input" type="number" min={1} max={MAX_CANVAS} value={spec.width ?? 960}
                onChange={e => commitDoc({ ...specRef.current, width:  Math.max(1, Math.min(MAX_CANVAS, Number(e.target.value))) })} />
            </label>
            <label className="theatre-prop-row">
              <span className="theatre-prop-label">H</span>
              <input className="theatre-prop-input" type="number" min={1} max={MAX_CANVAS} value={spec.height ?? 540}
                onChange={e => commitDoc({ ...specRef.current, height: Math.max(1, Math.min(MAX_CANVAS, Number(e.target.value))) })} />
            </label>
          </div>
          <div className="theatre-props-hint">
            Drag to move · drag corners to resize.<br/>
            Double-click a group to edit children.<br/>
            Arrow keys nudge · ⌘Z undo · ? for more
          </div>
        </div>
      </div>

      {/* ── Shortcuts popover ─────────────────────────────────────────── */}
      {showShortcuts && (
        <div className="theatre-modal-overlay" onClick={() => setShowShortcuts(false)}>
          <div className="theatre-modal-card" style={{ width: 380 }} onClick={e => e.stopPropagation()}>
            <div className="theatre-modal-head">
              <span>Keyboard shortcuts</span>
              <button className="sidebar-icon-btn" onClick={() => setShowShortcuts(false)}><X size={14}/></button>
            </div>
            <div className="theatre-shortcut-list">
              {[
                ['⌘Z / ⌘⇧Z', 'Undo / Redo'],
                ['⌘S',        'Save'],
                ['⌘D',        'Duplicate selection'],
                ['⌘C / ⌘V',   'Copy / Paste'],
                ['⌘G / ⌘⇧G',  'Group / Ungroup'],
                ['⌘] / ⌘[',   'Bring forward / Send backward'],
                ['⌘⇧] / ⌘⇧[', 'Bring to front / Send to back'],
                ['Arrows',    'Nudge 1px (⇧ = 10px)'],
                ['Double-click', 'Enter group'],
                ['Esc',       'Deselect / exit group'],
                ['⇧-click',   'Multi-select'],
                ['⌫',         'Delete selection'],
              ].map(([k, d]) => (
                <div key={k} className="theatre-shortcut-row">
                  <kbd>{k}</kbd>
                  <span>{d}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Image Picker Modal ──────────────────────────────────────────── */}
      {showImagePicker && (() => {
        const imageFiles = projectFiles.filter(f => IMAGE_EXTS.has(f.type));
        const assetItems = projectAssets ?? [];
        const hasAny = imageFiles.length > 0 || assetItems.length > 0;
        return (
          <div className="theatre-modal-overlay" onClick={() => setShowImagePicker(false)}>
            <div className="theatre-modal-card" style={{ width: 520, maxHeight: 'min(70vh, 640px)' }} onClick={e => e.stopPropagation()}>
              <div className="theatre-modal-head">
                <span>Pick an image</span>
                <button className="sidebar-icon-btn" onClick={() => setShowImagePicker(false)}><X size={14}/></button>
              </div>
              <div className="theatre-modal-body theatre-image-grid">
                {!hasAny && (
                  <p className="theatre-modal-empty">
                    No image files in this project yet.<br/>
                    Upload images via the file tree (+ → Image Asset) or add <code>.png/.jpg</code> files.
                  </p>
                )}
                {imageFiles.map(f => {
                  const url = `/api/projects/${projectId}/files/${encodeURIComponent(f.name)}/raw`;
                  return (
                    <button key={f.name} className="theatre-image-tile" onClick={() => pickImage(url)} title={f.name}>
                      <img src={url} alt={f.name} loading="lazy" />
                      <span>{f.name}</span>
                    </button>
                  );
                })}
                {assetItems.map(asset => (
                  <button key={asset.name} className="theatre-image-tile" onClick={() => pickImage(asset.url)} title={asset.displayName || asset.name}>
                    <img src={asset.url} alt={asset.displayName || asset.name} loading="lazy" />
                    <span>{asset.displayName || asset.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
