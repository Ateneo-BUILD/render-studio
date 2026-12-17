/**
 * SlideSidebar — thumbnail strip for slide management.
 *
 * Features: click to switch, add, duplicate, delete, drag to reorder.
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import { Plus, Copy, Trash2 } from '../../icons.jsx';

const THUMB_W = 160;
const THUMB_H = 90;

function SlideThumbnail({ slide, index, isActive, onClick, onDuplicate, onDelete, canDelete }) {
  const canvasRef = useRef(null);

  // Render a simple thumbnail from fabricJSON
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const ctx = el.getContext('2d');
    ctx.clearRect(0, 0, THUMB_W, THUMB_H);

    // Background
    ctx.fillStyle = slide.background || '#ffffff';
    ctx.fillRect(0, 0, THUMB_W, THUMB_H);

    // Draw simple representations of objects
    const objects = slide.fabricJSON?.objects || [];
    const sx = THUMB_W / 1920;
    const sy = THUMB_H / 1080;
    for (const obj of objects) {
      ctx.save();
      const x = (obj.left || 0) * sx;
      const y = (obj.top || 0) * sy;
      const w = ((obj.width || 100) * (obj.scaleX || 1)) * sx;
      const h = ((obj.height || 100) * (obj.scaleY || 1)) * sy;
      ctx.globalAlpha = obj.opacity ?? 1;

      if (obj.type === 'Textbox' || obj.type === 'textbox') {
        ctx.fillStyle = obj.fill || '#e2e8f0';
        ctx.font = `${Math.max(4, (obj.fontSize || 40) * sy)}px sans-serif`;
        ctx.fillText(obj.text?.slice(0, 20) || '', x, y + h * 0.7);
      } else if (obj.type === 'Rect' || obj.type === 'rect') {
        ctx.fillStyle = obj.fill || '#2563eb';
        ctx.fillRect(x, y, w, h);
      } else if (obj.type === 'Circle' || obj.type === 'circle') {
        ctx.fillStyle = obj.fill || '#06b6d4';
        ctx.beginPath();
        ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (obj.type === 'Triangle' || obj.type === 'triangle') {
        ctx.fillStyle = obj.fill || '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(x + w / 2, y);
        ctx.lineTo(x + w, y + h);
        ctx.lineTo(x, y + h);
        ctx.closePath();
        ctx.fill();
      } else {
        // Generic object placeholder
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.fillRect(x, y, w, h);
      }
      ctx.restore();
    }
  }, [slide]);

  return (
    <div
      className={`slide-thumb${isActive ? ' active' : ''}`}
      onClick={onClick}
      draggable
      data-index={index}
    >
      <canvas ref={canvasRef} width={THUMB_W} height={THUMB_H} className="slide-thumb-canvas" />
      <span className="slide-thumb-number">{index + 1}</span>
      <div className="slide-thumb-actions">
        <button
          className="slide-thumb-btn"
          title="Duplicate"
          onClick={(e) => { e.stopPropagation(); onDuplicate(index); }}
        >
          <Copy size={10} />
        </button>
        {canDelete && (
          <button
            className="slide-thumb-btn danger"
            title="Delete"
            onClick={(e) => { e.stopPropagation(); onDelete(index); }}
          >
            <Trash2 size={10} />
          </button>
        )}
      </div>
    </div>
  );
}

export default function SlideSidebar({ slides, activeIdx, onSwitch, onAdd, onDuplicate, onDelete, onReorder }) {
  const [dragIdx, setDragIdx] = useState(null);
  const [dropIdx, setDropIdx] = useState(null);

  const handleDragStart = useCallback((e) => {
    const idx = parseInt(e.currentTarget.dataset.index, 10);
    setDragIdx(idx);
    e.dataTransfer.effectAllowed = 'move';
  }, []);

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    const thumbEl = e.target.closest('.slide-thumb');
    if (thumbEl) {
      setDropIdx(parseInt(thumbEl.dataset.index, 10));
    }
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    if (dragIdx !== null && dropIdx !== null && dragIdx !== dropIdx) {
      onReorder(dragIdx, dropIdx);
    }
    setDragIdx(null);
    setDropIdx(null);
  }, [dragIdx, dropIdx, onReorder]);

  const handleDragEnd = useCallback(() => {
    setDragIdx(null);
    setDropIdx(null);
  }, []);

  return (
    <div className="slides-sidebar">
      <div className="slides-sidebar-header">
        <span className="slides-sidebar-title">Slides</span>
        <span className="slides-sidebar-count">{slides.length}</span>
      </div>
      <div
        className="slides-sidebar-scroll"
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        {slides.map((slide, i) => (
          <div
            key={slide.id}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            className={dropIdx === i && dragIdx !== i ? 'slide-drop-target' : ''}
          >
            <SlideThumbnail
              slide={slide}
              index={i}
              isActive={i === activeIdx}
              onClick={() => onSwitch(i)}
              onDuplicate={onDuplicate}
              onDelete={onDelete}
              canDelete={slides.length > 1}
            />
          </div>
        ))}
      </div>
      <button className="slides-add-btn" onClick={onAdd} title="Add slide">
        <Plus size={14} /> Add Slide
      </button>
    </div>
  );
}
