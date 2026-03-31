/**
 * SlidePresenter — fullscreen presentation mode with entrance animations.
 *
 * Click/Space/ArrowRight → advance (reveal next animated object, or next slide)
 * Click left half/ArrowLeft → previous slide (shows all objects, skips animations)
 * Escape → exit
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';

const SLIDE_W = 1920;
const SLIDE_H = 1080;

// ── Animation helpers ─────────────────────────────────────────────────────────

function applyInitialState(obj) {
  const type = obj.enterAnimation?.type;
  if (!type || type === 'none') return false;

  obj._origProps = {
    left: obj.left,
    top: obj.top,
    opacity: obj.opacity ?? 1,
    scaleX: obj.scaleX,
    scaleY: obj.scaleY,
  };

  switch (type) {
    case 'fadeIn':
      obj.set({ opacity: 0 });
      break;
    case 'slideLeft':
      obj.set({ left: obj._origProps.left - 300, opacity: 0 });
      break;
    case 'slideRight':
      obj.set({ left: obj._origProps.left + 300, opacity: 0 });
      break;
    case 'slideUp':
      obj.set({ top: obj._origProps.top + 200, opacity: 0 });
      break;
    case 'scaleIn':
      obj.set({ scaleX: 0.01, scaleY: 0.01, opacity: 0 });
      break;
    case 'zoomIn':
      obj.set({
        scaleX: obj._origProps.scaleX * 0.3,
        scaleY: obj._origProps.scaleY * 0.3,
        opacity: 0,
      });
      break;
    default:
      return false;
  }
  return true;
}

function playObjectAnim(obj, canvas, gsap) {
  return new Promise((resolve) => {
    const orig = obj._origProps;
    const type = obj.enterAnimation?.type;
    gsap.to(obj, {
      ...orig,
      duration: obj.enterAnimation?.duration ?? 0.4,
      ease: type === 'scaleIn' ? 'back.out(1.7)' : 'power2.out',
      onUpdate: () => canvas.requestRenderAll(),
      onComplete: resolve,
    });
  });
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function SlidePresenter({ slides, startIdx, onExit }) {
  const [idx, setIdx] = useState(startIdx || 0);
  const [buildCount, setBuildCount] = useState(0);
  const [buildTotal, setBuildTotal] = useState(0);

  const canvasElRef = useRef(null);
  const containerRef = useRef(null);
  const fabricRef = useRef(null);
  const animatedRef = useRef([]);
  const buildCountRef = useRef(0);
  const animatingRef = useRef(false);
  const skipAnimsRef = useRef(false);

  // ── Setup slide ─────────────────────────────────────────────────────────────
  const setupSlide = useCallback(async (slideIdx) => {
    const el = canvasElRef.current;
    if (!el) return;
    const slide = slides[slideIdx];
    if (!slide) return;

    const [fabricMod, { gsap }] = await Promise.all([
      import('fabric'),
      import('gsap'),
    ]);

    // Kill any running tweens and dispose old canvas
    gsap.globalTimeline.clear();
    if (fabricRef.current) {
      fabricRef.current.dispose();
      fabricRef.current = null;
    }

    const c = new fabricMod.StaticCanvas(el, { width: SLIDE_W, height: SLIDE_H });
    fabricRef.current = c;
    c.backgroundColor = slide.background || '#ffffff';

    if (slide.fabricJSON?.objects?.length > 0) {
      await c.loadFromJSON(slide.fabricJSON);
      c.backgroundColor = slide.background || '#ffffff';
      // Restore custom properties
      const objects = c.getObjects();
      slide.fabricJSON.objects?.forEach((jo, i) => {
        if (objects[i]) {
          if (jo.richObjectId) objects[i].richObjectId = jo.richObjectId;
          if (jo.enterAnimation) objects[i].enterAnimation = jo.enterAnimation;
        }
      });
    }

    // Scale canvas element to fit screen
    const scale = Math.min(window.innerWidth / SLIDE_W, window.innerHeight / SLIDE_H);
    el.style.width = `${SLIDE_W * scale}px`;
    el.style.height = `${SLIDE_H * scale}px`;

    const skip = skipAnimsRef.current;
    skipAnimsRef.current = false;

    if (!skip) {
      const objects = c.getObjects();
      const animated = objects.filter(o => {
        const t = o.enterAnimation?.type;
        return t && t !== 'none';
      });
      for (const obj of animated) applyInitialState(obj);
      animatedRef.current = animated;
      buildCountRef.current = 0;
      setBuildCount(0);
      setBuildTotal(animated.length);
    } else {
      animatedRef.current = [];
      buildCountRef.current = 0;
      setBuildCount(0);
      setBuildTotal(0);
    }

    c.renderAll();
  }, [slides]);

  useEffect(() => {
    animatingRef.current = false;
    setupSlide(idx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]); // setupSlide intentionally omitted to avoid double-run on slides reference change

  // Re-setup if slides reference changes (e.g. when navigating away and back)
  const slidesRef = useRef(slides);
  useEffect(() => {
    if (slides !== slidesRef.current) {
      slidesRef.current = slides;
      setupSlide(idx);
    }
  }, [slides, idx, setupSlide]);

  // ── Fullscreen ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const el = containerRef.current;
    if (el?.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
    const onFsChange = () => {
      if (!document.fullscreenElement) onExit();
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      if (fabricRef.current) { fabricRef.current.dispose(); fabricRef.current = null; }
    };
  }, [onExit]);

  // ── Navigation ──────────────────────────────────────────────────────────────
  const goNext = useCallback(async () => {
    if (animatingRef.current) return;

    const animated = animatedRef.current;
    const step = buildCountRef.current;

    if (step < animated.length) {
      animatingRef.current = true;
      const obj = animated[step];
      const canvas = fabricRef.current;
      if (!canvas) { animatingRef.current = false; return; }
      const { gsap } = await import('gsap');
      await playObjectAnim(obj, canvas, gsap);
      buildCountRef.current++;
      setBuildCount(buildCountRef.current);
      animatingRef.current = false;
    } else {
      skipAnimsRef.current = false;
      setIdx(i => Math.min(i + 1, slides.length - 1));
    }
  }, [slides.length]);

  const goPrev = useCallback(() => {
    if (animatingRef.current) return;
    skipAnimsRef.current = true;
    setIdx(i => Math.max(i - 1, 0));
  }, []);

  // ── Keyboard ────────────────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) document.exitFullscreen();
        onExit();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        goPrev();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [goNext, goPrev, onExit]);

  const hasPendingBuilds = buildCount < buildTotal;
  const showBeginHint = buildCount === 0 && buildTotal > 0;

  return createPortal(
    <div
      ref={containerRef}
      className="slide-presenter"
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = e.clientX - rect.left;
        if (x < rect.width / 2) goPrev();
        else goNext();
      }}
    >
      <canvas ref={canvasElRef} width={SLIDE_W} height={SLIDE_H} />

      {showBeginHint && (
        <div className="slide-presenter-begin-hint">
          <span>Click anywhere to begin</span>
          <span className="slide-presenter-begin-arrow">→</span>
        </div>
      )}

      {buildTotal > 0 && (
        <div className="slide-presenter-builds">
          {Array.from({ length: buildTotal }).map((_, i) => (
            <span key={i} className={`build-dot${i < buildCount ? ' done' : ''}`} />
          ))}
        </div>
      )}

      <div className="slide-presenter-counter">
        {hasPendingBuilds ? '▶ click to reveal' : `${idx + 1} / ${slides.length}`}
      </div>
      <div
        className="slide-presenter-exit"
        onClick={(e) => { e.stopPropagation(); onExit(); }}
      >
        ESC to exit
      </div>
    </div>,
    document.body,
  );
}
