/**
 * SlidePresenter — fullscreen presentation mode.
 *
 * Renders slides read-only using Fabric.js StaticCanvas.
 * Arrow keys / Space navigate, Escape exits.
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';

const SLIDE_W = 1920;
const SLIDE_H = 1080;

export default function SlidePresenter({ slides, startIdx, onExit }) {
  const [idx, setIdx] = useState(startIdx || 0);
  const canvasElRef = useRef(null);
  const containerRef = useRef(null);

  // Render the current slide onto the canvas
  const renderSlide = useCallback(async (slideIdx) => {
    const el = canvasElRef.current;
    if (!el) return;

    const slide = slides[slideIdx];
    if (!slide) return;

    // Import fabric dynamically
    const fabric = await import('fabric');
    const c = new fabric.StaticCanvas(el, {
      width: SLIDE_W,
      height: SLIDE_H,
    });

    // Set background
    c.backgroundColor = slide.background || '#ffffff';

    if (slide.fabricJSON?.objects?.length > 0) {
      await c.loadFromJSON(slide.fabricJSON);
      c.backgroundColor = slide.background || '#ffffff';
    }
    c.renderAll();

    // Scale canvas element to fit screen via CSS
    const sw = window.innerWidth;
    const sh = window.innerHeight;
    const scale = Math.min(sw / SLIDE_W, sh / SLIDE_H);
    el.style.width = `${SLIDE_W * scale}px`;
    el.style.height = `${SLIDE_H * scale}px`;

    return () => c.dispose();
  }, [slides]);

  useEffect(() => {
    let cleanup;
    renderSlide(idx).then(fn => { cleanup = fn; });
    return () => { if (cleanup) cleanup(); };
  }, [idx, renderSlide]);

  // Request fullscreen on mount
  useEffect(() => {
    const el = containerRef.current;
    if (el?.requestFullscreen) {
      el.requestFullscreen().catch(() => { /* fallback: just render in portal */ });
    }
    const onFsChange = () => {
      if (!document.fullscreenElement) onExit();
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [onExit]);

  // Keyboard navigation
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) document.exitFullscreen();
        onExit();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') {
        e.preventDefault();
        setIdx(i => Math.min(i + 1, slides.length - 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        setIdx(i => Math.max(i - 1, 0));
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [slides.length, onExit]);

  return createPortal(
    <div ref={containerRef} className="slide-presenter" onClick={(e) => {
      // Click left half = prev, right half = next
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      if (x < rect.width / 2) setIdx(i => Math.max(i - 1, 0));
      else setIdx(i => Math.min(i + 1, slides.length - 1));
    }}>
      <canvas ref={canvasElRef} width={SLIDE_W} height={SLIDE_H} />
      <div className="slide-presenter-counter">{idx + 1} / {slides.length}</div>
      <div className="slide-presenter-exit" onClick={(e) => { e.stopPropagation(); onExit(); }}>
        ESC to exit
      </div>
    </div>,
    document.body,
  );
}
