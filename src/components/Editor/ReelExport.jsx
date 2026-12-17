/**
 * ReelExport — "Information is Beautiful" style animated racing bar chart.
 *
 * Renders to an HTML5 Canvas (not SVG) so MediaRecorder can capture a video
 * stream. Smooth interpolation between keyframes at 60fps gives the signature
 * IiB fluid look instead of the standard D3 frame-jump style.
 *
 * Formats: 9:16 Vertical (FB/IG Reels, TikTok), 1:1 Square, 16:9 Landscape
 * Export:  WebM via MediaRecorder (accepted by FB Reels, Instagram, YouTube)
 */

import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import * as d3 from 'd3';
import { X, Play, Pause, RotateCcw, Video, Download, Check } from '../../icons.jsx';

// ── Colour helpers ────────────────────────────────────────────────────────────

const BASE_PALETTE = [
  '#4cc9f0','#f72585','#7209b7','#3a0ca3','#4361ee',
  '#4895ef','#56cfe1','#80ffdb','#ffd60a','#ff9f1c',
  '#e76f51','#2a9d8f','#e9c46a','#f4a261','#264653',
];

function buildColorMap(frames) {
  const labels = [...new Set(frames.flatMap(f => (f.data || []).map(d => d.label)))];
  const map = {};
  labels.forEach((l, i) => {
    // Check if any frame has an explicit color for this label
    const explicit = frames.flatMap(f => f.data || []).find(d => d.label === l && d.color)?.color;
    map[l] = explicit || BASE_PALETTE[i % BASE_PALETTE.length];
  });
  return map;
}

function formatVal(v, unit) {
  if (v == null) return '';
  const abs = Math.abs(v);
  const s = abs >= 1e12 ? `${(v/1e12).toFixed(1)}T`
          : abs >= 1e9  ? `${(v/1e9).toFixed(1)}B`
          : abs >= 1e6  ? `${(v/1e6).toFixed(1)}M`
          : abs >= 1e3  ? `${(v/1e3).toFixed(1)}K`
          : Number.isInteger(v) ? String(v)
          : v.toFixed(1);
  return unit ? `${s} ${unit}` : s;
}

function hexToRgba(hex, a = 1) {
  const r = parseInt(hex.slice(1,3),16);
  const g = parseInt(hex.slice(3,5),16);
  const b = parseInt(hex.slice(5,7),16);
  return `rgba(${r},${g},${b},${a})`;
}

// Draw a rounded rectangle path
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// Ease in-out cubic
function easeInOutCubic(t) {
  return t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t+2, 3)/2;
}

// ── Canvas renderer ───────────────────────────────────────────────────────────

const FORMATS = {
  '9:16':  { label: 'Vertical Reel (9:16)', w: 1080, h: 1920 },
  '1:1':   { label: 'Square Post (1:1)',    w: 1080, h: 1080 },
  '16:9':  { label: 'Landscape (16:9)',     w: 1920, h: 1080 },
};

