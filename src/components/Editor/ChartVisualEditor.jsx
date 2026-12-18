/**
 * ChartVisualEditor — form-based property editor for .chart specs.
 *
 * Renders dynamic controls (text inputs, number sliders, colour pickers,
 * data table rows) based on the chart type.  Every change calls onChange(newSpec)
 * which feeds back into the JSON source and preview.
 */

import { useCallback, useEffect, useState } from 'react';
import { POST_FORMATS } from '../Preview/PostCard.jsx';
import StylePicker, { loadLibrary, updateLibrary } from './StylePicker.jsx';
import { POST_TEMPLATES, applyPostTemplate, postLayoutOf } from '../../utils/templates.js';
import useStore from '../../store/index.js';
import PostChecks from '../Preview/PostChecks.jsx';

// ── tiny helpers ─────────────────────────────────────────────────────────────

function Group({ label, children }) {
  return (
    <div className="cve-field">
      <span className="cve-label">{label}</span>
      {children}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="cve-field">
      <span className="cve-label">{label}</span>
      {children}
    </label>
  );
}

function ColorInput({ value, onChange }) {
  return (
    <span className="cve-color-wrap">
      <input type="color" value={value || '#3b82f6'} onChange={e => onChange(e.target.value)} className="cve-color" />
      <input type="text" value={value || ''} onChange={e => onChange(e.target.value)}
        className="cve-input cve-color-text" placeholder="#hex" />
    </span>
  );
}

// ── Data-row table (label + value + colour) ──────────────────────────────────

