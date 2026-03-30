/**
 * ColorPicker — enhanced color input with:
 *  - Native color swatch + hex text field
 *  - Brand palette row (from active project)
 *  - Recently-used row (persisted in store, max 12)
 *
 * Usage:
 *   <ColorPicker value="#38bdf8" onChange={hex => ...} />
 */

import { useRef, useState, useEffect } from 'react';
import useStore from '../../store/index.js';

// Brand token keys in display order
const BRAND_KEYS = ['primary', 'secondary', 'accent', 'surface', 'border', 'background', 'text'];

export default function ColorPicker({ value, onChange, label }) {
  const projects        = useStore(s => s.projects);
  const activeProjectId = useStore(s => s.activeProjectId);
  const recentColors    = useStore(s => s.recentColors);
  const addRecentColor  = useStore(s => s.addRecentColor);

  const brand = projects.find(p => p.id === activeProjectId)?.brand ?? null;

  const [open, setOpen] = useState(false);
  const popRef  = useRef(null);
  const rootRef = useRef(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', handler);
    return () => document.removeEventListener('pointerdown', handler);
  }, [open]);

  const commit = (hex) => {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    addRecentColor(hex);
    onChange(hex);
    setOpen(false);
  };

  const brandSwatches = brand
    ? BRAND_KEYS.map(k => brand[k]).filter(Boolean)
    : [];

  return (
    <div className="cp-root" ref={rootRef}>
      {label && <label className="cp-label">{label}</label>}

      {/* Trigger row */}
      <div className="cp-trigger" onClick={() => setOpen(v => !v)}>
        <span className="cp-swatch" style={{ background: value || '#000' }} />
        <span className="cp-hex">{value || '—'}</span>
      </div>

      {/* Popover */}
      {open && (
        <div className="cp-popover" ref={popRef}>
          {/* Native picker + hex input */}
          <div className="cp-native-row">
            <input
              type="color"
              className="cp-native"
              value={value || '#000000'}
              onChange={e => onChange(e.target.value)}
              onBlur={e => { addRecentColor(e.target.value); setOpen(false); }}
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

          {/* Brand palette */}
          {brandSwatches.length > 0 && (
            <div className="cp-section">
              <span className="cp-section-label">Brand</span>
              <div className="cp-swatch-row">
                {brandSwatches.map((hex, i) => (
                  <button
                    key={i}
                    className="cp-swatch-btn"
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
                    className="cp-swatch-btn"
                    style={{ background: hex }}
                    title={hex}
                    onClick={() => commit(hex)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