function drawReelFrame(ctx, W, H, interpolated, yearLabel, spec, colorMap, format) {
  const topN  = spec.topN || 8;
  const title = spec.title || '';
  const unit  = spec.unit  || '';

  // Sort by interpolated value
  const sorted = [...interpolated]
    .sort((a, b) => b.value - a.value)
    .slice(0, topN);

  const maxVal = sorted[0]?.value || 1;

  // ── Background ────────────────────────────────────────────────────────────
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#080c14');
  bgGrad.addColorStop(1, '#0d1117');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.03)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    const x = W * i / 5;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }

  // ── Layout ────────────────────────────────────────────────────────────────
  const isVertical = format === '9:16';
  const pad = {
    top:    isVertical ? 160 : 80,
    bottom: isVertical ? 260 : 140,
    left:   isVertical ?  80 : 60,
    right:  isVertical ?  60 : 40,
  };
  const labelW  = isVertical ? 220 : 160;
  const valueW  = isVertical ? 120 : 100;
  const rankW   = isVertical ?  60 : 40;

  const barAreaH = H - pad.top - pad.bottom;
  const rowH     = barAreaH / topN;
  const barH     = rowH * 0.58;
  const maxBarW  = W - pad.left - pad.right - labelW - valueW - rankW;

  // ── Title ─────────────────────────────────────────────────────────────────
  const titleSize = isVertical ? 44 : 28;
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${titleSize}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(title, pad.left, isVertical ? 100 : 54);

  // Subtitle / source
  if (spec.subtitle) {
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = `400 ${isVertical ? 24 : 15}px system-ui`;
    ctx.fillText(spec.subtitle, pad.left, isVertical ? 146 : 76);
  }

  // ── Bars ──────────────────────────────────────────────────────────────────
  sorted.forEach((item, rank) => {
    const barY    = pad.top + rank * rowH + (rowH - barH) / 2;
    const barW    = Math.max(4, (item.value / maxVal) * maxBarW);
    const barX    = pad.left + rankW + labelW;
    const color   = colorMap[item.label] || BASE_PALETTE[rank % BASE_PALETTE.length];
    const fontSize = Math.min(barH * 0.46, isVertical ? 32 : 20);

    // Bar shadow
    ctx.shadowColor = hexToRgba(color, 0.35);
    ctx.shadowBlur  = 12;

    // Bar gradient (left=solid, right=faded)
    const barGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    barGrad.addColorStop(0, color);
    barGrad.addColorStop(1, hexToRgba(color, 0.55));
    ctx.fillStyle = barGrad;
    roundRect(ctx, barX, barY, barW, barH, 4);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Thin highlight line on top of bar
    ctx.fillStyle = hexToRgba('#ffffff', 0.15);
    ctx.fillRect(barX + 4, barY + 1, Math.max(0, barW - 8), 2);

    // Rank number
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.font = `700 ${Math.min(barH * 0.65, isVertical ? 44 : 28)}px system-ui`;
    ctx.textAlign = 'right';
    ctx.fillText(`${rank + 1}`, pad.left + rankW - 8, barY + barH * 0.72);

    // Label (left of bar)
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 ${fontSize}px system-ui`;
    ctx.textAlign = 'right';
    const labelX = barX - 10;
    // Truncate label if too long
    let lbl = item.label;
    while (ctx.measureText(lbl).width > labelW - 14 && lbl.length > 4) lbl = lbl.slice(0, -1);
    if (lbl !== item.label) lbl += '…';
    ctx.fillText(lbl, labelX, barY + barH * 0.68);

    // Value label (right of bar)
    ctx.fillStyle = hexToRgba(color, 0.95);
    ctx.font = `700 ${Math.min(fontSize * 0.9, isVertical ? 28 : 18)}px system-ui`;
    ctx.textAlign = 'left';
    ctx.fillText(formatVal(item.value, unit), barX + barW + 10, barY + barH * 0.68);
  });

  // ── Year / date counter ───────────────────────────────────────────────────
  const yearFontSize = isVertical ? 160 : 90;
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.font = `900 ${yearFontSize}px system-ui`;
  ctx.textAlign = 'right';
  ctx.fillText(String(yearLabel), W - pad.right, H - (isVertical ? 80 : 50));

  // Branding line
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.font = `400 ${isVertical ? 22 : 13}px system-ui`;
  ctx.textAlign = 'right';
  ctx.fillText('Render Studio', W - pad.right, H - (isVertical ? 36 : 22));
}

// ── Animation engine ──────────────────────────────────────────────────────────

function useAnimationEngine(frames, secsPerFrame, topN, canvasRef, colorMap, format, spec) {
  const rafRef   = useRef(null);
  const stateRef = useRef({ startTime: null, playing: false, elapsed: 0 });
  const [progress, setProgress] = useState(0);   // 0..1 across full animation
  const [playing,  setPlayingState] = useState(false);

  const totalDuration = (frames.length - 1) * secsPerFrame * 1000; // ms

  const draw = useCallback((elapsed) => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const { w, h } = FORMATS[format] || FORMATS['9:16'];

    const t = Math.min(elapsed / totalDuration, 1);            // 0..1
    const rawIdx = t * (frames.length - 1);                    // e.g. 1.45
    const kfA  = Math.min(Math.floor(rawIdx), frames.length - 2);
    const kfB  = kfA + 1;
    const kfT  = easeInOutCubic(rawIdx - kfA);                 // 0..1 within segment

    const dataA = frames[kfA]?.data || [];
    const dataB = frames[kfB]?.data || [];

    // Build value map for B (for lookup)
    const bMap = Object.fromEntries(dataB.map(d => [d.label, d.value]));
    const aMap = Object.fromEntries(dataA.map(d => [d.label, d.value]));

    // All labels in both frames
    const labels = [...new Set([...dataA.map(d=>d.label), ...dataB.map(d=>d.label)])];
    const interpolated = labels.map(label => ({
      label,
      value: (aMap[label] ?? 0) * (1 - kfT) + (bMap[label] ?? 0) * kfT,
    }));

    // Interpolate year label
    const yearA = frames[kfA]?.year ?? frames[kfA]?.date ?? kfA;
    const yearB = frames[kfB]?.year ?? frames[kfB]?.date ?? kfB;
    let yearLabel;
    if (typeof yearA === 'number' && typeof yearB === 'number') {
      yearLabel = Math.round(yearA * (1 - kfT) + yearB * kfT);
    } else {
      yearLabel = kfT < 0.5 ? yearA : yearB;
    }

    drawReelFrame(ctx, w, h, interpolated, yearLabel, spec, colorMap, format);
    setProgress(t);
  }, [frames, totalDuration, colorMap, format, spec, canvasRef]);

  const tick = useCallback(() => {
    const s = stateRef.current;
    if (!s.playing) return;
    const now = performance.now();
    if (s.startTime === null) s.startTime = now;
    s.elapsed = s.elapsed + (now - (s.lastTick ?? now));
    s.lastTick = now;

    draw(s.elapsed);

    if (s.elapsed >= totalDuration) {
      s.playing = false;
      s.elapsed = totalDuration;
      setPlayingState(false);
      setProgress(1);
      return;
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [draw, totalDuration]);

  const play = useCallback(() => {
    const s = stateRef.current;
    if (s.elapsed >= totalDuration) s.elapsed = 0;
    s.playing  = true;
    s.lastTick = performance.now();
    setPlayingState(true);
    rafRef.current = requestAnimationFrame(tick);
  }, [tick, totalDuration]);

  const pause = useCallback(() => {
    stateRef.current.playing = false;
    setPlayingState(false);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  const rewind = useCallback(() => {
    pause();
    stateRef.current.elapsed = 0;
    draw(0);
    setProgress(0);
  }, [pause, draw]);

  // Draw initial frame on mount / spec change
  useEffect(() => {
    stateRef.current.elapsed = 0;
    stateRef.current.playing = false;
    setPlayingState(false);
    setProgress(0);
    draw(0);
  }, [draw]);

  useEffect(() => () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); }, []);

  return { playing, progress, play, pause, rewind, totalDuration };
}

// ── Recording ─────────────────────────────────────────────────────────────────

function useRecorder(canvasRef) {
  const recRef   = useRef(null);
  const chunksRef = useRef([]);
  const [status, setStatus] = useState('idle'); // idle | recording | done
  const [blobUrl, setBlobUrl] = useState(null);

  const startRecording = useCallback(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    chunksRef.current = [];
    setBlobUrl(null);

    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';

    const stream   = cv.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 });

    recorder.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mimeType });
      setBlobUrl(URL.createObjectURL(blob));
      setStatus('done');
    };

    recorder.start(100); // collect data every 100ms
    recRef.current = recorder;
    setStatus('recording');
  }, [canvasRef]);

  const stopRecording = useCallback(() => {
    recRef.current?.stop();
  }, []);

  return { status, blobUrl, startRecording, stopRecording };
}

// ── Modal component ───────────────────────────────────────────────────────────

export default function ReelExport({ spec, onClose }) {
  const frames = spec.frames || [];
  if (frames.length < 2) {
    return (
      <div className="reel-modal-backdrop" onClick={onClose}>
        <div className="reel-modal" onClick={e => e.stopPropagation()}>
          <div style={{ color: '#ef4444', padding: 24 }}>
            Reel export requires at least 2 keyframes in your racingbar chart.
          </div>
          <button className="reel-close-btn" onClick={onClose}><X size={16} /></button>
        </div>
      </div>
    );
  }

  const [format,      setFormat]      = useState('9:16');
  const [secsPerFrame, setSecsPerFrame] = useState(4);
  const canvasRef = useRef(null);

  const colorMap = useMemo(() => buildColorMap(frames), [frames]);
  const fmt      = FORMATS[format];

  const { playing, progress, play, pause, rewind, totalDuration } =
    useAnimationEngine(frames, secsPerFrame, spec.topN || 8, canvasRef, colorMap, format, spec);

  const { status: recStatus, blobUrl, startRecording, stopRecording } = useRecorder(canvasRef);

  // When recording: auto-play and auto-stop at end
  const handleRecord = useCallback(() => {
    rewind();
    setTimeout(() => {
      startRecording();
      play();
    }, 100);
  }, [rewind, startRecording, play]);

  // Auto-stop recording when animation reaches end
  useEffect(() => {
    if (recStatus === 'recording' && progress >= 1) {
      stopRecording();
    }
  }, [progress, recStatus, stopRecording]);

  // Scale canvas preview to fit viewport
  const PREVIEW_MAX_H = Math.min(window.innerHeight * 0.72, 640);
  const previewScale  = PREVIEW_MAX_H / fmt.h;
  const previewW      = fmt.w * previewScale;
  const previewH      = fmt.h * previewScale;

  const totalSecs = Math.round(totalDuration / 1000);

  return (
    <div className="reel-modal-backdrop" onClick={onClose}>
      <div className="reel-modal" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="reel-modal-header">
          <span className="reel-modal-title">🎬 Reel Export</span>
          <div className="reel-header-controls">
            <select className="reel-select"
                    value={format}
                    onChange={e => setFormat(e.target.value)}>
              {Object.entries(FORMATS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
            <label className="reel-select-label">
              Speed: {secsPerFrame}s/frame
              <input type="range" min={1} max={10} step={0.5}
                     value={secsPerFrame}
                     onChange={e => setSecsPerFrame(Number(e.target.value))}
                     className="reel-range" />
            </label>
            <span className="reel-duration-hint">{totalSecs}s total</span>
          </div>
          <button className="reel-close-btn" onClick={onClose}><X size={16} /></button>
        </div>

        {/* Canvas preview */}
        <div className="reel-canvas-wrap" style={{ width: previewW, height: previewH }}>
          <canvas
            ref={canvasRef}
            width={fmt.w}
            height={fmt.h}
            style={{
              width:  previewW,
              height: previewH,
              display: 'block',
              borderRadius: 8,
            }}
          />
        </div>

        {/* Progress bar */}
        <div className="reel-progress-track">
          <div className="reel-progress-fill" style={{ width: `${progress * 100}%` }} />
        </div>

        {/* Transport controls */}
        <div className="reel-controls">
          <button className="reel-btn" onClick={rewind} title="Rewind">
            <RotateCcw size={14} />
          </button>
          <button className="reel-btn primary" onClick={playing ? pause : play}
                  title={playing ? 'Pause' : 'Play'}>
            {playing ? <Pause size={16} /> : <Play size={16} />}
          </button>

          <span className="reel-controls-sep" />

          {recStatus === 'idle' && (
            <button className="reel-btn record" onClick={handleRecord}
                    title="Record video (auto-plays full animation)">
              <Video size={14} /> Record
            </button>
          )}
          {recStatus === 'recording' && (
            <button className="reel-btn recording" onClick={stopRecording}>
              ⏹ Stop
            </button>
          )}
          {recStatus === 'done' && blobUrl && (
            <>
              <span style={{ fontSize: 11, color: '#4ade80', fontFamily: 'var(--font-mono)' }}>
                <Check size={11} /> Ready
              </span>
              <a
                className="reel-btn download"
                href={blobUrl}
                download={`${(spec.title||'reel').replace(/\s+/g,'-').toLowerCase()}.webm`}
              >
                <Download size={14} /> Download .webm
              </a>
              <button className="reel-btn" onClick={handleRecord}
                      title="Record again">
                Re-record
              </button>
            </>
          )}

          <span style={{ marginLeft: 'auto', fontSize: 10,
                         color: 'var(--color-dim)', fontFamily: 'var(--font-mono)' }}>
            {fmt.w}×{fmt.h}
            {recStatus === 'recording' && (
              <span style={{ color: '#ef4444', marginLeft: 6 }}>● REC</span>
            )}
          </span>
        </div>

        <div className="reel-hint">
          WebM is accepted by Facebook Reels, Instagram, YouTube Shorts, and TikTok.
          Use <a href="https://handbrake.fr" target="_blank" rel="noreferrer">HandBrake</a> to
          convert to MP4 if needed.
        </div>
      </div>
    </div>
  );
}
