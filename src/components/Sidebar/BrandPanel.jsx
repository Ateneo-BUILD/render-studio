/**
 * BrandPanel — project-level brand style configuration.
 *
 * Redesigned for non-designers:
 *  1. Big visual theme cards — pick a look, don't stare at hex codes
 *  2. "Fine-tune colors" accordion (collapsed by default) for advanced users
 *  3. Font selector rendered in each font — visual not technical
 *
 * Brand shape:
 *   { background, primary, secondary, accent, surface, border, text, font }
 */

import { useState, useCallback, useEffect } from 'react';
import { Paintbrush, ChevronDown, ChevronUp, Check, ChevronRight } from '../../icons.jsx';
import useStore from '../../store/index.js';

// ── Default brand ─────────────────────────────────────────────────────────────

export const DEFAULT_BRAND = {
  background: '#ffffff',
  primary:    '#2563eb',
  secondary:  '#0891b2',
  accent:     '#d97706',
  surface:    '#f1f5f9',
  border:     '#e2e8f0',
  text:       '#0f172a',
  font:       'Inter, sans-serif',
};

// ── Theme presets ─────────────────────────────────────────────────────────────

const PRESETS = [
  {
    name: 'Light & Clean',
    tagline: 'LinkedIn-ready default',
    brand: { background: '#ffffff', primary: '#2563eb', secondary: '#0891b2', accent: '#d97706', surface: '#f1f5f9', border: '#e2e8f0', text: '#0f172a', font: 'Inter, sans-serif' },
  },
  {
    name: 'Newsroom',
    tagline: 'Editorial, high contrast',
    brand: { background: '#ffffff', primary: '#dc2626', secondary: '#1d4ed8', accent: '#16a34a', surface: '#f1f5f9', border: '#e2e8f0', text: '#111827', font: 'Georgia, serif' },
  },
  {
    name: 'Ocean Deep',
    tagline: 'Dark, cinematic',
    brand: { background: '#0f172a', primary: '#38bdf8', secondary: '#818cf8', accent: '#34d399', surface: '#1e293b', border: '#334155', text: '#f1f5f9', font: 'Inter, sans-serif' },
  },
  {
    name: 'Forest',
    tagline: 'Natural and grounded',
    brand: { background: '#f0fdf4', primary: '#16a34a', secondary: '#0d9488', accent: '#ca8a04', surface: '#dcfce7', border: '#bbf7d0', text: '#14532d', font: 'Inter, sans-serif' },
  },
  {
    name: 'Midnight Purple',
    tagline: 'Bold and dramatic',
    brand: { background: '#1e1b4b', primary: '#a78bfa', secondary: '#f472b6', accent: '#34d399', surface: '#312e81', border: '#4338ca', text: '#ede9fe', font: 'Inter, sans-serif' },
  },
  {
    name: 'Warm Slate',
    tagline: 'Understated and modern',
    brand: { background: '#fffbeb', primary: '#d97706', secondary: '#0891b2', accent: '#7c3aed', surface: '#fef3c7', border: '#fde68a', text: '#1c1917', font: 'Inter, sans-serif' },
  },
];

// ── Font options ──────────────────────────────────────────────────────────────

