/**
 * BrandPanel — project-level brand style configuration.
 *
 * Stores brand tokens in project.json via PATCH /api/projects/:id.
 * Editors read these tokens to apply consistent colors/fonts across all
 * content types in a project.
 *
 * Brand shape:
 *   { background, primary, secondary, accent, surface, border, text, font }
 */

import { useState, useCallback, useEffect } from 'react';
import { Paintbrush, ChevronDown, ChevronUp, Check } from 'lucide-react';
import useStore from '../../store/index.js';

// ── Default brand ─────────────────────────────────────────────────────────────

export const DEFAULT_BRAND = {
  background: '#0f172a',
  primary:    '#e94560',
  secondary:  '#4cc9f0',
  accent:     '#ffd60a',
  surface:    '#5b8a72',
  border:     '#8fbca7',
  text:       '#ffffff',
  font:       'sans-serif',
};

// ── Preset palettes ───────────────────────────────────────────────────────────

const PRESETS = [
  {
    name: 'Dark Ocean',
    brand: { background: '#0f172a', primary: '#e94560', secondary: '#4cc9f0', accent: '#ffd60a', surface: '#5b8a72', border: '#8fbca7', text: '#ffffff', font: 'sans-serif' },
  },
  {
    name: 'Slate Navy',
    brand: { background: '#1e293b', primary: '#58a6ff', secondary: '#56d364', accent: '#ffa657', surface: '#64748b', border: '#94a3b8', text: '#f0f6fc', font: 'sans-serif' },
  },
  {
    name: 'Deep Forest',
    brand: { background: '#0d1f12', primary: '#68d391', secondary: '#f6ad55', accent: '#76e4f7', surface: '#2d6a4f', border: '#52b788', text: '#e8f5e9', font: 'sans-serif' },
  },
  {
    name: 'Midnight Purple',
    brand: { background: '#13001a', primary: '#d2a8ff', secondary: '#f72585', accent: '#7bf1a8', surface: '#4a0e6e', border: '#7b2d8b', text: '#f3e8ff', font: 'sans-serif' },
  },
  {
    name: 'Clean Light',
    brand: { background: '#f8fafc', primary: '#2563eb', secondary: '#0891b2', accent: '#d97706', surface: '#e2e8f0', border: '#cbd5e1', text: '#0f172a', font: 'sans-serif' },
  },
  {
    name: 'Newsroom',
    brand: { background: '#ffffff', primary: '#dc2626', secondary: '#1d4ed8', accent: '#16a34a', surface: '#f1f5f9', border: '#e2e8f0', text: '#111827', font: 'serif' },
  },
];

const FONT_OPTIONS = [
  'sans-serif', 'serif', 'monospace',
  'Inter', 'Helvetica Neue', 'Georgia', 'Times New Roman',
];

// ── Color field ───────────────────────────────────────────────────────────────

function ColorField({ label, value, onChange }) {
  return (
    <div className="brand-color-field">
      <label className="brand-color-label">{label}</label>
      <div className="brand-color-input-wrap">
        <input
          type="color"
          value={value}
          onChange={e => onChange(e.target.value)}
          className="brand-color-swatch"
          title={label}
        />
        <input
          type="text"
          value={value}
          onChange={e => {
            const v = e.target.value;
            if (/^#[0-9a-fA-F]{0,6}$/.test(v)) onChange(v);
          }}
          className="brand-hex-input"
          spellCheck={false}
          maxLength={7}
        />
      </div>
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function BrandPanel() {
  const projects       = useStore(s => s.projects);
  const activeProjectId = useStore(s => s.activeProjectId);
  const setBrand       = useStore(s => s.setBrand);

  const project = projects.find(p => p.id === activeProjectId);
  const savedBrand = project?.brand ?? null;

  const [open, setOpen]       = useState(false);
  const [brand, setBrandLocal] = useState(savedBrand ?? DEFAULT_BRAND);
  const [saving, setSaving]   = useState(false);
  const [saved, setSaved]     = useState(false);

  // Sync local state when active project changes
  useEffect(() => {
    setBrandLocal(savedBrand ?? DEFAULT_BRAND);
  }, [activeProjectId]);  // eslint-disable-line react-hooks/exhaustive-deps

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

  return (
    <div className="brand-panel">
      <button
        className="brand-panel-toggle"
        onClick={() => setOpen(o => !o)}
      >
        <Paintbrush size={12} />
        <span>Brand</span>
        {savedBrand && <span className="brand-active-dot" title="Brand configured" />}
        {open ? <ChevronUp size={11} style={{ marginLeft: 'auto' }} /> : <ChevronDown size={11} style={{ marginLeft: 'auto' }} />}
      </button>

      {open && (
        <div className="brand-panel-body">

          {/* Presets */}
          <div className="brand-presets-label">Presets</div>
          <div className="brand-presets-grid">
            {PRESETS.map(preset => (
              <button
                key={preset.name}
                className="brand-preset-btn"
                onClick={() => applyPreset(preset)}
                title={preset.name}
              >
                <span
                  className="brand-preset-swatch"
                  style={{ background: preset.brand.primary }}
                />
                <span
                  className="brand-preset-swatch"
                  style={{ background: preset.brand.secondary }}
                />
                <span
                  className="brand-preset-swatch"
                  style={{ background: preset.brand.accent }}
                />
                <span className="brand-preset-name">{preset.name}</span>
              </button>
            ))}
          </div>

          {/* Color fields */}
          <div className="brand-colors-grid">
            <ColorField label="Background" value={brand.background} onChange={v => updateField('background', v)} />
            <ColorField label="Primary"    value={brand.primary}    onChange={v => updateField('primary', v)} />
            <ColorField label="Secondary"  value={brand.secondary}  onChange={v => updateField('secondary', v)} />
            <ColorField label="Accent"     value={brand.accent}     onChange={v => updateField('accent', v)} />
            <ColorField label="Surface"    value={brand.surface}    onChange={v => updateField('surface', v)} />
            <ColorField label="Border"     value={brand.border}     onChange={v => updateField('border', v)} />
            <ColorField label="Text"       value={brand.text}       onChange={v => updateField('text', v)} />
          </div>

          {/* Font */}
          <div className="brand-font-row">
            <span className="brand-color-label">Font</span>
            <select
              className="brand-font-select"
              value={brand.font}
              onChange={e => updateField('font', e.target.value)}
            >
              {FONT_OPTIONS.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>

          {/* Preview strip */}
          <div
            className="brand-preview-strip"
            style={{ background: brand.background }}
          >
            <span style={{ color: brand.primary, fontFamily: brand.font, fontSize: 11, fontWeight: 700 }}>Primary</span>
            <span style={{ color: brand.secondary, fontFamily: brand.font, fontSize: 11 }}>Secondary</span>
            <span style={{ color: brand.accent, fontFamily: brand.font, fontSize: 11 }}>Accent</span>
            <span style={{ color: brand.text, fontFamily: brand.font, fontSize: 11 }}>Text</span>
          </div>

          {/* Save */}
          <button
            className={`brand-save-btn${saved ? ' saved' : ''}`}
            onClick={handleSave}
            disabled={saving || !isDirty}
          >
            {saved ? <><Check size={11} /> Saved</> : saving ? 'Saving…' : 'Save brand'}
          </button>
        </div>
      )}
    </div>
  );
}