function DataTable({ data, onChange, fields }) {
  const cols = fields || ['label', 'value', 'color'];
  const update = (idx, key, val) => {
    const next = data.map((d, i) => i === idx ? { ...d, [key]: key === 'value' || key === 'x' || key === 'y' || key === 'size' ? Number(val) || 0 : val } : d);
    onChange(next);
  };
  const addRow = () => onChange([...data, cols.reduce((o, c) => ({ ...o, [c]: c === 'value' ? 0 : '' }), {})]);
  const removeRow = (idx) => onChange(data.filter((_, i) => i !== idx));

  return (
    <div className="cve-table-wrap">
      <table className="cve-table">
        <thead>
          <tr>
            {cols.map(c => <th key={c}>{c}</th>)}
            <th />
          </tr>
        </thead>
        <tbody>
          {data.map((row, i) => (
            <tr key={i}>
              {cols.map(c => (
                <td key={c}>
                  {c === 'color'
                    ? <ColorInput value={row[c]} onChange={v => update(i, c, v)} />
                    : <input className="cve-input" type={typeof row[c] === 'number' ? 'number' : 'text'}
                        value={row[c] ?? ''} onChange={e => update(i, c, e.target.value)} />
                  }
                </td>
              ))}
              <td><button className="cve-remove" onClick={() => removeRow(i)} title="Remove row">×</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="cve-add" onClick={addRow}>+ Add row</button>
    </div>
  );
}

// ── Series table (for line, stacked bar, radar) ──────────────────────────────

function SeriesEditor({ series, categories, onChange }) {
  const updateSeries = (si, key, val) => {
    const next = series.map((s, i) => i === si ? { ...s, [key]: val } : s);
    onChange(next);
  };
  const updateValue = (si, vi, val) => {
    const next = series.map((s, i) => {
      if (i !== si) return s;
      const values = [...(s.values || [])];
      values[vi] = Number(val) || 0;
      return { ...s, values };
    });
    onChange(next);
  };
  const addSeries = () => onChange([...series, { label: `Series ${series.length + 1}`, values: (categories || ['']).map(() => 0) }]);
  const removeSeries = (si) => onChange(series.filter((_, i) => i !== si));

  return (
    <div className="cve-series-wrap">
      {series.map((s, si) => (
        <div key={si} className="cve-series-block">
          <div className="cve-series-header">
            <input className="cve-input" value={s.label || ''} onChange={e => updateSeries(si, 'label', e.target.value)} placeholder="Series name" />
            <ColorInput value={s.color} onChange={v => updateSeries(si, 'color', v)} />
            <button className="cve-remove" onClick={() => removeSeries(si)} title="Remove series">×</button>
          </div>
          <div className="cve-series-values">
            {(s.values || []).map((v, vi) => (
              <label key={vi} className="cve-series-val">
                <span className="cve-dim">{categories?.[vi] ?? vi}</span>
                <input className="cve-input" type="number" value={v} onChange={e => updateValue(si, vi, e.target.value)} />
              </label>
            ))}
          </div>
        </div>
      ))}
      <button className="cve-add" onClick={addSeries}>+ Add series</button>
    </div>
  );
}

// ── Zones editor (for gauge) ─────────────────────────────────────────────────

function ZonesEditor({ zones, onChange }) {
  const update = (idx, key, val) => {
    const next = zones.map((z, i) => i === idx ? { ...z, [key]: key === 'color' ? val : Number(val) || 0 } : z);
    onChange(next);
  };
  const addZone = () => onChange([...zones, { from: 0, to: 100, color: '#64748b' }]);
  const removeZone = (idx) => onChange(zones.filter((_, i) => i !== idx));
  return (
    <div className="cve-table-wrap">
      <table className="cve-table">
        <thead><tr><th>From</th><th>To</th><th>Color</th><th /></tr></thead>
        <tbody>
          {zones.map((z, i) => (
            <tr key={i}>
              <td><input className="cve-input" type="number" value={z.from} onChange={e => update(i, 'from', e.target.value)} /></td>
              <td><input className="cve-input" type="number" value={z.to} onChange={e => update(i, 'to', e.target.value)} /></td>
              <td><ColorInput value={z.color} onChange={v => update(i, 'color', v)} /></td>
              <td><button className="cve-remove" onClick={() => removeZone(i)}>×</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="cve-add" onClick={addZone}>+ Add zone</button>
    </div>
  );
}

// ── Post (question → answer → chart → source) ────────────────────────────────

function PostTemplateRow({ spec, onChange }) {
  const projectId = useStore(s => s.activeProjectId);
  const [saved, setSaved] = useState([]);
  const [msg, setMsg] = useState('');
  useEffect(() => { let a = true; loadLibrary(projectId).then(l => a && setSaved(l.templates.filter(t => t.kind === 'post'))); return () => { a = false; }; }, [projectId]);
  const all = [...POST_TEMPLATES, ...saved];
  const pick = (id) => { const t = all.find(x => x.id === id); if (t) onChange(applyPostTemplate(spec, t.fields)); };
  const save = async () => {
    const name = `${spec.kicker || 'Post'} layout`;
    const id = `post-${Date.now().toString(36)}`;
    const lib = await updateLibrary(projectId, cur => ({ ...cur, templates: [...cur.templates, { id, kind: 'post', name, fields: postLayoutOf(spec) }] }));
    setSaved(lib.templates.filter(t => t.kind === 'post'));
    setMsg(`Saved as "${name}"`);
    setTimeout(() => setMsg(''), 2500);
  };
  return (
    <Group label="Template (layout and look only, data stays)">
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <select className="cve-input" value="" onChange={e => pick(e.target.value)}>
          <option value="">Apply a template…</option>
          <optgroup label="Built in">{POST_TEMPLATES.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>
          {saved.length > 0 && <optgroup label="Saved in this project">{saved.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>}
        </select>
        <button type="button" className="btn btn-ghost btn-sm" onClick={save} disabled={!projectId} style={{ whiteSpace: 'nowrap' }}>Save layout</button>
      </div>
      {msg && <div className="cve-hint">{msg}</div>}
    </Group>
  );
}

export function PostFields({ spec, onChange, inStory = false, svgSelector = '.preview-body svg.rs-post', checkAs }) {
  const set = (k, v) => onChange({ ...spec, [k]: v });
  return (
    <div className="cve-root">
      <PostChecks spec={checkAs || spec} svgSelector={svgSelector} />
      {!inStory && <>
      <Field label="Chart Type">
        <select className="cve-input" value="post" onChange={e => set('type', e.target.value)}>
          <option value="post">post (social card)</option>
          <option value="bar">bar</option>
          <option value="line">line</option>
        </select>
      </Field>
      <div style={{ display: 'flex', gap: 8 }}>
        <Field label="Size">
          <select className="cve-input" value={spec.format || 'square'} onChange={e => set('format', e.target.value)}>
            {Object.entries(POST_FORMATS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
          </select>
        </Field>
        <Field label="Chart">
          <select className="cve-input" value={spec.chart || 'bar'} onChange={e => set('chart', e.target.value)}>
            <option value="bar">Ranked bars</option>
            <option value="line">Line over time</option>
            <option value="kpi">One big number</option>
            <option value="tiles">Headline numbers (tiles)</option>
            <option value="map">Map of the Philippines</option>
            {(spec.data || []).some(d => d.period != null) && <option value="race">Bar race over time</option>}
          </select>
        </Field>
      </div>
      <Group label="Style">
        <StylePicker spec={spec} onChange={onChange} />
      </Group>
      <PostTemplateRow spec={spec} onChange={onChange} />
      </>}
      {inStory && (
        <Field label="Chart">
          <select className="cve-input" value={spec.chart || 'bar'} onChange={e => set('chart', e.target.value)}>
            <option value="bar">Ranked bars</option>
            <option value="line">Line over time</option>
            <option value="kpi">One big number</option>
            <option value="tiles">Headline numbers (tiles)</option>
            <option value="map">Map of the Philippines</option>
            {(spec.data || []).some(d => d.period != null) && <option value="race">Bar race over time</option>}
          </select>
        </Field>
      )}
      <Field label="Kicker">
        <input className="cve-input" value={spec.kicker || ''} placeholder="Topic, e.g. Public works" onChange={e => set('kicker', e.target.value)} />
      </Field>
      <Field label="Question">
        <textarea className="cve-input cve-textarea" rows={2} value={spec.title || ''} onChange={e => set('title', e.target.value)} />
      </Field>
      <Field label="Answer">
        <textarea className="cve-input cve-textarea" rows={3} value={spec.answer || ''} placeholder="One or two plain sentences with the number"
          onChange={e => set('answer', e.target.value)} />
      </Field>
      <div style={{ display: 'flex', gap: 8 }}>
        <Field label="Unit">
          <input className="cve-input" value={spec.unit || ''} placeholder="PHP, %, Mbps…" onChange={e => set('unit', e.target.value)} />
        </Field>
        <Field label="Highlight (labels, comma-separated)">
          <input className="cve-input" value={(spec.highlight || []).join(', ')}
            onChange={e => set('highlight', e.target.value.split(',').map(x => x.trim()).filter(Boolean))} />
        </Field>
      </div>
      <Field label="Source line">
        <input className="cve-input" value={spec.source || ''} onChange={e => set('source', e.target.value)} />
      </Field>
      <Field label="Note">
        <input className="cve-input" value={spec.note || ''} placeholder="What the numbers cover" onChange={e => set('note', e.target.value)} />
      </Field>
      <Field label="Credit">
        <input className="cve-input" value={spec.credit || ''} placeholder="Ateneo BUILD · Ateneo de Manila University" onChange={e => set('credit', e.target.value)} />
      </Field>
      <div className="cve-section-label">Data</div>
      <DataTable data={spec.data || []} onChange={v => set('data', v)} fields={spec.chart === 'map' ? ['label', 'value', 'code'] : ['label', 'value']} />
      {spec.sql && (
        <>
          <div className="cve-section-label">Query (kept with the post, not drawn)</div>
          <pre className="cve-sql">{spec.sql}</pre>
        </>
      )}
    </div>
  );
}

// ── Main visual editor ───────────────────────────────────────────────────────

export default function ChartVisualEditor({ spec, onChange }) {
  const set = useCallback((key, val) => onChange({ ...spec, [key]: val }), [spec, onChange]);
  const setNum = useCallback((key, val) => onChange({ ...spec, [key]: Number(val) || 0 }), [spec, onChange]);

  if (!spec) return <div className="cve-empty">Write valid JSON or pick a template to start editing visually.</div>;

  const type = spec.type;
  if (type === 'post') return <PostFields spec={spec} onChange={onChange} />;

  return (
    <div className="cve-root">
      {/* ── Common fields ──────────────────────────────────────────────── */}
      <Field label="Chart Type">
        <select className="cve-input" value={type || ''} onChange={e => set('type', e.target.value)}>
          <option value="">— pick —</option>
          {['post','bar','line','pie','donut','stackedbar','radar','treemap','funnel','gauge','kpi','bubble','sankey','heatmap','pictorial','voronoi','racingbar','choropleth','queuing','montecarlo-pi','burnrate','sir'].map(t =>
            <option key={t} value={t}>{t}</option>
          )}
        </select>
      </Field>
      <Field label="Title">
        <input className="cve-input" value={spec.title || ''} onChange={e => set('title', e.target.value)} />
      </Field>
      <div style={{ display: 'flex', gap: 8 }}>
        <Field label="Width (px)">
          <input className="cve-input" type="number" value={spec.width || ''} placeholder="auto"
            onChange={e => e.target.value ? setNum('width', e.target.value) : onChange({ ...spec, width: undefined })} min={100} step={10} />
        </Field>
        <Field label="Height (px)">
          <input className="cve-input" type="number" value={spec.height || ''} placeholder="auto"
            onChange={e => e.target.value ? setNum('height', e.target.value) : onChange({ ...spec, height: undefined })} min={80} step={10} />
        </Field>
      </div>

      {/* ── Style (fonts & colors) ──────────────────────────────────────── */}
      <div className="cve-section-label">Style</div>
      <Field label="Font Family">
        <input className="cve-input" value={spec.style?.fontFamily || ''} placeholder="inherit (default)"
          onChange={e => onChange({ ...spec, style: { ...(spec.style || {}), fontFamily: e.target.value || undefined } })} />
      </Field>
      <div style={{ display: 'flex', gap: 8 }}>
        <Field label="Label size (px)">
          <input className="cve-input" type="number" value={spec.style?.labelSize || ''} placeholder="10"
            onChange={e => onChange({ ...spec, style: { ...(spec.style || {}), labelSize: Number(e.target.value) || undefined } })} min={6} max={24} step={1} />
        </Field>
        <Field label="Value size (px)">
          <input className="cve-input" type="number" value={spec.style?.valueSize || ''} placeholder="12"
            onChange={e => onChange({ ...spec, style: { ...(spec.style || {}), valueSize: Number(e.target.value) || undefined } })} min={6} max={32} step={1} />
        </Field>
        <Field label="Title size (px)">
          <input className="cve-input" type="number" value={spec.style?.titleSize || ''} placeholder="15"
            onChange={e => onChange({ ...spec, style: { ...(spec.style || {}), titleSize: Number(e.target.value) || undefined } })} min={8} max={48} step={1} />
        </Field>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <Field label="Label color">
          <ColorInput value={spec.style?.labelColor || '#374151'} onChange={v => onChange({ ...spec, style: { ...(spec.style || {}), labelColor: v } })} />
        </Field>
        <Field label="Value color">
          <ColorInput value={spec.style?.valueColor || '#0f172a'} onChange={v => onChange({ ...spec, style: { ...(spec.style || {}), valueColor: v } })} />
        </Field>
        <Field label="Dim color">
          <ColorInput value={spec.style?.dimColor || '#64748b'} onChange={v => onChange({ ...spec, style: { ...(spec.style || {}), dimColor: v } })} />
        </Field>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <Field label="Title color">
          <ColorInput value={spec.style?.titleColor || '#0f172a'} onChange={v => onChange({ ...spec, style: { ...(spec.style || {}), titleColor: v } })} />
        </Field>
      </div>

      {/* ── Bar / Funnel / Pie / Donut ─────────────────────────────────── */}
      {(type === 'bar' || type === 'funnel' || type === 'pie' || type === 'donut') && (
        <>
          {type === 'donut' && (
            <Field label="Center Label">
              <input className="cve-input" value={spec.centerLabel || ''} onChange={e => set('centerLabel', e.target.value)} />
            </Field>
          )}
          <div className="cve-section-label">Data</div>
          <DataTable data={spec.data || []} onChange={v => set('data', v)} fields={['label', 'value', 'color']} />
        </>
      )}

      {/* ── Line ───────────────────────────────────────────────────────── */}
      {type === 'line' && (
        <>
          <Field label="X-axis Label">
            <input className="cve-input" value={spec.xLabel || ''} onChange={e => set('xLabel', e.target.value)} />
          </Field>
          <Field label="X Labels (comma-separated)">
            <input className="cve-input" value={(spec.labels || []).join(', ')}
              onChange={e => set('labels', e.target.value.split(',').map(s => s.trim()))} />
          </Field>
          <div className="cve-section-label">Series</div>
          <SeriesEditor series={spec.series || []} categories={spec.labels} onChange={v => set('series', v)} />
        </>
      )}

      {/* ── Stacked / Grouped Bar ──────────────────────────────────────── */}
      {type === 'stackedbar' && (
        <>
          <Field label="Mode">
            <select className="cve-input" value={spec.grouped ? 'grouped' : 'stacked'} onChange={e => set('grouped', e.target.value === 'grouped')}>
              <option value="stacked">Stacked</option>
              <option value="grouped">Grouped</option>
            </select>
          </Field>
          <Field label="Categories (comma-separated)">
            <input className="cve-input" value={(spec.categories || []).join(', ')}
              onChange={e => set('categories', e.target.value.split(',').map(s => s.trim()))} />
          </Field>
          <div className="cve-section-label">Series</div>
          <SeriesEditor series={spec.series || []} categories={spec.categories} onChange={v => set('series', v)} />
        </>
      )}

      {/* ── Radar ──────────────────────────────────────────────────────── */}
      {type === 'radar' && (
        <>
          <Field label="Axes (comma-separated)">
            <input className="cve-input" value={(spec.axes || []).join(', ')}
              onChange={e => set('axes', e.target.value.split(',').map(s => s.trim()))} />
          </Field>
          <Field label="Max Value">
            <input className="cve-input" type="number" value={spec.max || 100} onChange={e => setNum('max', e.target.value)} />
          </Field>
          <div className="cve-section-label">Series</div>
          <SeriesEditor series={spec.series || []} categories={spec.axes} onChange={v => set('series', v)} />
        </>
      )}

      {/* ── Gauge ──────────────────────────────────────────────────────── */}
      {type === 'gauge' && (
        <>
          <Field label="Value">
            <input className="cve-input" type="number" value={spec.value ?? 0} onChange={e => setNum('value', e.target.value)} />
          </Field>
          <Field label="Min">
            <input className="cve-input" type="number" value={spec.min ?? 0} onChange={e => setNum('min', e.target.value)} />
          </Field>
          <Field label="Max">
            <input className="cve-input" type="number" value={spec.max ?? 100} onChange={e => setNum('max', e.target.value)} />
          </Field>
          <Field label="Unit">
            <input className="cve-input" value={spec.unit || ''} onChange={e => set('unit', e.target.value)} />
          </Field>
          <div className="cve-section-label">Zones</div>
          <ZonesEditor zones={spec.zones || []} onChange={v => set('zones', v)} />
        </>
      )}

      {/* ── KPI ─────────────────────────────────────────────────────────── */}
      {type === 'kpi' && (
        <>
          <Field label="Value">
            <input className="cve-input" type="number" value={spec.value ?? 0} onChange={e => setNum('value', e.target.value)} />
          </Field>
          <Field label="Previous (for trend)">
            <input className="cve-input" type="number" value={spec.previous ?? ''} onChange={e => set('previous', e.target.value ? Number(e.target.value) : undefined)} />
          </Field>
          <Field label="Unit">
            <input className="cve-input" value={spec.unit || ''} onChange={e => set('unit', e.target.value)} />
          </Field>
          <Field label="Subtitle">
            <input className="cve-input" value={spec.subtitle || ''} onChange={e => set('subtitle', e.target.value)} />
          </Field>
        </>
      )}

      {/* ── Bubble ─────────────────────────────────────────────────────── */}
      {type === 'bubble' && (
        <>
          <Field label="X-axis Label">
            <input className="cve-input" value={spec.xLabel || ''} onChange={e => set('xLabel', e.target.value)} />
          </Field>
          <Field label="Y-axis Label">
            <input className="cve-input" value={spec.yLabel || ''} onChange={e => set('yLabel', e.target.value)} />
          </Field>
          <div className="cve-section-label">Data</div>
          <DataTable data={spec.data || []} onChange={v => set('data', v)} fields={['label', 'x', 'y', 'size', 'color']} />
        </>
      )}

      {/* ── Treemap ────────────────────────────────────────────────────── */}
      {type === 'treemap' && (
        <>
          <div className="cve-section-label">Children</div>
          <DataTable
            data={spec.data?.children || []}
            onChange={v => set('data', { name: spec.data?.name || 'root', children: v })}
            fields={['name', 'value', 'color']}
          />
        </>
      )}

      {/* ── Sankey ─────────────────────────────────────────────────────── */}
      {type === 'sankey' && (
        <>
          <Field label="Nodes (comma-separated)">
            <input className="cve-input" value={(spec.nodes || []).join(', ')}
              onChange={e => set('nodes', e.target.value.split(',').map(s => s.trim()))} />
          </Field>
          <div className="cve-section-label">Links</div>
          <DataTable data={spec.links || []} onChange={v => set('links', v)} fields={['source', 'target', 'value']} />
        </>
      )}

      {/* ── Heatmap ────────────────────────────────────────────────────── */}
      {type === 'heatmap' && (
        <>
          <Field label="Row Labels (comma-separated)">
            <input className="cve-input" value={(spec.rows || []).join(', ')}
              onChange={e => set('rows', e.target.value.split(',').map(s => s.trim()))} />
          </Field>
          <Field label="Column Labels (comma-separated)">
            <input className="cve-input" value={(spec.cols || []).join(', ')}
              onChange={e => set('cols', e.target.value.split(',').map(s => s.trim()))} />
          </Field>
          <div className="cve-section-label">Color Range</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <ColorInput value={spec.colorRange?.[0]} onChange={v => set('colorRange', [v, spec.colorRange?.[1] || '#1e40af'])} />
            <span className="cve-dim" style={{ alignSelf: 'center' }}>→</span>
            <ColorInput value={spec.colorRange?.[1]} onChange={v => set('colorRange', [spec.colorRange?.[0] || '#f0f9ff', v])} />
          </div>
          <div className="cve-section-label">Data (edit in Source view for matrix)</div>
        </>
      )}

      {/* ── Pictorial ─────────────────────────────────────────────────── */}
      {type === 'pictorial' && (
        <>
          <Field label="Icon">
            <select className="cve-input" value={spec.icon || 'person'} onChange={e => set('icon', e.target.value)}>
              {['person','phone','car','house','coffin','cigarette','bullet','bag','tree','dollar','heart','star','drop','bolt','skull'].map(i =>
                <option key={i} value={i}>{i}</option>
              )}
            </select>
          </Field>
          <Field label="Unit Value">
            <input className="cve-input" type="number" value={spec.unitValue ?? 1} onChange={e => setNum('unitValue', e.target.value)} />
          </Field>
          <Field label="Unit Label">
            <input className="cve-input" value={spec.unitLabel || ''} onChange={e => set('unitLabel', e.target.value)} placeholder="e.g. = 10M units" />
          </Field>
          <Field label="Icon Size">
            <input className="cve-input" type="number" value={spec.iconSize ?? 20} onChange={e => setNum('iconSize', e.target.value)} min={8} max={48} />
          </Field>
          <Field label="Direction">
            <select className="cve-input" value={spec.vertical === false ? 'horizontal' : 'vertical'} onChange={e => set('vertical', e.target.value === 'vertical')}>
              <option value="vertical">Vertical (columns)</option>
              <option value="horizontal">Horizontal (rows)</option>
            </select>
          </Field>
          <div className="cve-section-label">Data</div>
          <DataTable data={spec.data || []} onChange={v => set('data', v)} fields={['label', 'value', 'color']} />
        </>
      )}

      {/* ── Voronoi ────────────────────────────────────────────────────── */}
      {type === 'voronoi' && (
        <>
          <Field label="Points">
            <input className="cve-input" type="number" value={spec.points ?? 25} onChange={e => setNum('points', e.target.value)} min={3} max={120} />
          </Field>
          <Field label="Speed">
            <input className="cve-input" type="number" value={spec.speed ?? 1} onChange={e => set('speed', parseFloat(e.target.value) || 1)} min={0.2} max={5} step={0.1} />
          </Field>
        </>
      )}

      {/* ── Choropleth ─────────────────────────────────────────────────── */}
      {type === 'choropleth' && (
        <>
          <Field label="Map">
            <select className="cve-input" value={spec.map || 'world'} onChange={e => set('map', e.target.value)}>
              {['world', 'asia', 'europe', 'asean', 'philippines'].map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </Field>
          <div className="cve-section-label">Color Range</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <ColorInput value={(spec.colorRange || spec.layers?.[0]?.colorRange)?.[0]} onChange={v => set('colorRange', [v, (spec.colorRange?.[1] || '#1e3a8a')])} />
            <span className="cve-dim" style={{ alignSelf: 'center' }}>→</span>
            <ColorInput value={(spec.colorRange || spec.layers?.[0]?.colorRange)?.[1]} onChange={v => set('colorRange', [(spec.colorRange?.[0] || '#dbeafe'), v])} />
          </div>
          <div className="cve-section-label">Region data & layers: use Source view</div>
        </>
      )}

      {/* ── Racing Bar ─────────────────────────────────────────────────── */}
      {type === 'racingbar' && (
        <>
          <Field label="Top N">
            <input className="cve-input" type="number" value={spec.topN ?? 10} onChange={e => setNum('topN', e.target.value)} min={1} max={15} />
          </Field>
          <Field label="FPS">
            <input className="cve-input" type="number" value={spec.fps ?? 2} onChange={e => set('fps', parseFloat(e.target.value) || 2)} min={0.5} max={10} step={0.5} />
          </Field>
          <div className="cve-section-label">Frames: use Source view for full editing</div>
        </>
      )}

      {/* ── Simulation starters ─────────────────────────────────────────── */}
      {type === 'queuing' && (
        <>
          <div className="cve-section-label">M/M/c Queue Parameters</div>
          <Field label="Servers c">
            <input className="cve-input" type="number" value={spec.servers ?? 3} min={1} max={8}
              onChange={e => setNum('servers', e.target.value)} />
          </Field>
          <Field label="Arrival rate λ">
            <input className="cve-input" type="number" value={spec.arrivalRate ?? 10} min={1} max={60} step={1}
              onChange={e => setNum('arrivalRate', e.target.value)} />
            <span className="cve-dim">/min</span>
          </Field>
          <Field label="Service rate μ">
            <input className="cve-input" type="number" value={spec.serviceRate ?? 5} min={1} max={30} step={1}
              onChange={e => setNum('serviceRate', e.target.value)} />
            <span className="cve-dim">/server/min</span>
          </Field>
          <div className="cve-section-label">Live sliders available in preview →</div>
        </>
      )}

      {type === 'montecarlo-pi' && (
        <>
          <div className="cve-section-label">Monte Carlo π Parameters</div>
          <Field label="Initial speed">
            <input className="cve-input" type="number" value={spec.speed ?? 20} min={1} max={200}
              onChange={e => setNum('speed', e.target.value)} />
            <span className="cve-dim">pts/frame</span>
          </Field>
          <div className="cve-section-label">Click ▶ Start in preview to begin sampling</div>
        </>
      )}

      {type === 'burnrate' && (
        <>
          <div className="cve-section-label">Burn Rate Parameters</div>
          <Field label="Starting cash">
            <input className="cve-input" type="number" value={spec.startingCash ?? 1000000} min={10000} step={50000}
              onChange={e => setNum('startingCash', e.target.value)} />
          </Field>
          <Field label="Monthly burn">
            <input className="cve-input" type="number" value={spec.monthlyBurn ?? 85000} min={1000} step={5000}
              onChange={e => setNum('monthlyBurn', e.target.value)} />
          </Field>
          <Field label="Monthly revenue">
            <input className="cve-input" type="number" value={spec.monthlyRevenue ?? 20000} min={0} step={5000}
              onChange={e => setNum('monthlyRevenue', e.target.value)} />
          </Field>
          <Field label="Revenue growth">
            <input className="cve-input" type="number" value={spec.revenueGrowth ?? 0.08} min={0} max={0.5} step={0.01}
              onChange={e => set('revenueGrowth', parseFloat(e.target.value) || 0)} />
            <span className="cve-dim">/month</span>
          </Field>
        </>
      )}

      {type === 'sir' && (
        <>
          <div className="cve-section-label">SIR Epidemic Parameters</div>
          <Field label="Population N">
            <input className="cve-input" type="number" value={spec.population ?? 10000} min={100} step={1000}
              onChange={e => setNum('population', e.target.value)} />
          </Field>
          <Field label="Initial infected">
            <input className="cve-input" type="number" value={spec.infected0 ?? 10} min={1} max={1000}
              onChange={e => setNum('infected0', e.target.value)} />
          </Field>
          <Field label="β transmission">
            <input className="cve-input" type="number" value={spec.beta ?? 0.3} min={0.01} max={2} step={0.01}
              onChange={e => set('beta', parseFloat(e.target.value) || 0.3)} />
          </Field>
          <Field label="γ recovery">
            <input className="cve-input" type="number" value={spec.gamma ?? 0.1} min={0.01} max={0.5} step={0.01}
              onChange={e => set('gamma', parseFloat(e.target.value) || 0.1)} />
          </Field>
          <div className="cve-section-label">
            R₀ = β/γ = {((spec.beta ?? 0.3) / (spec.gamma ?? 0.1)).toFixed(2)}
            {((spec.beta ?? 0.3) / (spec.gamma ?? 0.1)) >= 1 ? ' ▲ epidemic' : ' ✓ contained'}
          </div>
        </>
      )}
    </div>
  );
}