const FONT_OPTIONS = [
  { value: 'Inter, sans-serif',                label: 'Inter',    preview: 'Ag' },
  { value: 'Georgia, serif',                   label: 'Georgia',  preview: 'Ag' },
  { value: "'Helvetica Neue', Arial, sans-serif", label: 'Helvetica', preview: 'Ag' },
  { value: 'serif',                            label: 'Serif',    preview: 'Ag' },
  { value: 'sans-serif',                       label: 'System',   preview: 'Ag' },
  { value: 'monospace',                        label: 'Mono',     preview: 'Ag' },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function PresetCard({ preset, isSelected, onSelect }) {
  const b = preset.brand;
  return (
    <button
      type="button"
      className={`brand-theme-card${isSelected ? ' selected' : ''}`}
      onClick={onSelect}
    >
      {/* Mini preview */}
      <div className="brand-theme-preview" style={{ background: b.background }}>
        <span style={{ color: b.primary, fontFamily: b.font, fontSize: 10, fontWeight: 700 }}>Aa</span>
        <div style={{ display: 'flex', gap: 3, marginTop: 2 }}>
          <span style={{ background: b.primary,   width: 12, height: 4, borderRadius: 2, display: 'block' }} />
          <span style={{ background: b.secondary, width: 8,  height: 4, borderRadius: 2, display: 'block' }} />
          <span style={{ background: b.accent,    width: 6,  height: 4, borderRadius: 2, display: 'block' }} />
        </div>
      </div>
      {/* Label */}
      <div className="brand-theme-info">
        <span className="brand-theme-name">{preset.name}</span>
        <span className="brand-theme-tagline">{preset.tagline}</span>
      </div>
      {isSelected && <Check size={12} className="brand-theme-check" />}
    </button>
  );
}

function ColorSwatch({ label, value, onChange }) {
  return (
    <div className="brand-swatch-field">
      <label className="brand-swatch-label">{label}</label>
      <label className="brand-swatch-input-wrap" title={value}>
        <input
          type="color"
          value={value}
          onChange={e => onChange(e.target.value)}
          className="brand-swatch-native"
        />
        <span className="brand-swatch-circle" style={{ background: value }} />
      </label>
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function BrandPanel() {
  const projects        = useStore(s => s.projects);
  const activeProjectId = useStore(s => s.activeProjectId);
  const setBrand        = useStore(s => s.setBrand);

  const project    = projects.find(p => p.id === activeProjectId);
  const savedBrand = project?.brand ?? null;

  const [open, setOpen]           = useState(false);
  const [brand, setBrandLocal]    = useState(savedBrand ?? DEFAULT_BRAND);
  const [saving, setSaving]       = useState(false);
  const [saved, setSaved]         = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);

  useEffect(() => {
    setBrandLocal(savedBrand ?? DEFAULT_BRAND);
    setShowCustomize(false);
  }, [activeProjectId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = useCallback(async () => {
    if (!activeProjectId) return;
    setSaving(true);
    try {
      await setBrand(activeProjectId, brand);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } finally {
      setSaving(false);
    }
  }, [activeProjectId, brand, setBrand]);

  const applyPreset = useCallback((preset) => {
    setBrandLocal(preset.brand);
  }, []);

  const updateField = useCallback((key, value) => {
    setBrandLocal(prev => ({ ...prev, [key]: value }));
  }, []);

  if (!activeProjectId) return null;

  const isDirty = JSON.stringify(brand) !== JSON.stringify(savedBrand ?? DEFAULT_BRAND);

  // Which preset (if any) matches the current brand
  const matchedPreset = PRESETS.find(p =>
    p.brand.background === brand.background &&
    p.brand.primary    === brand.primary &&
    p.brand.secondary  === brand.secondary
  )?.name ?? null;

  return (
    <div className="brand-panel">
      <button
        className="brand-panel-toggle"
        onClick={() => setOpen(o => !o)}
      >
        <Paintbrush size={12} />
        <span>Brand</span>
        {savedBrand && <span className="brand-active-dot" title="Brand configured" />}
        {open
          ? <ChevronUp size={11} style={{ marginLeft: 'auto' }} />
          : <ChevronDown size={11} style={{ marginLeft: 'auto' }} />
        }
      </button>

      {open && (
        <div className="brand-panel-body">

          {/* Theme cards */}
          <div className="brand-themes-grid">
            {PRESETS.map(preset => (
              <PresetCard
                key={preset.name}
                preset={preset}
                isSelected={matchedPreset === preset.name}
                onSelect={() => applyPreset(preset)}
              />
            ))}
          </div>

          {/* Font selector */}
          <div className="brand-font-picker">
            <span className="brand-font-picker-label">Font</span>
            <div className="brand-font-options">
              {FONT_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  type="button"
                  className={`brand-font-opt${brand.font === opt.value ? ' selected' : ''}`}
                  style={{ fontFamily: opt.value }}
                  onClick={() => updateField('font', opt.value)}
                  title={opt.value}
                >
                  <span className="brand-font-opt-preview">{opt.preview}</span>
                  <span className="brand-font-opt-label">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Fine-tune accordion */}
          <button
            type="button"
            className="brand-finetune-toggle"
            onClick={() => setShowCustomize(v => !v)}
          >
            {showCustomize ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
            Fine-tune colors
          </button>

          {showCustomize && (
            <div className="brand-finetune-body">
              <div className="brand-swatches-grid">
                <ColorSwatch label="Background" value={brand.background} onChange={v => updateField('background', v)} />
                <ColorSwatch label="Primary"    value={brand.primary}    onChange={v => updateField('primary', v)} />
                <ColorSwatch label="Secondary"  value={brand.secondary}  onChange={v => updateField('secondary', v)} />
                <ColorSwatch label="Accent"     value={brand.accent}     onChange={v => updateField('accent', v)} />
                <ColorSwatch label="Surface"    value={brand.surface}    onChange={v => updateField('surface', v)} />
                <ColorSwatch label="Border"     value={brand.border}     onChange={v => updateField('border', v)} />
                <ColorSwatch label="Text"       value={brand.text}       onChange={v => updateField('text', v)} />
              </div>
            </div>
          )}

          {/* Save */}
          {isDirty && (
            <button
              className={`brand-save-btn${saved ? ' saved' : ''}`}
              onClick={handleSave}
              disabled={saving}
            >
              {saved ? <><Check size={11} /> Saved</> : saving ? 'Saving…' : 'Apply brand'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
