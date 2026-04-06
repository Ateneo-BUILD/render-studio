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
import { Square, Circle, Type, Trash2, Play, Pause, SkipBack, Diamond, Save, ImageIcon, X, Download } from 'lucide-react';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import useStore from '../../store/index.js';
import { useDebounce } from './editorTheme.js';

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'image']);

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
  if (type === 'rect')   return { x: 100+off, y: 100+off, width: 220, height: 130, rotation: 0, opacity: 1, fill: '#2563eb' };
  if (type === 'circle') return { x: 200+off, y: 140+off, width: 160, height: 160, rotation: 0, opacity: 1, fill: '#06b6d4' };
  if (type === 'text')   return { x:  80+off, y: 200+off, width: 440, height:  80, rotation: 0, opacity: 1, fill: '#0f172a', fontSize: 40 };
  if (type === 'image')  return { x: 100+off, y: 100+off, width: 320, height: 240, rotation: 0, opacity: 1, ...extra };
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
  for (let i = 0; i < sorted.length-1; i++) {
    const kA = sorted[i], kB = sorted[i+1];
    if (t >= kA.t && t <= kB.t) {
      const frac = (t - kA.t) / (kB.t - kA.t);
      const out = {};
      for (const k of new Set([...Object.keys(kA.state), ...Object.keys(kB.state)])) {
        if (k === 'fill') out[k] = lerpColor(kA.state[k]??'#000', kB.state[k]??'#000', frac);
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

function fillRoundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, Math.abs(w)/2, Math.abs(h)/2);
  ctx.beginPath();
  ctx.moveTo(x+r, y);
  ctx.lineTo(x+w-r, y); ctx.quadraticCurveTo(x+w, y, x+w, y+r);
  ctx.lineTo(x+w, y+h-r); ctx.quadraticCurveTo(x+w, y+h, x+w-r, y+h);
  ctx.lineTo(x+r, y+h); ctx.quadraticCurveTo(x, y+h, x, y+h-r);
  ctx.lineTo(x, y+r); ctx.quadraticCurveTo(x, y, x+r, y);
  ctx.closePath(); ctx.fill();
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
function PropInput({ label, value, onChange, type = 'number', min, max, step = 1 }) {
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
    </label>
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

  specRef.current    = spec;
  selectedRef.current = selectedIds;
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
      const s    = getStateAt(obj, t);
      const ov   = overrideRef.current[obj.id] ?? {};
      const x    = (ov.x    ?? s.x    ?? 0);
      const y    = (ov.y    ?? s.y    ?? 0);
      const w    = (ov.width  ?? s.width  ?? 100);
      const h    = (ov.height ?? s.height ?? 60);
      const rot  = (((ov.rotation ?? s.rotation) ?? 0) * Math.PI) / 180;
      const op   = Math.max(0, Math.min(1, s.opacity ?? 1));
      const fill = s.fill ?? '#2563eb';

      ctx.save();
      ctx.globalAlpha = op;
      ctx.translate(x + w/2, y + h/2);
      ctx.rotate(rot);

      if (obj.type === 'rect') {
        ctx.fillStyle = fill;
        fillRoundRect(ctx, -w/2, -h/2, w, h, 6);
      } else if (obj.type === 'circle') {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(1, w/2), Math.max(1, h/2), 0, 0, Math.PI*2);
        ctx.fill();
      } else if (obj.type === 'text') {
        const fs = s.fontSize ?? 40;
        ctx.fillStyle = fill;
        ctx.font = `600 ${fs}px "DM Sans", system-ui, sans-serif`;
        ctx.textBaseline = 'middle';
        ctx.fillText(obj.content || obj.label || 'Text', -w/2, 0);
      } else if (obj.type === 'image') {
        const url = obj.src;
        if (url) {
          const cache = imgCacheRef.current;
          if (cache[url]?.complete) {
            ctx.drawImage(cache[url], -w/2, -h/2, w, h);
          } else if (!cache[url]) {
            // Start loading; next frame will draw it
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.src = url;
            cache[url] = img;
          }
        } else {
          // Placeholder
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(-w/2, -h/2, w, h);
          ctx.fillStyle = '#475569';
          ctx.font = '14px system-ui';
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'center';
          ctx.fillText('No image', 0, 0);
          ctx.textAlign = 'left';
        }
      }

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
          if (!child) continue;
          const cs   = getStateAt(child, t);
          const ov   = overrideRef.current[childId] ?? {};
          const cx   = ov.x ?? cs.x ?? 0;
          const cy2  = ov.y ?? cs.y ?? 0;
          const cw   = ov.width  ?? cs.width  ?? 100;
          const ch   = ov.height ?? cs.height ?? 60;
          const crot = ((cs.rotation ?? 0) * Math.PI) / 180;
          const cop  = Math.max(0, Math.min(1, cs.opacity ?? 1));
          const cfill = cs.fill ?? '#2563eb';
          ctx.save();
          ctx.globalAlpha = cop;
          ctx.translate(cx + cw/2, cy2 + ch/2);
          ctx.rotate(crot);
          if (child.type === 'rect') { ctx.fillStyle = cfill; fillRoundRect(ctx, -cw/2, -ch/2, cw, ch, 6); }
          else if (child.type === 'circle') { ctx.fillStyle = cfill; ctx.beginPath(); ctx.ellipse(0,0,Math.max(1,cw/2),Math.max(1,ch/2),0,0,Math.PI*2); ctx.fill(); }
          else if (child.type === 'text') { const fs = cs.fontSize??40; ctx.fillStyle=cfill; ctx.font=`600 ${fs}px "DM Sans",system-ui,sans-serif`; ctx.textBaseline='middle'; ctx.fillText(child.content||child.label||'Text',-cw/2,0); }
          else if (child.type === 'image' && child.src) {
            const ic = imgCacheRef.current; if (ic[child.src]?.complete) ctx.drawImage(ic[child.src],-cw/2,-ch/2,cw,ch); else if (!ic[child.src]) { const i=new Image(); i.crossOrigin='anonymous'; i.src=child.src; ic[child.src]=i; }
          }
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

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  useEffect(() => {
    const h = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault(); saveFile(fileId); setIsDirty(false);
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedRef.current.length > 0) {
        e.preventDefault();
        const ids = selectedRef.current;
        commitDoc({ ...specRef.current, objects: specRef.current.objects.filter(o => !ids.includes(o.id)) });
        setSelectedIds([]);
      }
      if (e.key === 'Escape') { setSelectedIds([]); return; }
      // Cmd+G — group selected
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key === 'g') {
        e.preventDefault();
        const ids = selectedRef.current;
        if (ids.length < 2) return;
        const groupId = nanoid();
        const objs = specRef.current.objects;
        // Preserve z-order: non-selected objects first, then selected (inside group), then group on top
        const nonSelected = objs.filter(o => !ids.includes(o.id));
        const selected    = objs.filter(o =>  ids.includes(o.id));
        const groupCount  = objs.filter(o => o.type === 'group').length;
        const newGroup = { id: groupId, type: 'group', label: `Group ${groupCount + 1}`, childIds: ids };
        commitDoc({ ...specRef.current, objects: [...nonSelected, ...selected, newGroup] });
        setSelectedIds([groupId]);
        return;
      }
      // Cmd+Shift+G — ungroup
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === 'g') {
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
  }, [fileId, saveFile, commitDoc]);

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
    for (let i = objects.length-1; i >= 0; i--) {
      const obj = objects[i];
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

    // Check groups first (click on child → select group)
    const groupedMap = {};
    for (const o of objects) if (o.type === 'group') for (const cid of (o.childIds??[])) groupedMap[cid] = o.id;

    const hit = findHit(mx, my);
    if (hit) {
      const effectiveId = groupedMap[hit.id] ?? hit.id;
      const effectiveObj = objects.find(o => o.id === effectiveId);

      if (shift) {
        // Toggle selection
        setSelectedIds(prev => prev.includes(effectiveId) ? prev.filter(id => id !== effectiveId) : [...prev, effectiveId]);
      } else {
        setSelectedIds([effectiveId]);
        // Start move drag
        if (effectiveObj?.type === 'group') {
          // Capture original positions of all children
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
      if (!shift) setSelectedIds([]);
    }
  }, [getCanvasMouse, findHit, hitCorner]);

  useEffect(() => {
    const onMove = (e) => {
      if (!dragRef.current) return;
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
    setIsPlaying(v => !v);
  }, []);

  // ── Export ────────────────────────────────────────────────────────────────
  const [exportStatus, setExportStatus] = useState(null); // null | string

  const exportWebM = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || exportStatus) return;
    setIsPlaying(false); playingRef.current = false;

    const fps = 30;
    const dur = specRef.current.duration ?? 4;
    const totalFrames = Math.ceil(dur * fps);
    const frameMs = 1000 / fps;
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9' : 'video/webm';

    // captureStream(0) = manual mode; we call requestFrame() per frame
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
      draw(t); // draws to main canvas
      track.requestFrame(); // push exactly this frame into the stream
      if (i % 5 === 0) setExportStatus(`Rendering ${Math.round((i / totalFrames) * 100)}%`);
      await new Promise(r => setTimeout(r, frameMs));
    }

    recorder.stop();
  }, [exportStatus, draw]);

  const exportGIF = useCallback(async () => {
    if (exportStatus) return;
    const { width, height, duration: dur = 4 } = specRef.current;
    const fps = 20;
    const totalFrames = Math.ceil(dur * fps);
    const delayMs = Math.round(1000 / fps);
    const off = document.createElement('canvas');
    off.width = width; off.height = height;
    const ctx = off.getContext('2d');

    // Build a global palette from evenly sampled frames to avoid per-frame flicker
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
  }, [exportStatus, draw]);

  // ── Current state of selected object (for props panel) ────────────────────
  const selectedObj = spec.objects.find(o => o.id === selectedId);
  const selState    = selectedObj ? getStateAt(selectedObj, currentTime) : null;

  const setProp = useCallback((key, val) => {
    if (!selectedId) return;
    writeKeyframe(selectedId, { [key]: val });
  }, [writeKeyframe, selectedId]);

  const duration = spec.duration ?? 4;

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
          <button className="theatre-insert-btn" onClick={() => addObject('rect')}><Square size={13}/> Rect</button>
          <button className="theatre-insert-btn" onClick={() => addObject('circle')}><Circle size={13}/> Circle</button>
          <button className="theatre-insert-btn" onClick={() => addObject('text')}><Type size={13}/> Text</button>
          <button className="theatre-insert-btn" onClick={promptImage}><ImageIcon size={13}/> Image</button>
        </div>
        <div className="theatre-toolbar-right">
          <label className="theatre-insert-btn" title="Background color" style={{ gap: 6, cursor: 'pointer' }}>
            BG
            <input
              type="color"
              style={{ width: 20, height: 20, border: 'none', padding: 0, cursor: 'pointer', background: 'none' }}
              value={spec.backgroundColor || '#ffffff'}
              onChange={e => commitDoc({ ...specRef.current, backgroundColor: e.target.value })}
            />
          </label>
          <span className="slides-toolbar-sep" />
          <button className="theatre-insert-btn" onClick={() => { setCurrentTime(0); timeRef.current = 0; setIsPlaying(false); }}>
            <SkipBack size={13}/>
          </button>
          <button className="theatre-insert-btn" onClick={togglePlay}>
            {isPlaying ? <Pause size={13}/> : <Play size={13}/>}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          {selectedId && (
            <button className="theatre-insert-btn" onClick={() => writeKeyframe(selectedId, {})} title="Record keyframe at current time">
              <Diamond size={13}/> Keyframe
            </button>
          )}
          <span className="slides-toolbar-sep" />
          <button
            className="theatre-insert-btn"
            onClick={() => { saveFile(fileId); setIsDirty(false); }}
            title="Save (⌘S)"
          >
            <Save size={13}/> Save
          </button>
          <span className="slides-toolbar-sep" />
          <button
            className="theatre-insert-btn"
            onClick={exportWebM}
            disabled={!!exportStatus}
            title="Export as WebM video (plays in all browsers + VLC)"
          >
            <Download size={13}/> WebM
          </button>
          <button
            className="theatre-insert-btn"
            onClick={exportGIF}
            disabled={!!exportStatus}
            title="Export as animated GIF"
          >
            <Download size={13}/> GIF
          </button>
          {exportStatus && <span style={{ fontSize: 11, color: 'var(--color-dim)', whiteSpace: 'nowrap' }}>{exportStatus}</span>}
        </div>
      </div>

      {/* Body */}
      <div className="theatre-editor-body">
        {/* Object list */}
        <div className="theatre-object-panel">
          <div className="theatre-panel-header">Objects</div>
          {spec.objects.length === 0 && <div className="theatre-panel-empty">Add a shape above</div>}
          {(() => {
            const groupedIds = new Set(spec.objects.filter(o => o.type === 'group').flatMap(g => g.childIds ?? []));
            return spec.objects.map(obj => {
              const isGrouped = groupedIds.has(obj.id);
              const isGroup   = obj.type === 'group';
              return (
                <div key={obj.id}>
                  <div
                    className={`theatre-object-row${selectedIds.includes(obj.id) ? ' selected' : ''}${isGrouped ? ' grouped-child' : ''}`}
                    style={isGrouped ? { paddingLeft: 24 } : undefined}
                    onClick={e => {
                      if (e.shiftKey) setSelectedIds(prev => prev.includes(obj.id) ? prev.filter(i => i !== obj.id) : [...prev, obj.id]);
                      else setSelectedIds([obj.id]);
                    }}
                  >
                    <span className="theatre-obj-icon">
                      {isGroup                && <span style={{ fontSize: 9 }}>▶</span>}
                      {obj.type === 'rect'   && <Square    size={11}/>}
                      {obj.type === 'circle' && <Circle    size={11}/>}
                      {obj.type === 'text'   && <Type      size={11}/>}
                      {obj.type === 'image'  && <ImageIcon size={11}/>}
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
                    {obj.type === 'image' && (
                      <span className="theatre-obj-label" style={{ fontSize: 9, opacity: 0.5 }} title={obj.src}>
                        {obj.src ? obj.src.split('/').pop().slice(0, 16) : 'no src'}
                      </span>
                    )}
                    {!isGroup && <span className="theatre-kf-count">{obj.keyframes?.length ?? 0}kf</span>}
                    <button className="theatre-delete-btn" onClick={e => { e.stopPropagation(); deleteObject(obj.id); }}>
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
            />
          </div>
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
          <div className="theatre-panel-header">Properties {selState ? `@ ${currentTime.toFixed(2)}s` : ''}</div>
          {!selState && <div className="theatre-panel-empty">Select an object</div>}
          {selState && (
            <div key={`${selectedId}-${propsKey}`} className="theatre-props-body">
              <PropInput label="X"  value={selState.x ?? 0}   onChange={v => setProp('x', v)} />
              <PropInput label="Y"  value={selState.y ?? 0}   onChange={v => setProp('y', v)} />
              <PropInput label="W"  value={selState.width ?? 100}  onChange={v => setProp('width', v)}  min={1} />
              <PropInput label="H"  value={selState.height ?? 60}  onChange={v => setProp('height', v)} min={1} />
              <PropInput label="°"  value={selState.rotation ?? 0} onChange={v => setProp('rotation', v)} min={-360} max={360} />
              <PropInput label="α"  value={selState.opacity ?? 1}  onChange={v => setProp('opacity', v)} min={0} max={1} step={0.01} />
              {selectedObj?.type === 'text' && (
                <PropInput label="px" value={selState.fontSize ?? 40} onChange={v => setProp('fontSize', v)} min={8} max={400} />
              )}
              {selectedObj?.type !== 'image' && (
                <label className="theatre-prop-row">
                  <span className="theatre-prop-label">Fill</span>
                  <input
                    type="color"
                    className="theatre-color-input"
                    value={selState.fill?.startsWith('#') ? selState.fill : '#2563eb'}
                    onChange={e => setProp('fill', e.target.value)}
                  />
                </label>
              )}
              {selectedObj?.type === 'image' && (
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
          )}
          {selState && selectedObj && (
            <>
              <div className="theatre-panel-header" style={{ marginTop: 8 }}>Label</div>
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
          <div className="theatre-panel-header" style={{ marginTop: 8 }}>Canvas</div>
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
              <input className="theatre-prop-input" type="number" value={spec.width ?? 960}
                onChange={e => commitDoc({ ...specRef.current, width: Math.max(1, Number(e.target.value)) })} />
            </label>
            <label className="theatre-prop-row">
              <span className="theatre-prop-label">H</span>
              <input className="theatre-prop-input" type="number" value={spec.height ?? 540}
                onChange={e => commitDoc({ ...specRef.current, height: Math.max(1, Number(e.target.value)) })} />
            </label>
          </div>
          {selState && (
            <div className="theatre-props-hint">
              Drag to move · drag corners to resize.<br/>
              Each change auto-records a keyframe.<br/>
              ⌘G group · ⌘⇧G ungroup · ⇧click multi-select.
            </div>
          )}
        </div>
      </div>

      {/* ── Image Picker Modal ──────────────────────────────────────────── */}
      {showImagePicker && (() => {
        const imageFiles = projectFiles.filter(f => IMAGE_EXTS.has(f.type));
        const assetItems = projectAssets ?? [];
        const hasAny = imageFiles.length > 0 || assetItems.length > 0;
        return (
          <div
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            onClick={() => setShowImagePicker(false)}
          >
            <div
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 8, width: 480, maxHeight: '70vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
              onClick={e => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderBottom: '1px solid var(--color-border)' }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>Pick an image</span>
                <button className="sidebar-icon-btn" onClick={() => setShowImagePicker(false)}><X size={14}/></button>
              </div>
              <div style={{ overflowY: 'auto', padding: 12, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {!hasAny && (
                  <p style={{ color: 'var(--color-dim)', fontSize: 12, padding: '8px 4px' }}>
                    No image files in this project yet.<br/>
                    Upload images via the file tree (+ → Image Asset) or add <code>.png/.jpg</code> files.
                  </p>
                )}
                {imageFiles.map(f => {
                  const url = `/api/projects/${projectId}/files/${encodeURIComponent(f.name)}/raw`;
                  return (
                    <button
                      key={f.name}
                      onClick={() => pickImage(url)}
                      style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 6, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, width: 100 }}
                      title={f.name}
                    >
                      <img
                        src={url}
                        alt={f.name}
                        style={{ width: 80, height: 60, objectFit: 'cover', borderRadius: 4, background: '#1e293b' }}
                        loading="lazy"
                      />
                      <span style={{ fontSize: 10, color: 'var(--color-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 88 }}>
                        {f.name}
                      </span>
                    </button>
                  );
                })}
                {assetItems.map(asset => (
                  <button
                    key={asset.name}
                    onClick={() => pickImage(asset.url)}
                    style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 6, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, width: 100 }}
                    title={asset.displayName || asset.name}
                  >
                    <img
                      src={asset.url}
                      alt={asset.displayName || asset.name}
                      style={{ width: 80, height: 60, objectFit: 'cover', borderRadius: 4, background: '#1e293b' }}
                      loading="lazy"
                    />
                    <span style={{ fontSize: 10, color: 'var(--color-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 88 }}>
                      {asset.displayName || asset.name}
                    </span>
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
