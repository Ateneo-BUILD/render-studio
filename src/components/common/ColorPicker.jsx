/**
 * ColorPicker — non-designer-friendly color selection.
 *
 * Trigger: a wide color swatch (no hex code).
 * Popover:
 *  1. Curated 30-color palette (organized by hue family)
 *  2. Brand colors strip (if project has brand set)
 *  3. Recently used strip
 *  4. "Custom…" toggle at bottom → native picker + hex input
 */

import { useRef, useState, useEffect } from 'react';
import useStore from '../../store/index.js';

// 6 columns × 5 rows = 30 curated colors
// Organized light → dark within each column family
const PALETTE = [
  ['#ffffff', '#fecdd3', '#fed7aa', '#bbf7d0', '#bfdbfe', '#e9d5ff'],
  ['#f1f5f9', '#f87171', '#fb923c', '#4ade80', '#60a5fa', '#c084fc'],
  ['#94a3b8', '#ef4444', '#f97316', '#22c55e', '#3b82f6', '#a855f7'],
  ['#475569', '#dc2626', '#d97706', '#16a34a', '#2563eb', '#9333ea'],
  ['#0f172a', '#991b1b', '#92400e', '#14532d', '#1e40af', '#6d28d9'],
];

const BRAND_KEYS = ['primary', 'secondary', 'accent', 'surface', 'border', 'background', 'text'];

export default function ColorPicker({ value, onChange, label }) {
  const projects        = useStore(s => s.projects);
  const activeProjectId = useStore(s => s.activeProjectId);
  const recentColors    = useStore(s => s.recentColors);
  const addRecentColor  = useStore(s => s.addRecentColor);

  const brand = projects.find(p => p.id === activeProjectId)?.brand ?? null;

  const [open, setOpen]         = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
        setShowCustom(false);
      }
    };
    document.addEventListener('pointerdown', handler);
    return () => document.removeEventListener('pointerdown', handler);
  }, [open]);

  const commit = (hex) => {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    addRecentColor(hex);
    onChange(hex);
    setOpen(false);
    setShowCustom(false);
  };

  const brandSwatches = brand
    ? BRAND_KEYS.map(k => brand[k]).filter(c => /^#[0-9a-fA-F]{6}$/.test(c || ''))
    : [];

  return (
    <div className="cp-root" ref={rootRef}>
      {label && <label className="cp-label">{label}</label>}

      {/* Trigger — just the color, no hex code */}
      <button
        type="button"
        className="cp-trigger"
        onClick={() => setOpen(v => !v)}
        aria-label={`Color: ${value}`}
      >
        <span className="cp-trigger-swatch" style={{ background: value || '#000' }} />
        <span className="cp-trigger-chevron">▾</span>
      </button>

      {open && (
        <div className="cp-popover">

          {/* Curated palette */}
          <div className="cp-palette">
            {PALETTE.map((row, ri) => (
              <div key={ri} className="cp-palette-row">
                {row.map(hex => (
                  <button
                    key={hex}
                    type="button"
                    className={`cp-palette-btn${value === hex ? ' selected' : ''}`}
                    style={{ background: hex }}
                    title={hex}
                    onClick={() => commit(hex)}
                  />
                ))}
              </div>
            ))}
          </div>

          {/* Brand colors */}
          {brandSwatches.length > 0 && (
            <div className="cp-section">
              <span className="cp-section-label">Brand</span>
              <div className="cp-swatch-row">
                {brandSwatches.map((hex, i) => (
                  <button
                    key={i}
                    type="button"
                    className={`cp-swatch-btn${value === hex ? ' selected' : ''}`}
                    style={{ background: hex }}
                    title={hex}
                    onClick={() => commit(hex)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Recently used */}
          {recentColors.length > 0 && (
            <div className="cp-section">
              <span className="cp-section-label">Recent</span>
              <div className="cp-swatch-row">
                {recentColors.map((hex, i) => (
                  <button
                    key={i}
                    type="button"
                    className={`cp-swatch-btn${value === hex ? ' selected' : ''}`}
                    style={{ background: hex }}
                    title={hex}
                    onClick={() => commit(hex)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Custom (collapsed by default) */}
          <div className="cp-custom-toggle-row">
            <button
              type="button"
              className="cp-custom-toggle"
              onClick={() => setShowCustom(v => !v)}
            >
              {showCustom ? '▾ Custom color' : '▸ Custom color'}
            </button>
          </div>

          {showCustom && (
            <div className="cp-custom-body">
              <input
                type="color"
                className="cp-native"
                value={value || '#000000'}
                onChange={e => onChange(e.target.value)}
                onBlur={e => { addRecentColor(e.target.value); setOpen(false); setShowCustom(false); }}
              />
              <input
                type="text"
                className="cp-hex-input"
                value={value || ''}
                placeholder="#rrggbb"
                onChange={e => {
                  const v = e.target.value;
                  if (/^#[0-9a-fA-F]{0,6}$/.test(v)) onChange(v);
                }}
                onKeyDown={e => { if (e.key === 'Enter') commit(value); }}
              />
            </div>
          )}

        </div>
      )}
    </div>
  );
}
