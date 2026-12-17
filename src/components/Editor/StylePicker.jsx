/**
 * StylePicker — choose how a post or story looks.
 * Built-in styles, the project's brand kit, and styles saved in the project
 * (styles.json). The chosen style is copied into the spec (theme + style), so
 * the file renders the same on export and the accuracy checks read the same colours.
 */
import { useEffect, useState } from 'react';
import useStore from '../../store/index.js';
import * as api from '../../api.js';
import { STYLE_PRESETS, STYLE_FONTS, resolveTheme, styleFromBrand } from '../Preview/PostCard.jsx';

export const STYLES_FILE = 'styles.json';

/** styles.json holds the project's saved styles and templates: { styles: [], templates: [] }. */
export async function loadLibrary(projectId) {
  if (!projectId) return { styles: [], templates: [] };
  try {
    const r = await api.readFile(projectId, STYLES_FILE);
    const j = JSON.parse(r.content || '{}');
    return { styles: Array.isArray(j.styles) ? j.styles : [], templates: Array.isArray(j.templates) ? j.templates : [] };
  } catch { return { styles: [], templates: [] }; }
}

/** Merge a change into styles.json, creating it if needed. */
export async function updateLibrary(projectId, fn) {
  const cur = await loadLibrary(projectId);
  const next = fn(cur);
  const content = JSON.stringify({ version: 1, ...next }, null, 2);
  const exists = useStore.getState().projectFiles.some(f => f.name === STYLES_FILE);
  if (exists) await api.writeFile(projectId, STYLES_FILE, content);
  else {
    await api.createFile(projectId, STYLES_FILE, content);
    useStore.setState(s => ({ projectFiles: [...s.projectFiles, { name: STYLES_FILE, type: 'json' }] }));
  }
  return next;
}

const sameStyle = (a = {}, b = {}) => JSON.stringify(a || {}) === JSON.stringify(b || {});

function Swatch({ theme, style, name, active, onClick }) {
  const t = resolveTheme({ theme, style });
  return (
    <button type="button" className={`style-swatch${active ? ' active' : ''}`} onClick={onClick} title={name}>
      <span className="style-swatch-card" style={{ background: t.bg, borderColor: t.rule }}>
        <span style={{ background: t.accent }} className="style-swatch-bar" />
        <span style={{ color: t.ink, fontFamily: t.serif }} className="style-swatch-aa">Aa</span>
        <span className="style-swatch-dots">
          <i style={{ background: t.accent }} /><i style={{ background: t.bar }} /><i style={{ background: t.muted }} />
        </span>
      </span>
      <span className="style-swatch-name">{name}</span>
    </button>
  );
}

export default function StylePicker({ spec, onChange }) {
  const projectId = useStore(s => s.activeProjectId);
  const brand = useStore(s => s.projects.find(p => p.id === s.activeProjectId)?.brand);
  const hasFile = useStore(s => s.projectFiles.some(f => f.name === STYLES_FILE));
  const [saved, setSaved] = useState([]);
  const [tune, setTune] = useState(false);
  const [naming, setNaming] = useState(null);

  useEffect(() => { let a = true; loadLibrary(projectId).then(x => a && setSaved(x.styles)); return () => { a = false; }; }, [projectId, hasFile]);

  const apply = (theme, style) => onChange({ ...spec, theme, style: style && Object.keys(style).length ? { ...style } : undefined });
  const t = resolveTheme(spec);
  const st = spec.style || {};
  const setStyle = (k, v) => onChange({ ...spec, style: { ...st, [k]: v } });

  const brandStyle = brand ? styleFromBrand(brand) : null;
  const options = [
    ...STYLE_PRESETS.map(p => ({ key: `p:${p.id}`, name: p.name, theme: p.theme, style: p.style })),
    ...(brandStyle ? [{ key: 'brand', name: 'Project brand', theme: brandStyle._theme, style: (({ _theme, ...x }) => x)(brandStyle) }] : []),
    ...saved.map(s => ({ key: `s:${s.id}`, name: s.name, theme: s.theme, style: s.style, saved: true })),
  ];

  const saveCurrent = async () => {
    const name = (naming || '').trim();
    if (!name || !projectId) return;
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const lib = await updateLibrary(projectId, cur => ({ ...cur, styles: [...cur.styles.filter(x => x.id !== id), { id, name, theme: spec.theme || 'paper', style: spec.style || {} }] }));
    const next = lib.styles;
    setSaved(next);
    setNaming(null);
  };
  const removeSaved = async (id) => {
    const lib = await updateLibrary(projectId, cur => ({ ...cur, styles: cur.styles.filter(x => x.id !== id) }));
    setSaved(lib.styles);
  };

  return (
    <div className="style-picker">
      <div className="style-swatches">
        {options.map(o => (
          <div key={o.key} className="style-swatch-wrap">
            <Swatch name={o.name} theme={o.theme} style={o.style}
              active={(spec.theme || 'paper') === o.theme && sameStyle(spec.style, o.style && Object.keys(o.style).length ? o.style : undefined)}
              onClick={() => apply(o.theme, o.style)} />
            {o.saved && <button type="button" className="style-swatch-x" title="Remove saved style" onClick={() => removeSaved(o.key.slice(2))}>×</button>}
          </div>
        ))}
      </div>
      <div className="style-actions">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTune(v => !v)}>{tune ? 'Hide colours' : 'Adjust colours and type'}</button>
        {naming == null
          ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNaming('')} disabled={!projectId}>Save as style</button>
          : (
            <span className="style-name-row">
              <input className="cve-input" autoFocus placeholder="Style name, e.g. BetterGov partner" value={naming}
                onChange={e => setNaming(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') saveCurrent(); if (e.key === 'Escape') setNaming(null); }} />
              <button type="button" className="btn btn-primary btn-sm" onClick={saveCurrent} disabled={!naming.trim()}>Save</button>
            </span>
          )}
      </div>
      {tune && (
        <div className="style-tune">
          {[['bg', 'Background'], ['ink', 'Text'], ['accent', 'Signal colour']].map(([k, label]) => (
            <label key={k} className="style-color">
              <input type="color" value={/^#[0-9a-f]{6}$/i.test(st[k] || '') ? st[k] : (/^#/.test(t[k]) && t[k].length === 7 ? t[k] : '#000000')}
                onChange={e => setStyle(k, e.target.value)} />
              <span>{label}</span>
            </label>
          ))}
          <select className="cve-input" value={st.head || 'serif'} onChange={e => setStyle('head', e.target.value)}>
            {Object.entries(STYLE_FONTS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
          </select>
          <input className="cve-input" value={st.credit || ''} placeholder="Credit line, e.g. Ateneo BUILD · Ateneo de Manila University"
            onChange={e => setStyle('credit', e.target.value)} />
        </div>
      )}
    </div>
  );
}
